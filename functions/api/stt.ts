interface Env {
  QWEN_API_KEY?: string;
  QWEN_STT_MODEL?: string;
  QWEN_AUDIO_MODEL?: string;
  QWEN_OMNI_FALLBACK_MODEL?: string;
  QWEN_BASE_URL?: string;
}

const MAX_AUDIO_BYTES = 6 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 25_000;
const UPSTREAM_RETRY = 2;

function inferAudioFormatByMime(type: string): string {
  const normalized = type.toLowerCase();
  if (normalized.includes('wav')) return 'wav';
  if (normalized.includes('mpeg') || normalized.includes('mp3')) return 'mp3';
  if (normalized.includes('mp4') || normalized.includes('aac') || normalized.includes('m4a')) return 'mp4';
  return 'webm';
}

function inferAudioMimeType(type: string): string {
  const normalized = type.toLowerCase();
  if (normalized.includes('wav')) return 'audio/wav';
  if (normalized.includes('mpeg') || normalized.includes('mp3')) return 'audio/mpeg';
  if (normalized.includes('mp4') || normalized.includes('aac') || normalized.includes('m4a')) return 'audio/mp4';
  return 'audio/webm';
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function inferAudioMimeTypeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4') || lower.endsWith('.aac')) return 'audio/mp4';
  return 'audio/webm';
}

