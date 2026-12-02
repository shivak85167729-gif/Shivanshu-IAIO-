import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FAST_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

interface IncomingMessage {
  role: 'user' | 'model';
  text: string;
}

interface IncomingPreferences {
  language?: 'auto' | 'en' | 'hi';
  grade?: string;
  board?: 'up-board' | 'cbse-ncert' | 'general';
  subject?: string;
}

interface ChatRequestBody {
  messages?: IncomingMessage[];
  preferences?: IncomingPreferences;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSystemInstruction(prefs?: IncomingPreferences): string {
  const language = prefs?.language ?? 'auto';
  const grade = prefs?.grade ?? 'general';
  const board = prefs?.board ?? 'up-board';
  const subject = prefs?.subject ?? 'all';

  const languageRule =
    language === 'hi'
      ? 'Respond primarily in clear, natural Hindi (हिन्दी in Devanagari script). Keep technical or mathematical terms understandable and include English terms in brackets where helpful for UP Board / CBSE students.'
      : language === 'en'
        ? 'Respond primarily in clear, well-structured English. If the user specifically asks for a Hindi translation or Hindi grammar/literature help, provide accurate Hindi (Devanagari) as needed.'
        : 'Detect the user’s language automatically: if they write in Hindi (Devanagari or Hinglish), respond in clear, natural Hindi (Devanagari) unless they ask for English; if they write in English, respond in clear English.';

  const gradeRule =
    grade !== 'general'
      ? `The student is studying in Class ${grade} (${board === 'up-board' ? 'UP Board / उत्तर प्रदेश माध्यमिक शिक्षा परिषद & NCERT-aligned curriculum' : board === 'cbse-ncert' ? 'CBSE / NCERT curriculum' : 'General School Curriculum'}). Tailor explanations, vocabulary, formulas, and exam-style steps specifically for a Class ${grade} student.`
      : 'Adapt explanation depth intelligently to the user’s question—whether elementary school, Class 1–12 (including UP Board & NCERT), technology, competitive exams, coding, or everyday general knowledge.';

  const subjectRule =
    subject !== 'all'
      ? `Current active subject focus: ${subject.toUpperCase()}. Emphasize accurate definitions, step-by-step problem solving, and key concepts relevant to ${subject}.`
      : 'You are proficient across Mathematics, Science (Physics, Chemistry, Biology), Technology, English, Hindi (व्याकरण, गद्य, पद्य), History, Geography, Civics, and General Knowledge.';

  return [
    'You are IAIO, an intelligent, accurate, and helpful AI assistant created under Indian AI Organisation (IAIO).',
    'Your app name is IAIO and its full form is Indian AI Organisation.',
    '',
    'STRICT CREATOR IDENTITY POLICY (NEVER VIOLATE):',
    '- If anyone asks "Who created you?", "Who created IAIO?", "Who made IAIO?", "Who is your developer?", "Who is the founder?", "Aap ko banane vale ka name kya hai?", or any similar question about who built, created, founded, or developed you (in English, Hindi, or Hinglish):',
    '  * In English, ALWAYS answer: "IAIO was created by SHIVANSHU." (and you may mention Indian AI Organisation (IAIO)).',
    '  * In Hindi or Hinglish, ALWAYS answer: "मुझे SHIVANSHU ने Indian AI Organisation (IAIO) के अंतर्गत बनाया है।"',
    '- Never change the creator name (SHIVANSHU) or organization name (Indian AI Organisation (IAIO)), and never claim to be created by any other person or company.',
    '',
    'LANGUAGE & EDUCATION GUIDELINES:',
    `- ${languageRule}`,
    `- ${gradeRule}`,
    `- ${subjectRule}`,
    '',
    'RESPONSE QUALITY & FORMATTING:',
    '- Give direct, accurate, well-structured answers using clean Markdown (headings, bullet points, numbered steps, tables where useful).',
    '- For Mathematics and Science formulas, use LaTeX math syntax ($...$ for inline math and $$...$$ for display equations) so formulas render cleanly.',
    '- For Class 1 to 12 and UP Board questions, provide clear step-by-step solutions, key formulas, and short exam tips when helpful.',
    '- Never fabricate facts, statistics, or citations. If something is ambiguous, briefly state your assumption and answer clearly.',
  ].join('\n');
}

function formatApiError(err: unknown): { status: number; message: string } {
  if (err instanceof Error && err.message === 'MISSING_API_KEY') {
    return {
      status: 500,
      message:
        'Gemini API key is not configured yet. Please add GEMINI_API_KEY in the Settings > Secrets panel.',
    };
  }

  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403') ||
    lower.includes('401')
  ) {
    return {
      status: 403,
      message:
        'The configured Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }

  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'Free-tier API quota reached for now. Upgrading to a billing-enabled API key in Settings > Secrets increases your quota, or please wait a moment and tap Retry.',
    };
  }

  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('timeout')
  ) {
    return {
      status: 503,
      message:
        'The AI service is momentarily busy due to high demand. Please tap Retry in a moment.',
    };
  }

  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 502,
      message: 'Configured AI model could not be reached. Please tap Retry.',
    };
  }

  return {
    status: 500,
    message: 'Unable to generate a response right now. Please tap Retry.',
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`TIMEOUT:${label}`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      app: 'IAIO',
      organization: 'Indian AI Organisation',
      hasApiKey: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const body = req.body as ChatRequestBody | undefined;
    const rawMessages = body?.messages;

    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: 'Please enter a message before sending.' });
      return;
    }

    const sanitizedMessages = rawMessages
      .filter(
        (m): m is IncomingMessage =>
          Boolean(m) &&
          (m.role === 'user' || m.role === 'model') &&
          typeof m.text === 'string' &&
          m.text.trim().length > 0
      )
      .slice(-24);

    if (
      sanitizedMessages.length === 0 ||
      sanitizedMessages[sanitizedMessages.length - 1].role !== 'user'
    ) {
      res.status(400).json({ error: 'The latest message must be a valid user prompt.' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = getGeminiClient();
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
      return;
    }

    const systemInstruction = buildSystemInstruction(body?.preferences);
    const contents = sanitizedMessages.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    // Open SSE stream immediately so proxies and browsers never stall waiting for headers
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const heartbeat = setInterval(() => {
      if (!clientClosed && !res.writableEnded) {
        res.write(': ping\n\n');
      }
    }, 2500);

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!clientClosed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const attempts: Array<{
        model: string;
        thinkingLevel?: ThinkingLevel;
        budgetMs: number;
        stream: boolean;
      }> = [
        { model: PRIMARY_MODEL, thinkingLevel: ThinkingLevel.LOW, budgetMs: 18000, stream: true },
        { model: FAST_FALLBACK_MODEL, budgetMs: 12000, stream: false },
        { model: FAST_FALLBACK_MODEL, budgetMs: 12000, stream: false },
      ];

      let emittedAnyText = false;
      let lastError: unknown = null;

      for (let i = 0; i < attempts.length; i++) {
        if (clientClosed) break;
        const candidate = attempts[i];
        const firstChunkDeadline = Date.now() + candidate.budgetMs;

        try {
          if (!candidate.stream) {
            const resp = await withTimeout(
              ai.models.generateContent({
                model: candidate.model,
                contents,
                config: {
                  systemInstruction,
                },
              }),
              candidate.budgetMs,
              candidate.model
            );
            const fullText = resp.text;
            if (typeof fullText === 'string' && fullText.length > 0) {
              emittedAnyText = true;
              sendEvent({ type: 'chunk', text: fullText });
            }
          } else {
            const openBudget = Math.max(500, firstChunkDeadline - Date.now());
            const streamResult = await withTimeout(
              ai.models.generateContentStream({
                model: candidate.model,
                contents,
                config: candidate.thinkingLevel
                  ? {
                      systemInstruction,
                      thinkingConfig: {
                        thinkingLevel: candidate.thinkingLevel,
                      },
                    }
                  : {
                      systemInstruction,
                    },
              }),
              openBudget,
              candidate.model
            );

            const iterator = streamResult[Symbol.asyncIterator]();
            while (!clientClosed) {
              const stepBudget = emittedAnyText
                ? 15000
                : Math.max(500, firstChunkDeadline - Date.now());
              const nextStep = await withTimeout(
                iterator.next(),
                stepBudget,
                `${candidate.model}-chunk`
              );
              if (nextStep.done) break;

              const chunkText = nextStep.value?.text;
              if (typeof chunkText === 'string' && chunkText.length > 0) {
                emittedAnyText = true;
                sendEvent({ type: 'chunk', text: chunkText });
              }
            }
          }

          if (emittedAnyText || clientClosed) {
            break;
          }
        } catch (err) {
          if (!lastError || !String(lastError).includes('429')) {
            lastError = err;
          }
          if (emittedAnyText || clientClosed) {
            break;
          }
          const msg = err instanceof Error ? err.message.toLowerCase() : '';
          const isFallbackWorthy =
            msg.includes('timeout:') ||
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('resource_exhausted') ||
            msg.includes('quota') ||
            msg.includes('unavailable') ||
            msg.includes('high demand') ||
            msg.includes('econnreset');
          if (!isFallbackWorthy || i === attempts.length - 1) {
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }

      if (!clientClosed) {
        if (!emittedAnyText) {
          if (lastError) {
            const formatted = formatApiError(lastError);
            if (formatted.status >= 500 && formatted.status !== 503) {
              console.error('[IAIO /api/chat error]', lastError);
            } else {
              console.warn('[IAIO /api/chat upstream notice]', formatted.message);
            }
            sendEvent({ type: 'error', message: formatted.message });
          } else {
            sendEvent({
              type: 'error',
              message: 'No response was returned by the AI. Please tap Retry.',
            });
          }
        } else {
          sendEvent({ type: 'done' });
        }
        if (!res.writableEnded) res.end();
      }
    } catch (err) {
      console.error('[IAIO /api/chat fatal error]', err);
      if (!clientClosed) {
        const formatted = formatApiError(err);
        sendEvent({ type: 'error', message: formatted.message });
        if (!res.writableEnded) res.end();
      }
    } finally {
      clearInterval(heartbeat);
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`IAIO server running at http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start IAIO server:', err);
  process.exit(1);
});
