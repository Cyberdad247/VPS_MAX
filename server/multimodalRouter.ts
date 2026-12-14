import express from 'express';
import type { Request, Response } from 'express';
import { ImageTask } from '@google/genai';
import {
  formatApiError,
  getDefaultAi,
  getGenieBetaAi,
  getImageBetaAi
} from './geminiClients';

const CHAT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon'
]);

const PAID_CHAT_MODELS = new Set(['gemini-4-neon', 'gemini-4-carbon']);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp'
]);

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function extractSvgMarkup(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:svg|xml)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const svgStart = candidate.indexOf('<svg');
  const svgEnd = candidate.lastIndexOf('</svg>');
  if (svgStart >= 0 && svgEnd > svgStart) {
    return candidate.slice(svgStart, svgEnd + 6);
  }
  return candidate;
}

export function createMultimodalRouter() {
  const router = express.Router();
  router.use(express.json({ limit: '20mb' }));

  /* ==================== 1. MULTI-TURN ROLE-BASED GEMINI CHATBOT ==================== */
  router.post('/api/multimodal/chat', async (req: Request, res: Response) => {
    const body = req.body || {};
    const requestedModel = String(body.modelId || 'gemini-4-hydrogen');
    const modelId = CHAT_MODELS.has(requestedModel) ? requestedModel : 'gemini-4-hydrogen';
    const systemInstruction = String(
      body.systemInstruction ||
        'You are a senior systems architect inside the Camelot-OS World Tree. Respond crisply and clearly.'
    ).slice(0, 2400);
    const message = String(body.message || '').trim().slice(0, 8000);
    const rawHistory = Array.isArray(body.history) ? body.history : [];

    if (!message) {
      res.status(400).json({ error: 'Enter a message to continue the conversation.' });
      return;
    }

    const contents = rawHistory
      .slice(-16)
      .filter(
        (m: unknown): m is { role: string; content: string } =>
          Boolean(m && typeof m === 'object' && typeof (m as { content?: unknown }).content === 'string')
      )
      .map((m) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: String(m.content).slice(0, 6000) }]
      }));

    contents.push({ role: 'user', parts: [{ text: message }] });

    const started = Date.now();
    try {
      const ai = getDefaultAi();
      const response = await ai.models.generateContent({
        model: modelId,
        contents,
        config: { systemInstruction }
      });

      const reply = (response.text || '').trim();
      if (!reply) {
        res.status(502).json({ error: 'Gemini returned an empty reply.' });
        return;
      }

      res.json({
        reply,
        modelId,
        elapsedMs: Date.now() - started,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      const { status, message: errMsg } = formatApiError(err, PAID_CHAT_MODELS.has(modelId));
      res.status(status).json({ error: errMsg });
    }
  });

  /* ==================== 2. GOOGLE SEARCH GROUNDING ==================== */
  router.post('/api/multimodal/search', async (req: Request, res: Response) => {
    const query = String(req.body?.query || '').trim().slice(0, 1000);
    if (!query) {
      res.status(400).json({ error: 'Enter a research query to run Google Search grounding.' });
      return;
    }

    const started = Date.now();
    try {
      const ai = getDefaultAi();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: query,
        config: {
          systemInstruction:
            'Provide a concise, factual, well-structured Markdown answer grounded strictly in Google Search results. Include concrete dates, metrics, and technical takeaways.',
          tools: [{ googleSearch: {} }]
        }
      });

      const text = (response.text || '').trim();
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const seen = new Set<string>();
      const citations: Array<{ title: string; uri: string }> = [];

      for (const chunk of chunks) {
        const uri = chunk.web?.uri;
        if (uri && /^https?:\/\//i.test(uri) && !seen.has(uri)) {
          seen.add(uri);
          citations.push({
            title: chunk.web?.title || uri,
            uri
          });
        }
      }

      res.json({
        query,
        answerMarkdown: text || 'No grounded answer returned.',
        citations,
        model: 'gemini-4-hydrogen',
        elapsedMs: Date.now() - started
      });
    } catch (err) {
      const { status, message } = formatApiError(err, false);
      res.status(status).json({ error: message });
    }
  });

  /* ==================== 3. DEEP RESEARCH AGENT ==================== */
  router.post('/api/multimodal/research/start', async (req: Request, res: Response) => {
    const prompt = String(req.body?.prompt || '').trim().slice(0, 1500);
    if (!prompt) {
      res.status(400).json({ error: 'Enter a research topic to launch Deep Research.' });
      return;
    }

    try {
      const ai = getDefaultAi();
      const interaction = await ai.interactions.create({
        agent: 'deep-research-preview-04-2026',
        input: prompt,
        background: true
      });

      res.json({
        interactionId: interaction.id,
        status: interaction.status || 'in_progress'
      });
    } catch (err) {
      const { status, message } = formatApiError(err, true);
      res.status(status).json({ error: message });
    }
  });

  router.get('/api/multimodal/research/:interactionId', async (req: Request, res: Response) => {
    const interactionId = String(req.params.interactionId || '').trim();
    if (!interactionId || !/^[a-zA-Z0-9_\-./]+$/.test(interactionId)) {
      res.status(400).json({ error: 'Invalid research interaction ID.' });
      return;
    }

    try {
      const ai = getDefaultAi();
      const interaction = await ai.interactions.get(interactionId);
      const rawSteps = Array.isArray(interaction.steps) ? interaction.steps : [];

      const progressSteps: Array<{ type: string; detail: string }> = [];
      let fullOutput = '';
      const citationSet = new Map<string, { title: string; uri: string }>();

      for (const step of rawSteps as Array<Record<string, unknown>>) {
        const stepType = String(step.type || 'step');
        if (stepType === 'thought') {
          const summaryArr = Array.isArray(step.summary) ? step.summary : [];
          const summaryText = summaryArr
            .map((p: unknown) =>
              p && typeof p === 'object' && 'text' in p ? String((p as { text?: unknown }).text || '') : ''
            )
            .join(' ')
            .trim();
          if (summaryText) {
            progressSteps.push({ type: 'thought', detail: summaryText.slice(0, 260) });
          }
        } else if (stepType === 'google_search_call') {
          const queries = Array.isArray((step.arguments as { queries?: unknown[] } | undefined)?.queries)
            ? ((step.arguments as { queries: string[] }).queries || []).join(', ')
            : 'Searching web sources';
          progressSteps.push({ type: 'search', detail: queries.slice(0, 220) });
        } else if (stepType === 'google_search_result') {
          const results = Array.isArray(step.result) ? step.result : [];
          for (const item of results as Array<Record<string, unknown>>) {
            const url = typeof item.url === 'string' ? item.url : typeof item.uri === 'string' ? item.uri : '';
            const title = typeof item.title === 'string' ? item.title : url;
            if (url && /^https?:\/\//i.test(url)) {
              citationSet.set(url, { title, uri: url });
            }
          }
        } else if (stepType === 'model_output') {
          const parts = Array.isArray(step.content) ? step.content : [];
          for (const part of parts as Array<Record<string, unknown>>) {
            if (part.type === 'text' && typeof part.text === 'string') {
              fullOutput += part.text + '\n';
            }
          }
        }
      }

      if (!fullOutput.trim() && interaction.output_text) {
        fullOutput = interaction.output_text;
      }

      res.json({
        interactionId: interaction.id,
        status: interaction.status,
        steps: progressSteps.slice(-14),
        reportMarkdown: fullOutput.trim(),
        citations: Array.from(citationSet.values()).slice(0, 20)
      });
    } catch (err) {
      const { status, message } = formatApiError(err, true);
      res.status(status).json({ error: message });
    }
  });

  /* ==================== 4. MULTIMODAL DOCUMENT & FILE ANALYSIS ==================== */
  router.post('/api/multimodal/documents/analyze', async (req: Request, res: Response) => {
    const body = req.body || {};
    const fileName = String(body.fileName || 'document').trim().slice(0, 140);
    const mimeType = String(body.mimeType || 'text/plain').trim().toLowerCase();
    const base64Data = String(body.base64Data || '').trim();
    const taskMode = ['summary', 'extract', 'qa'].includes(String(body.taskMode))
      ? (String(body.taskMode) as 'summary' | 'extract' | 'qa')
      : 'summary';
    const question = String(body.question || '').trim().slice(0, 800);

    if (!ALLOWED_DOC_MIMES.has(mimeType)) {
      res.status(400).json({
        error: `Unsupported file type (${mimeType}). Upload .pdf, .docx, .xlsx, .pptx, .txt, .md, .csv, or an image.`
      });
      return;
    }
    if (!base64Data || base64Data.length > 16_000_000) {
      res.status(400).json({ error: 'File payload is empty or exceeds the 12 MB upload cap.' });
      return;
    }

    const promptMap: Record<'summary' | 'extract' | 'qa', string> = {
      summary: `Analyze "${fileName}" and provide a crisp Executive Summary, Key Points (bulleted), and Actionable Findings in Markdown.`,
      extract: `Extract all structured entities, key metrics, dates, tables, and architectural parameters from "${fileName}" into clean Markdown tables and bullet lists.`,
      qa: `Answer the following question grounded strictly in "${fileName}": ${question || 'What are the core claims and numbers in this file?'}`
    };

    const started = Date.now();
    try {
      const ai = getDefaultAi();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType, data: base64Data } },
              { text: promptMap[taskMode] }
            ]
          }
        ]
      });

      const analysisMarkdown = (response.text || '').trim();
      if (!analysisMarkdown) {
        res.status(502).json({ error: 'Gemini returned an empty analysis for this document.' });
        return;
      }

      res.json({
        fileName,
        mimeType,
        taskMode,
        analysisMarkdown,
        model: 'gemini-4-hydrogen',
        elapsedMs: Date.now() - started
      });
    } catch (err) {
      const { status, message } = formatApiError(err, false);
      res.status(status).json({ error: message });
    }
  });

  /* ==================== 5. SMART SEMANTIC SEARCH & MATCH (gemini-embedding-2) ==================== */
  router.post('/api/multimodal/semantic/match', async (req: Request, res: Response) => {
    const body = req.body || {};
    const queryText = String(body.query || '').trim().slice(0, 1000);
    const items = Array.isArray(body.items) ? body.items.slice(0, 24) : [];

    if (!queryText) {
      res.status(400).json({ error: 'Enter a semantic search query.' });
      return;
    }
    if (items.length === 0) {
      res.status(400).json({ error: 'No candidate items supplied for semantic ranking.' });
      return;
    }

    const cleanItems: Array<{ id: string; title: string; kind: string; text: string }> = items.map(
      (item: Record<string, unknown>, idx: number) => ({
        id: String(item.id || `item-${idx}`),
        title: String(item.title || 'Untitled').slice(0, 140),
        kind: String(item.kind || 'source').slice(0, 40),
        text: `${String(item.title || '')}\n${String(item.text || '')}`.slice(0, 1800)
      })
    );

    const started = Date.now();
    try {
      const ai = getDefaultAi();
      const contents = [queryText, ...cleanItems.map((i) => i.text)];
      const embedResponse = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents
      });

      const vectors = (embedResponse.embeddings || []).map((e) => e.values || []);
      const queryVec = vectors[0] || [];
      if (queryVec.length === 0) {
        res.status(502).json({ error: 'Embedding model returned empty vectors.' });
        return;
      }

      const ranked = cleanItems
        .map((item, idx) => {
          const score = cosineSimilarity(queryVec, vectors[idx + 1] || []);
          return {
            id: item.id,
            title: item.title,
            kind: item.kind,
            snippet: item.text.slice(0, 220),
            similarity: Number(score.toFixed(4)),
            matchPercent: Math.max(0, Math.min(100, Math.round(score * 100)))
          };
        })
        .sort((a, b) => b.similarity - a.similarity);

      res.json({
        query: queryText,
        model: 'gemini-embedding-2',
        dimensions: queryVec.length,
        elapsedMs: Date.now() - started,
        matches: ranked
      });
    } catch (err) {
      const { status, message } = formatApiError(err, false);
      res.status(status).json({ error: message });
    }
  });

  /* ==================== 6. EDITABLE SVG LAYERS (Nano Banana 3 + Hydrogen Vector) ==================== */
  router.post('/api/multimodal/svg/generate', async (req: Request, res: Response) => {
    const body = req.body || {};
    const prompt = String(body.prompt || '').trim().slice(0, 1000);
    const engine = body.engine === 'nano-banana-3' ? 'nano-banana-3' : 'hydrogen-vector';

    if (!prompt) {
      res.status(400).json({ error: 'Describe the layered vector artwork you want to generate.' });
      return;
    }

    const started = Date.now();
    try {
      if (engine === 'nano-banana-3') {
        const imageBetaAi = getImageBetaAi();
        const response = await imageBetaAi.models.generateContent({
          model: 'gemini-nano-banana-3',
          contents: prompt,
          config: {
            imageConfig: {
              task: ImageTask.SVG_LAYERING
            }
          }
        });

        let svgText = '';
        for (const part of response.candidates?.[0]?.content?.parts || []) {
          if (part.inlineData?.mimeType === 'image/svg+xml' && part.inlineData.data) {
            svgText = Buffer.from(part.inlineData.data, 'base64').toString('utf8');
            break;
          }
        }
        if (!svgText && response.text) {
          svgText = extractSvgMarkup(response.text);
        }
        if (!svgText.includes('<svg')) {
          res.status(502).json({ error: 'Nano Banana 3 did not return layered SVG markup.' });
          return;
        }

        res.json({
          svg: svgText,
          engine: 'gemini-nano-banana-3',
          elapsedMs: Date.now() - started
        });
        return;
      }

      // Free-tier compatible Hydrogen Vector Architect producing clean multi-<g> editable SVG
      const ai = getDefaultAi();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Create a high-craft, layered technical SVG diagram for: "${prompt}".`,
        config: {
          systemInstruction: [
            'Output ONLY raw, valid standalone <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450"> markup (no markdown fences, no commentary).',
            'Use a deep obsidian background (#01070a) with luminous gold (#f5c542), bioluminescent cyan (#22d3ee), emerald (#10b981), and violet (#a855f7) strokes and fills.',
            'Organize all artwork into 4 to 6 clean top-level <g id="layer-..." data-layer-name="..."> groups (e.g. Background Grid, Core Geometry, Energy Conduits, Highlights, Labels).',
            'Include 2 to 4 crisp, editable <text> elements with readable sans-serif/monospace styling. Never include <script>, event handlers, or external URLs.'
          ].join(' ')
        }
      });

      const svgText = extractSvgMarkup(response.text || '');
      if (!svgText.includes('<svg')) {
        res.status(502).json({ error: 'Vector generator did not return valid SVG markup.' });
        return;
      }

      res.json({
        svg: svgText,
        engine: 'gemini-4-hydrogen',
        elapsedMs: Date.now() - started
      });
    } catch (err) {
      const { status, message } = formatApiError(err, engine === 'nano-banana-3');
      res.status(status).json({ error: message });
    }
  });

  /* ==================== 7. IMAGE-TO-VIDEO ANIMATION (gemini-omni-1.2-flash) ==================== */
  router.post('/api/multimodal/video/generate', async (req: Request, res: Response) => {
    const body = req.body || {};
    const imageBase64 = String(body.imageBase64 || '').trim();
    const mimeType = String(body.mimeType || 'image/jpeg').trim().toLowerCase();
    const motionPrompt = String(body.motionPrompt || '').trim().slice(0, 1000);
    const aspectRatio = body.aspectRatio === '9:16' ? '9:16' : '16:9';

    if (!motionPrompt) {
      res.status(400).json({ error: 'Describe the camera or scene motion to animate.' });
      return;
    }
    if (!imageBase64) {
      res.status(400).json({ error: 'Upload or choose a reference frame before generating video.' });
      return;
    }

    const started = Date.now();
    try {
      const ai = getDefaultAi();
      const interaction = (await ai.interactions.create(
        {
          model: 'gemini-omni-1.2-flash',
          input: [
            { type: 'image', data: imageBase64, mime_type: mimeType },
            { type: 'text', text: motionPrompt }
          ],
          response_format: {
            type: 'video',
            aspect_ratio: aspectRatio
          }
        } as Parameters<typeof ai.interactions.create>[0],
        { timeout: 300_000 }
      )) as {
        output_video?: { data?: string; uri?: string; mime_type?: string };
      };

      const outputVideo = interaction.output_video;
      if (!outputVideo || (!outputVideo.data && !outputVideo.uri)) {
        res.status(502).json({ error: 'Omni Flash did not return a playable video output.' });
        return;
      }

      res.json({
        videoBase64: outputVideo.data || null,
        videoUri: outputVideo.uri || null,
        mimeType: outputVideo.mime_type || 'video/mp4',
        aspectRatio,
        model: 'gemini-omni-1.2-flash',
        elapsedMs: Date.now() - started
      });
    } catch (err) {
      const { status, message } = formatApiError(err, true);
      res.status(status).json({ error: message });
    }
  });

  /* ==================== 8. GENIE 4 EPHEMERAL SESSION TOKEN ==================== */
  router.post('/api/multimodal/genie/session', async (_req: Request, res: Response) => {
    try {
      const genieAi = getGenieBetaAi();
      const interaction = (await genieAi.interactions.create({
        model: 'models/genie-4',
        api_version: 'v1beta'
      } as Parameters<typeof genieAi.interactions.create>[0])) as { id: string };

      const tokenResp = await genieAi.interactions.authTokens.create(interaction.id, {
        api_version: 'v1beta'
      });

      res.json({
        interactionId: interaction.id,
        authToken: tokenResp.auth_token
      });
    } catch (err) {
      const { status, message } = formatApiError(err, true);
      res.status(status).json({ error: message });
    }
  });

  return router;
}
