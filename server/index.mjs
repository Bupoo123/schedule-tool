import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const PORT = Number(process.env.PORT || 8787);
const BASE_PATH_RAW = process.env.BASE_PATH || '/';
const BASE_PATH = (() => {
  let value = BASE_PATH_RAW.trim() || '/';
  if (!value.startsWith('/')) value = `/${value}`;
  value = value.replace(/\/+$/, '');
  return value === '' ? '/' : value;
})();
const BASE_PREFIX = BASE_PATH === '/' ? '' : BASE_PATH;
const QWEN_API_KEY = process.env.QWEN_API_KEY || '';
const QWEN_BASE_URL = (process.env.QWEN_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1').replace(/\/$/, '');
const QWEN_STT_MODEL = process.env.QWEN_STT_MODEL || 'qwen3-omni-flash';
const QWEN_AUDIO_MODEL = process.env.QWEN_AUDIO_MODEL || 'qwen-audio-turbo';
const MAX_AUDIO_BYTES = 6 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 25_000;
const UPSTREAM_RETRY = 2;

const app = express();
app.use(express.json({ limit: '10mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_BYTES,
  },
});

function inferAudioFormatByMime(type) {
  const normalized = String(type || '').toLowerCase();
  if (normalized.includes('wav')) return 'wav';
  if (normalized.includes('mpeg') || normalized.includes('mp3')) return 'mp3';
  if (normalized.includes('mp4') || normalized.includes('aac') || normalized.includes('m4a')) return 'mp4';
  return 'webm';
}

function inferAudioMimeTypeFromFilename(filename) {
  const lower = String(filename || '').toLowerCase();
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4') || lower.endsWith('.aac')) return 'audio/mp4';
  return 'audio/webm';
}

function uint8ToBase64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

function base64ToUint8Array(base64) {
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

async function fetchWithRetry(input, initFactory, retry = UPSTREAM_RETRY) {
  let lastError = null;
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
  throw lastError || new Error('upstream failed');
}

async function runAudioTranscription({ audioBytes, fileName, mimeType, language, model }) {
  const endpoint = `${QWEN_BASE_URL}/audio/transcriptions`;
  const formData = new FormData();
  formData.set('file', new File([audioBytes], fileName, { type: mimeType }));
  formData.set('model', model);
  formData.set('language', language);

  let upstream;
  try {
    upstream = await fetchWithRetry(endpoint, () => ({
      method: 'POST',
      headers: {
        Authorization: `Bearer ${QWEN_API_KEY}`,
      },
      body: formData,
    }));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 502, body: { error: '语音服务网络不稳定，请重试。', detail: message, model } };
  }

  let text = '';
  try {
    text = await upstream.text();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 502, body: { error: '语音服务网络不稳定，请重试。', detail: message, model } };
  }

  if (!upstream.ok) {
    return {
      ok: false,
      status: upstream.status,
      body: { error: 'QWEN STT request failed', status: upstream.status, detail: text, model },
    };
  }
  try {
    return { ok: true, status: 200, body: JSON.parse(text) };
  } catch {
    return { ok: true, status: 200, body: { text, model } };
  }
}

function extractOmniText(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const choices = payload.choices;
  if (!Array.isArray(choices) || !choices[0]) return null;
  const message = choices[0].message;
  const content = message?.content;
  if (typeof content === 'string' && content.trim()) return content.trim();
  if (Array.isArray(content)) {
    const texts = content
      .map((item) => (item && typeof item === 'object' ? item.text : null))
      .filter((item) => typeof item === 'string' && item.trim());
    if (texts.length > 0) return texts.join('\n').trim();
  }
  return null;
}

