import http from 'node:http';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { getStore } from './store/index.js';
import { apiRouter } from './routes/api.js';
import { groupsRouter } from './routes/groups.js';
import { chatRouter } from './routes/chat.js';
import { voiceAuthRouter } from './routes/voice-auth.js';
import { attachGeminiLiveWebSocket } from './ws/live-voice.js';
import { requireAuth } from './middleware/auth.js';
import { handleMcpRequest } from './mcp/server.js';
import { hashPassword } from './utils/auth.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  const allowedOrigin = config.corsOrigin.replace(/\/$/, '');
  app.use(
    cors({
      origin: allowedOrigin === '*' ? true : [allowedOrigin, 'http://localhost:5173', 'http://localhost:3000'],
      credentials: true,
    })
  );
  app.use(express.json({ limit: '12mb' }));

  // Basic rate limiting for API safety
  app.use(
    '/api',
    rateLimit({
      windowMs: 60 * 1000,
      max: 240,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  // Health & metadata
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'twiggy-genie-server',
      storage: getStore().mode,
      llmProvider:
        config.geminiApiKey && !config.geminiApiKey.startsWith('your-gemini-api-key')
          ? `gemini (${config.geminiModel})`
          : 'deterministic-fallback',
      mcpEndpoint: '/mcp',
      tools: [
        'search_restaurants',
        'get_menu',
        'add_to_cart',
        'view_cart',
        'preview_order',
        'place_order',
        'track_order',
        'cancel_order',
      ],
    });
  });

  // Remote MCP Server (Streamable HTTP) with per-user Bearer auth
  app.post('/mcp', requireAuth, handleMcpRequest);
  app.get('/mcp', (_req, res) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed in stateless Streamable HTTP mode. Use POST /mcp.' },
      id: null,
    });
  });
  app.delete('/mcp', (_req, res) => {
    res.status(405).json({
      jsonrpc: '2.0',
      error: { code: -32000, message: 'Method not allowed in stateless Streamable HTTP mode.' },
      id: null,
    });
  });

  // REST APIs
  app.use('/api', apiRouter);
  app.use('/api', voiceAuthRouter);
  app.use('/api/groups', groupsRouter);
  app.use('/api/chat', chatRouter);

  return app;
}

async function seedDemoUserIfMissing() {
  const store = getStore();
  const demoEmail = 'demo@twiggy.in';
  const existing = await store.findUserByEmail(demoEmail);
  if (!existing) {
    await store.createUserWithProfile({
      email: demoEmail,
      name: 'Rakesh (Demo)',
      passwordHash: hashPassword('TwiggyDemo123!'),
      diet: 'veg',
      allergens: ['peanut'],
      defaultBudget: 500,
      city: 'Bengaluru',
      addressLine: 'Indiranagar 100 Feet Road',
    });
  }
}

async function main() {
  const store = getStore();
  await store.init();
  await seedDemoUserIfMissing();

  const app = createApp();
  const server = http.createServer(app);
  attachGeminiLiveWebSocket(server);
  server.listen(config.port, () => {
    console.log(`Twiggy Genie server running on http://localhost:${config.port} (storage: ${store.mode})`);
    console.log(`Remote MCP endpoint: http://localhost:${config.port}/mcp`);
    console.log(`Gemini Live Voice WS: ws://localhost:${config.port}/ws/live`);
  });
}

// Only start listener when invoked directly (not imported by tests)
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isDirectRun) {
  main().catch((err) => {
    console.error('Fatal server startup error:', err);
    process.exit(1);
  });
}
