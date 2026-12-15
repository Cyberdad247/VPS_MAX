import { GoogleGenAI } from '@google/genai';

function readApiKey(): string {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add or select an API key in Settings > Secrets.'
    );
  }
  return key;
}

const DEFAULT_HEADERS = { 'User-Agent': 'aistudio-build' };

let cachedDefaultKey = '';
let cachedDefaultAi: GoogleGenAI | null = null;
let cachedImageBetaAi: GoogleGenAI | null = null;
let cachedLiveBetaAi: GoogleGenAI | null = null;
let cachedGenieBetaAi: GoogleGenAI | null = null;
let cachedTtsBetaAi: GoogleGenAI | null = null;

function ensureClients(): {
  ai: GoogleGenAI;
  imageBetaAi: GoogleGenAI;
  liveBetaAi: GoogleGenAI;
  genieBetaAi: GoogleGenAI;
  ttsBetaAi: GoogleGenAI;
} {
  const apiKey = readApiKey();
  if (
    cachedDefaultKey !== apiKey ||
    !cachedDefaultAi ||
    !cachedImageBetaAi ||
    !cachedLiveBetaAi ||
    !cachedGenieBetaAi ||
    !cachedTtsBetaAi
  ) {
    cachedDefaultKey = apiKey;
    cachedDefaultAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: DEFAULT_HEADERS }
    });
    cachedImageBetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        apiVersion: 'v1beta',
        timeout: 300_000,
        headers: DEFAULT_HEADERS
      }
    });
    cachedLiveBetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: DEFAULT_HEADERS }
    });
    cachedGenieBetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: DEFAULT_HEADERS }
    });
    cachedTtsBetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: DEFAULT_HEADERS }
    });
  }
  return {
    ai: cachedDefaultAi,
    imageBetaAi: cachedImageBetaAi,
    liveBetaAi: cachedLiveBetaAi,
    genieBetaAi: cachedGenieBetaAi,
    ttsBetaAi: cachedTtsBetaAi
  };
}

export function getDefaultAi(): GoogleGenAI {
  return ensureClients().ai;
}

export function getImageBetaAi(): GoogleGenAI {
  return ensureClients().imageBetaAi;
}

export function getLiveBetaAi(): GoogleGenAI {
  return ensureClients().liveBetaAi;
}

export function getGenieBetaAi(): GoogleGenAI {
  return ensureClients().genieBetaAi;
}

export function getTtsBetaAi(): GoogleGenAI {
  return ensureClients().ttsBetaAi;
}

export function formatApiError(err: unknown, paidHint = false): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|not configured/i.test(raw)) {
    return {
      status: 503,
      message: 'Gemini API key is missing or invalid. Please check Settings > Secrets.'
    };
  }
  if (/PERMISSION_DENIED|403/i.test(raw)) {
    return {
      status: 403,
      message: paidHint
        ? 'This model requires a billing-enabled API key. Select a paid key in Settings > Secrets to enable it.'
        : 'Permission denied by Gemini API. Check your API key in Settings > Secrets.'
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(raw)) {
    return {
      status: 429,
      message: paidHint
        ? 'Quota limit reached or paid tier required for this model. Select a billing-enabled key in Settings > Secrets.'
        : 'Gemini API quota limit reached. Please retry shortly or check Settings > Secrets.'
    };
  }
  return {
    status: 502,
    message: `Gemini API request failed: ${raw.slice(0, 260)}`
  };
}