async function runOmniTranscription({ audioBytes, mimeType, language, model }) {
  const endpoint = `${QWEN_BASE_URL}/chat/completions`;
  const audioBase64 = uint8ToBase64(audioBytes);
  const requestBody = {
    model,
    temperature: 0,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'input_audio',
            input_audio: {
              data: `data:;base64,${audioBase64}`,
              format: inferAudioFormatByMime(mimeType),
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

  let upstream;
  try {
    upstream = await fetchWithRetry(endpoint, () => ({
      method: 'POST',
      headers: {
        Authorization: `Bearer ${QWEN_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    }));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 502, body: { error: '语音服务网络不稳定，请重试。', detail: message, model } };
  }

  let payload = null;
  try {
    payload = await upstream.json();
  } catch {
    payload = null;
  }
  if (!upstream.ok) {
    return {
      ok: false,
      status: upstream.status,
      body: { error: 'QWEN omni request failed', status: upstream.status, detail: payload, model },
    };
  }
  const transcript = extractOmniText(payload);
  if (!transcript) {
    return { ok: false, status: 502, body: { error: 'QWEN omni returned empty transcript.', detail: payload, model } };
  }
  return { ok: true, status: 200, body: { text: transcript, model } };
}

app.post(`${BASE_PREFIX}/api/stt`, upload.single('file'), async (req, res) => {
  try {
    if (!QWEN_API_KEY) {
      res.status(500).json({ error: 'QWEN_API_KEY is not configured on server.' });
      return;
    }

    let audioBytes = null;
    let mimeType = 'audio/webm';
    let fileName = `voice-${Date.now()}.webm`;
    let language = 'zh';

    if (req.file?.buffer) {
      audioBytes = new Uint8Array(req.file.buffer);
      mimeType = req.file.mimetype || mimeType;
      fileName = req.file.originalname || fileName;
      language = req.body?.language || language;
    } else if (req.is('application/json')) {
      const { audioBase64, mimeType: bodyMime, fileName: bodyFile, language: bodyLang } = req.body || {};
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        res.status(400).json({ error: 'Missing "audioBase64" in JSON body.' });
        return;
      }
      const rawBase64 = audioBase64.startsWith('data:') ? audioBase64.split(',')[1] || '' : audioBase64;
      if (!rawBase64) {
        res.status(400).json({ error: 'Invalid audioBase64 payload.' });
        return;
      }
      audioBytes = base64ToUint8Array(rawBase64);
      if (bodyMime) mimeType = bodyMime;
      if (bodyFile) fileName = bodyFile;
      if (bodyLang) language = bodyLang;
    } else {
      res.status(400).json({ error: 'Content-Type must be application/json or multipart/form-data.' });
      return;
    }

    if (!audioBytes || audioBytes.byteLength === 0) {
      res.status(400).json({ error: 'Empty audio payload.' });
      return;
    }
    if (audioBytes.byteLength > MAX_AUDIO_BYTES) {
      res.status(413).json({ error: `录音文件过大（>${Math.floor(MAX_AUDIO_BYTES / 1024 / 1024)}MB），请缩短录音时长后重试。` });
      return;
    }

    // Stable path: prefer audio-specific model first.
    const audioResult = await runAudioTranscription({
      audioBytes,
      fileName,
      mimeType,
      language,
      model: QWEN_AUDIO_MODEL,
    });
    if (audioResult.ok) {
      res.status(audioResult.status).json(audioResult.body);
      return;
    }

    // Fallback to omni when audio path failed due to transient or compatibility issues.
    if ([404, 408, 429, 500, 502, 503, 504].includes(audioResult.status)) {
      const omniResult = await runOmniTranscription({
        audioBytes,
        mimeType: inferAudioMimeTypeFromFilename(fileName),
        language,
        model: QWEN_STT_MODEL,
      });
      res.status(omniResult.status).json(omniResult.body);
      return;
    }

    res.status(audioResult.status).json(audioResult.body);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    res.status(500).json({ error: '语音服务暂时不可用，请稍后重试。', detail: message });
  }
});

if (fs.existsSync(distDir)) {
  if (BASE_PREFIX) {
    app.use(BASE_PREFIX, express.static(distDir));
    app.get(BASE_PREFIX, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
    const spaRegex = new RegExp(`^${BASE_PREFIX}/.*`);
    app.get(spaRegex, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }
} else {
  app.get(BASE_PREFIX || '/', (_req, res) => {
    res.status(500).send('dist not found. Run `npm run build:all` first.');
  });
}

app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`schedule-tool server listening on :${PORT}, base path: ${BASE_PATH}`);
});
