import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const GOOGLE_CAL_BASE = 'https://www.googleapis.com/calendar/v3';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

async function forwardGoogleRequest(
  res: Response,
  url: string,
  token: string,
  init: RequestInit = {}
) {
  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });

    if (response.status === 204) {
      res.status(204).end();
      return;
    }

    const text = await response.text();
    let payload: unknown = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { message: text };
      }
    }

    res.status(response.status).json(payload ?? {});
  } catch (err) {
    console.error('Google Calendar proxy error:', err);
    res.status(502).json({ error: 'Unable to reach Google Calendar right now.' });
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Natural-language quick-add event parser powered by Gemini (server-side)
  app.post('/api/calendar/quick-add-parse', async (req, res) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const referenceDate =
      typeof req.body?.referenceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.referenceDate)
        ? req.body.referenceDate
        : new Date().toISOString().slice(0, 10);
    const timeZone =
      typeof req.body?.timeZone === 'string' && req.body.timeZone.trim()
        ? req.body.timeZone.trim()
        : 'UTC';

    if (!text) {
      res.status(400).json({ error: 'Please enter a quick-add event description.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini quick-add service is unavailable without an API key.' });
      return;
    }

    try {
      const schema = {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          location: { type: 'string' },
          description: { type: 'string' },
          isAllDay: { type: 'boolean' },
          startDate: { type: 'string' },
          startTime: { type: 'string' },
          endDate: { type: 'string' },
          endTime: { type: 'string' },
        },
        required: ['summary', 'location', 'description', 'isAllDay', 'startDate', 'startTime', 'endDate', 'endTime'],
      };

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Parse a natural-language calendar quick-add phrase into structured Google Calendar fields. ' +
          'Use YYYY-MM-DD for startDate and endDate, and 24-hour HH:mm for startTime and endTime. ' +
          'If no duration is stated for a timed event, default to 1 hour. If no time is stated, set isAllDay true with startTime "09:00" and endTime "10:00" and endDate equal to startDate.',
        input: `Reference date: ${referenceDate}\nTime zone: ${timeZone}\nQuick add phrase: "${text}"`,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const rawOutput = interaction.output_text;
      if (!rawOutput) {
        res.status(502).json({ error: 'Empty response from Gemini quick-add parser.' });
        return;
      }

      const parsed = JSON.parse(rawOutput);
      res.json({ draft: parsed });
    } catch (err) {
      console.error('Gemini quick-add error:', err);
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to parse event with Gemini right now.',
      });
    }
  });

  // List user's Google Calendars
  app.get('/api/calendar/calendars', async (req, res) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const url = `${GOOGLE_CAL_BASE}/users/me/calendarList?minAccessRole=reader&showHidden=false`;
    await forwardGoogleRequest(res, url, token);
  });

  // List events for a specific calendar within [timeMin, timeMax]
  app.get('/api/calendar/events', async (req, res) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const calendarId = typeof req.query.calendarId === 'string' ? req.query.calendarId : 'primary';
    const timeMin = typeof req.query.timeMin === 'string' ? req.query.timeMin : '';
    const timeMax = typeof req.query.timeMax === 'string' ? req.query.timeMax : '';

    const params = new URLSearchParams({
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '250',
    });
    if (timeMin) params.set('timeMin', timeMin);
    if (timeMax) params.set('timeMax', timeMax);

    const url = `${GOOGLE_CAL_BASE}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`;
    await forwardGoogleRequest(res, url, token);
  });

  // Create a new event
  app.post('/api/calendar/events', async (req, res) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const { calendarId, event } = req.body ?? {};
    if (typeof calendarId !== 'string' || !calendarId || !event || typeof event.summary !== 'string' || !event.summary.trim()) {
      res.status(400).json({ error: 'Invalid calendar event payload.' });
      return;
    }

    const url = `${GOOGLE_CAL_BASE}/calendars/${encodeURIComponent(calendarId)}/events`;
    await forwardGoogleRequest(res, url, token, {
      method: 'POST',
      body: JSON.stringify(event),
    });
  });

  // Update an existing event
  app.patch('/api/calendar/events/:eventId', async (req, res) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const { eventId } = req.params;
    const { calendarId, event } = req.body ?? {};
    if (typeof calendarId !== 'string' || !calendarId || !eventId || !event) {
      res.status(400).json({ error: 'Invalid update payload.' });
      return;
    }

    const url = `${GOOGLE_CAL_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`;
    await forwardGoogleRequest(res, url, token, {
      method: 'PATCH',
      body: JSON.stringify(event),
    });
  });

  // Delete an event
  app.delete('/api/calendar/events/:eventId', async (req, res) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const { eventId } = req.params;
    const calendarId = typeof req.query.calendarId === 'string' ? req.query.calendarId : '';
    if (!calendarId || !eventId) {
      res.status(400).json({ error: 'Missing calendarId or eventId.' });
      return;
    }

    const url = `${GOOGLE_CAL_BASE}/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`;
    await forwardGoogleRequest(res, url, token, {
      method: 'DELETE',
    });
  });

  if (IS_PROD && fs.existsSync(path.resolve(__dirname, 'dist'))) {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.resolve(__dirname, 'dist/index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Calworld server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
