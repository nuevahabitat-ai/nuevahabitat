/**
 * Gemini Flash (servidor) — parseo comprador y agente panel.
 * GEMINI_API_KEY en Vercel, .env.local o private_integrations.gemini_api_key.
 */
import { getIntegrationSecret } from './integration-secrets.js';

const DEFAULT_GEMINI_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-2.5-flash-lite',
  'gemini-1.5-flash',
  'gemini-2.0-flash-001',
  'gemini-3-flash-preview',
];

let _lastGeminiError = null;

export function geminiLastErrorMessage() {
  return _lastGeminiError;
}

function geminiModelList() {
  const extra = [process.env.GEMINI_CHAT_MODEL, process.env.GEMINI_MODEL].filter(Boolean);
  return [...new Set([...extra, ...DEFAULT_GEMINI_MODELS])];
}

let _keyCache = { at: 0, key: null };

async function resolveGeminiApiKey() {
  const fromEnv = process.env.GEMINI_API_KEY?.trim();
  if (fromEnv && fromEnv.length > 10) return fromEnv;
  const now = Date.now();
  if (now - _keyCache.at < 30_000 && _keyCache.key) return _keyCache.key;
  const fromDb = await getIntegrationSecret('GEMINI_API_KEY');
  _keyCache = { at: now, key: fromDb && fromDb.length > 10 ? fromDb : null };
  return _keyCache.key;
}

export async function geminiLlmConfigured() {
  return !!(await resolveGeminiApiKey());
}

export function alfredoBuyerWaLlmEnabled() {
  const v = process.env.ALFREDO_WA_LLM?.trim();
  if (v === '0' || v === 'false') return false;
  return !!process.env.GEMINI_API_KEY?.trim();
}

function generationConfig(opts, model) {
  const cfg = {
    temperature: opts.temperature ?? 0.35,
    maxOutputTokens: opts.maxTokens ?? 800,
  };
  if (/gemini-2\.5|gemini-3/.test(model)) {
    cfg.thinkingConfig = { thinkingBudget: 0 };
  }
  return cfg;
}

function extractText(data) {
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  return parts
    .map((p) => p.text)
    .filter(Boolean)
    .join('\n')
    .trim();
}

async function geminiPost(apiKey, model, payload) {
  const timeoutMs = payload._timeoutMs || 35_000;
  const body = { ...payload };
  delete body._timeoutMs;
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `${res.status} ${res.statusText}`;
    _lastGeminiError = `${model}: ${msg}`;
    return { ok: false, data, status: res.status };
  }
  const block = data.promptFeedback?.blockReason;
  if (block) {
    _lastGeminiError = `${model}: bloqueado (${block})`;
    return { ok: false, data, status: 400 };
  }
  const text = extractText(data);
  if (!text && !data.candidates?.[0]?.content?.parts?.some((p) => p.functionCall)) {
    const finish = data.candidates?.[0]?.finishReason;
    if (finish && finish !== 'STOP') {
      _lastGeminiError = `${model}: sin texto (finish=${finish})`;
    }
  }
  return { ok: true, data, text };
}

function toFunctionDeclarations(tools) {
  return (tools || []).map((t) => ({
    name: t.function.name,
    description: t.function.description,
    parameters: t.function.parameters,
  }));
}

/**
 * @param {{ system: string, user: string, maxTokens?: number, temperature?: number }} opts
 * @returns {Promise<string|null>}
 */
export async function geminiChatPlain(opts) {
  const apiKey = await resolveGeminiApiKey();
  if (!apiKey) {
    _lastGeminiError = 'Sin GEMINI_API_KEY (Vercel o private_integrations)';
    return null;
  }

  const contents = [{ role: 'user', parts: [{ text: opts.user }] }];

  for (const model of geminiModelList()) {
    try {
      const { ok, text } = await geminiPost(apiKey, model, {
        systemInstruction: { parts: [{ text: opts.system }] },
        contents,
        generationConfig: generationConfig(opts, model),
        _timeoutMs: 28_000,
      });
      if (ok && text) return text;
    } catch (err) {
      _lastGeminiError = `${model}: ${err.message || 'timeout'}`;
    }
  }
  return null;
}

/**
 * @param {{ system: string, user: string, history?: {role:string,content:string}[], tools: object[], execute: Function, maxTokens?: number, maxRounds?: number, temperature?: number }} opts
 */
export async function geminiChatWithTools(opts) {
  const apiKey = await resolveGeminiApiKey();
  if (!apiKey || !opts.tools?.length) return null;

  const declarations = toFunctionDeclarations(opts.tools);
  const history = opts.history || [];
  const contents = [];
  for (const turn of history) {
    if (turn.role === 'system') continue;
    contents.push({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    });
  }
  contents.push({ role: 'user', parts: [{ text: opts.user }] });

  const maxRounds = opts.maxRounds ?? 5;
  const toolLog = [];

  for (const model of geminiModelList()) {
    let roundContents = [...contents];
    try {
      for (let round = 0; round < maxRounds; round++) {
        const { ok, data, text } = await geminiPost(apiKey, model, {
          systemInstruction: { parts: [{ text: opts.system }] },
          contents: roundContents,
          tools: [{ functionDeclarations: declarations }],
          toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
          generationConfig: generationConfig(opts, model),
          _timeoutMs: 35_000,
        });
        if (!ok) break;

        const parts = data.candidates?.[0]?.content?.parts ?? [];
        if (!parts.length) break;

        const fnCalls = parts.filter((p) => p.functionCall?.name);
        if (!fnCalls.length) {
          if (text) return text;
          break;
        }

        roundContents.push({ role: 'model', parts: fnCalls });
        const responseParts = [];
        for (const p of fnCalls) {
          const name = p.functionCall.name;
          const fargs = p.functionCall.args || {};
          const result = await opts.execute(name, fargs);
          const resultStr = String(result).slice(0, 8000);
          toolLog.push(`${name}: ${resultStr.slice(0, 1200)}`);
          responseParts.push({
            functionResponse: { name, response: { result: resultStr } },
          });
        }
        roundContents.push({ role: 'user', parts: responseParts });
      }

      if (toolLog.length) {
        const summary = await geminiChatPlain({
          system: opts.system,
          user: `El operador preguntó:\n${opts.user}\n\nResultados de herramientas (JSON/texto):\n${toolLog.join('\n---\n')}\n\nResponde en español: qué datos hay, qué hiciste y el siguiente paso. No inventes cifras fuera del bloque anterior.`,
          maxTokens: opts.maxTokens ?? 900,
          temperature: opts.temperature ?? 0.25,
        });
        if (summary) return summary;
      }
    } catch (err) {
      _lastGeminiError = `${model}: ${err.message || 'timeout'}`;
      continue;
    }
  }
  return null;
}

/** Prueba rápida de conectividad (sin exponer la clave). */
export async function geminiPing() {
  if (!(await geminiLlmConfigured())) return { ok: false, error: 'Sin clave Gemini' };
  const text = await geminiChatPlain({
    system: 'Responde una sola palabra.',
    user: 'Di: ok',
    maxTokens: 8,
    temperature: 0,
  });
  return text ? { ok: true } : { ok: false, error: geminiLastErrorMessage() || 'Sin respuesta' };
}