function inferAudioFormat(file: File): string {
  const type = file.type.toLowerCase();
  if (type.includes('wav')) return 'wav';
  if (type.includes('mpeg') || type.includes('mp3')) return 'mp3';
  if (type.includes('mp4') || type.includes('aac')) return 'mp4';
  return 'webm';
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

async function safeParseResponse(resp: Response): Promise<unknown> {
  const text = await resp.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function fetchWithRetry(
  input: string,
  initFactory: () => RequestInit,
  retry = UPSTREAM_RETRY
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retry; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    try {
      const resp = await fetch(input, {
        ...initFactory(),
        signal: controller.signal,
      });
      clearTimeout(timer);
      return resp;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt === retry) {
        throw err;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function extractOmniText(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }
  const data = payload as Record<string, unknown>;
  const choices = data.choices as Array<Record<string, unknown>> | undefined;
  if (!choices?.[0]) return null;
  const message = choices[0].message as Record<string, unknown> | undefined;
  const content = message?.content;
  if (typeof content === 'string' && content.trim()) {
    return content.trim();
  }
  if (Array.isArray(content)) {
    const textParts = content
      .map((item) => (item && typeof item === 'object' ? (item as Record<string, unknown>).text : null))
      .filter((text): text is string => typeof text === 'string' && text.trim().length > 0);
    if (textParts.length > 0) {
      return textParts.join('\n').trim();
    }
  }
  return null;
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

export const onRequestOptions: PagesFunction = async () => {
  return new Response(null, { status: 204, headers: corsHeaders() });
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const apiKey = context.env.QWEN_API_KEY;
    if (!apiKey) {
      return Response.json(
        { error: 'QWEN_API_KEY is not configured on server.' },
        { status: 500, headers: corsHeaders() }
      );
    }

    const contentType = context.request.headers.get('content-type') || '';
    let audioBytes: Uint8Array;
    let audioMimeType = 'audio/webm';
    let audioFileName = `voice-${Date.now()}.webm`;
    let language = 'zh';

    if (contentType.includes('application/json')) {
      const payload = (await context.request.json()) as {
        audioBase64?: string;
        mimeType?: string;
        language?: string;
        fileName?: string;
      };
      const raw = payload.audioBase64?.trim() || '';
      if (!raw) {
        return Response.json(
          { error: 'Missing "audioBase64" in JSON body.' },
          { status: 400, headers: corsHeaders() }
        );
      }
      const base64 = raw.startsWith('data:') ? raw.split(',')[1] || '' : raw;
      if (!base64) {
        return Response.json(
          { error: 'Invalid audioBase64 payload.' },
          { status: 400, headers: corsHeaders() }
        );
      }
      try {
        audioBytes = base64ToUint8Array(base64);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json(
          { error: 'Invalid base64 audio payload.', detail: message },
          { status: 400, headers: corsHeaders() }
        );
      }
      if (payload.mimeType) {
        audioMimeType = payload.mimeType;
      } else if (payload.fileName) {
        audioMimeType = inferAudioMimeTypeFromFilename(payload.fileName);
      }
      if (payload.fileName) {
        audioFileName = payload.fileName;
      }
      if (payload.language) {
        language = payload.language;
      }
    } else if (contentType.includes('multipart/form-data')) {
      const form = await context.request.formData();
      const file = form.get('file');
      if (!(file instanceof File)) {
        return Response.json(
          { error: 'Missing "file" in multipart form-data.' },
          { status: 400, headers: corsHeaders() }
        );
      }
      try {
        audioBytes = new Uint8Array(await file.arrayBuffer());
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json(
          { error: '读取录音文件失败，请重试。', detail: message },
          { status: 400, headers: corsHeaders() }
        );
      }
      audioMimeType = file.type || inferAudioMimeTypeFromFilename(file.name);
      audioFileName = file.name || audioFileName;
      language = (form.get('language') as string | null) || language;
    } else {
      return Response.json(
        { error: 'Content-Type must be application/json or multipart/form-data.' },
        { status: 400, headers: corsHeaders() }
      );
    }

    if (audioBytes.byteLength > MAX_AUDIO_BYTES) {
      return Response.json(
        { error: `录音文件过大（>${Math.floor(MAX_AUDIO_BYTES / 1024 / 1024)}MB），请缩短录音时长后重试。` },
        { status: 413, headers: corsHeaders() }
      );
    }

    const model = context.env.QWEN_STT_MODEL || 'qwen3-omni-flash';
    const preferredAudioModel = context.env.QWEN_AUDIO_MODEL || 'qwen-audio-turbo';
    const baseUrl = (context.env.QWEN_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1').replace(/\/$/, '');

    const fallbackOmniModel = context.env.QWEN_OMNI_FALLBACK_MODEL || 'qwen3-omni-flash';
    const fallbackAudioModel = 'qwen-audio-turbo';

    const buildAudioFile = () =>
      new File([audioBytes], audioFileName, {
        type: audioMimeType || 'audio/webm',
      });

    const runAudioTranscription = async (audioModel: string): Promise<Response> => {
      const endpoint = `${baseUrl}/audio/transcriptions`;
      const upstreamForm = new FormData();
      upstreamForm.set('file', buildAudioFile());
      upstreamForm.set('model', audioModel);
      upstreamForm.set('language', language);

      let upstreamResp: Response;
      try {
        upstreamResp = await fetchWithRetry(endpoint, () => ({
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
          body: upstreamForm,
        }));
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json(
          { error: '语音服务网络不稳定，请重试。', detail: message, model: audioModel },
          { status: 502, headers: corsHeaders() }
        );
      }

      let text = '';
      try {
        text = await upstreamResp.text();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json(
          { error: '语音服务网络不稳定，请重试。', detail: message, model: audioModel },
          { status: 502, headers: corsHeaders() }
        );
      }
      if (!upstreamResp.ok) {
        return new Response(
          JSON.stringify({ error: 'QWEN STT request failed', status: upstreamResp.status, detail: text, model: audioModel }),
          {
            status: upstreamResp.status,
            headers: { 'Content-Type': 'application/json', ...corsHeaders() },
          }
        );
      }

      return new Response(text, {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    };

    const runOmniTranscription = async (omniModel: string) => {
      const audioBase64 = arrayBufferToBase64(audioBytes.buffer);
      const endpoint = `${baseUrl}/chat/completions`;
      const dataUri = `data:;base64,${audioBase64}`;
      const requestBody = {
        model: omniModel,
        temperature: 0,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'input_audio',
                input_audio: {
                  data: dataUri,
                  format: inferAudioFormatByMime(audioMimeType),
                },
              },
              {
                type: 'text',
                text: `Please transcribe this audio to ${language}. Return plain transcription text only.`,
              },
            ],
          },
        ],
      };

      let upstreamResp: Response;
      try {
        upstreamResp = await fetchWithRetry(endpoint, () => ({
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
        }));
      } catch (err) {
        return runAudioTranscription(fallbackAudioModel);
      }

      if (!upstreamResp.ok) {
        const payload = await safeParseResponse(upstreamResp);
        if (upstreamResp.status >= 500 || upstreamResp.status === 429 || upstreamResp.status === 408) {
          return runAudioTranscription(fallbackAudioModel);
        }
        return new Response(
          JSON.stringify({ error: 'QWEN omni request failed', status: upstreamResp.status, detail: payload, model: omniModel }),
          {
            status: upstreamResp.status,
            headers: { 'Content-Type': 'application/json', ...corsHeaders() },
          }
        );
      }

      let payload: unknown = null;
      try {
        payload = await safeParseResponse(upstreamResp);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json(
          { error: '语音服务网络不稳定，请重试。', detail: message, model: omniModel },
          { status: 502, headers: corsHeaders() }
        );
      }
      const transcript = extractOmniText(payload);
      if (!transcript) {
        return runAudioTranscription(fallbackAudioModel);
      }

      return Response.json({ text: transcript, model: omniModel }, { status: 200, headers: corsHeaders() });
    };

    if (model.startsWith('qwen3-omni') || model.startsWith('qwen3-asr')) {
      const audioFirst = await runAudioTranscription(preferredAudioModel);
      if (audioFirst.ok) {
        return audioFirst;
      }
      if (audioFirst.status >= 500 || audioFirst.status === 429 || audioFirst.status === 408 || audioFirst.status === 404) {
        return runOmniTranscription(model);
      }
      return audioFirst;
    }
    const audioResp = await runAudioTranscription(model);
    if (audioResp.status === 404) {
      return runOmniTranscription(fallbackOmniModel);
    }
    return audioResp;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Response.json(
      { error: '语音服务暂时不可用，请稍后重试。', detail: message },
      { status: 500, headers: corsHeaders() }
    );
  }
};
