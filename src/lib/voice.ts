export interface RecorderSession {
  stop: () => Promise<Blob>;
  cancel: () => void;
}

function pickMimeType(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg'];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function mergeBuffers(chunks: Float32Array[]): Float32Array {
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Float32Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

export async function startAudioRecording(): Promise<RecorderSession> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('当前浏览器不支持录音，请改用手工录入。');
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mimeType = pickMimeType();

  const cleanup = () => {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  };

  if (typeof MediaRecorder !== 'undefined' && mimeType) {
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (event) => {
      if (event.data?.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.start();

    return {
      stop: () =>
        new Promise<Blob>((resolve, reject) => {
          recorder.onerror = () => {
            cleanup();
            reject(new Error('录音失败，请重试。'));
          };
          recorder.onstop = () => {
            const blobType = mimeType || 'audio/webm';
            const blob = new Blob(chunks, { type: blobType });
            cleanup();
            if (blob.size === 0) {
              reject(new Error('未录到有效音频，请重试。'));
              return;
            }
            resolve(blob);
          };
          recorder.stop();
        }),
      cancel: () => {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        cleanup();
      },
    };
  }

  const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    cleanup();
    throw new Error('当前浏览器不支持录音，请改用手工录入。');
  }
  const audioContext = new AudioCtx();
  const source = audioContext.createMediaStreamSource(stream);
  const processor = audioContext.createScriptProcessor(4096, 1, 1);
  const pcmChunks: Float32Array[] = [];
  source.connect(processor);
  processor.connect(audioContext.destination);
  processor.onaudioprocess = (event) => {
    const input = event.inputBuffer.getChannelData(0);
    pcmChunks.push(new Float32Array(input));
  };

  return {
    stop: () =>
      new Promise<Blob>((resolve, reject) => {
        try {
          processor.disconnect();
          source.disconnect();
          const merged = mergeBuffers(pcmChunks);
          const downsampled = downsampleBuffer(merged, audioContext.sampleRate, 16000);
          const blob = encodeWav(downsampled, 16000);
          audioContext.close().catch(() => {});
          cleanup();
          if (blob.size === 0) {
            reject(new Error('未录到有效音频，请重试。'));
            return;
          }
          resolve(blob);
        } catch {
          audioContext.close().catch(() => {});
          cleanup();
          reject(new Error('录音失败，请重试。'));
        }
      }),
    cancel: () => {
      processor.disconnect();
      source.disconnect();
      audioContext.close().catch(() => {});
      cleanup();
    },
  };
}

function extractTextFromResponse(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const data = payload as Record<string, unknown>;

  if (typeof data.text === 'string' && data.text.trim()) {
    return data.text.trim();
  }

  const output = data.output as Record<string, unknown> | undefined;
  if (output && typeof output.text === 'string' && output.text.trim()) {
    return output.text.trim();
  }

  const choices = data.choices as Array<Record<string, unknown>> | undefined;
  if (choices?.[0]) {
    const message = choices[0].message as Record<string, unknown> | undefined;
    const content = message?.content;
    if (typeof content === 'string' && content.trim()) {
      return content.trim();
    }
    if (Array.isArray(content) && content.length > 0) {
      const first = content[0] as Record<string, unknown>;
      if (typeof first?.text === 'string' && first.text.trim()) {
        return first.text.trim();
      }
    }
  }

  return null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function downsampleBuffer(input: Float32Array, sourceRate: number, targetRate: number): Float32Array {
  if (sourceRate === targetRate) {
    return input;
  }
  const ratio = sourceRate / targetRate;
  const newLength = Math.round(input.length / ratio);
  const output = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < output.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i += 1) {
      accum += input[i];
      count += 1;
    }
    output[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }
  return output;
}

function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

async function normalizeAudioForStt(blob: Blob): Promise<{ blob: Blob; mimeType: string; extension: string }> {
  try {
    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return { blob, mimeType: blob.type || 'audio/webm', extension: blob.type.includes('mp4') ? 'm4a' : 'webm' };
    }
    const audioContext = new AudioCtx();
    const decoded = await audioContext.decodeAudioData(await blob.arrayBuffer());
    const input = decoded.getChannelData(0);
    const downsampled = downsampleBuffer(input, decoded.sampleRate, 16000);
    const wavBlob = encodeWav(downsampled, 16000);
    await audioContext.close();
    return { blob: wavBlob, mimeType: 'audio/wav', extension: 'wav' };
  } catch {
    return { blob, mimeType: blob.type || 'audio/webm', extension: blob.type.includes('mp4') ? 'm4a' : 'webm' };
  }
}

function resolveDefaultEndpoint(): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalized = base.endsWith('/') ? base : `${base}/`;
  return `${normalized}api/stt`;
}

export async function transcribeWithServer(blob: Blob, endpoint = resolveDefaultEndpoint()): Promise<string> {
  const normalized = await normalizeAudioForStt(blob);
  const fileName = `voice-${Date.now()}.${normalized.extension}`;
  const audioBase64 = arrayBufferToBase64(await normalized.blob.arrayBuffer());

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      audioBase64,
      mimeType: normalized.mimeType,
      fileName,
      language: 'zh',
    }),
  });

  let payload: unknown = null;
  try {
    payload = await resp.json();
  } catch {
    payload = null;
  }

  if (!resp.ok) {
    const baseMessage =
      payload && typeof payload === 'object' && typeof (payload as Record<string, unknown>).error === 'string'
        ? String((payload as Record<string, unknown>).error)
        : `语音转写失败（HTTP ${resp.status}）`;
    const detail =
      payload && typeof payload === 'object' && typeof (payload as Record<string, unknown>).detail === 'string'
        ? String((payload as Record<string, unknown>).detail)
        : '';
    const message = detail ? `${baseMessage}（${detail}）` : baseMessage;
    throw new Error(message);
  }

  const text = extractTextFromResponse(payload);
  if (!text) {
    throw new Error('语音转写返回为空，请重试。');
  }
  return text;
}
