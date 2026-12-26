import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env (works whether started from repo root or apps/server)
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

export const config = {
  port: Number(process.env.PORT ?? 4000),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  publicBaseUrl: process.env.PUBLIC_BASE_URL ?? `http://localhost:${process.env.PORT ?? 4000}`,
  jwtSecret:
    process.env.JWT_SECRET ?? 'dev-only-twiggy-genie-secret-change-in-production-32chars',
  databaseUrl: process.env.DATABASE_URL?.trim() || '',
  orderStepIntervalMs: Number(process.env.ORDER_STEP_INTERVAL_MS ?? 8000),
  confirmationTtlSeconds: Number(process.env.CONFIRMATION_TTL_SECONDS ?? 300),
  highValueThresholdInr: Number(process.env.HIGH_VALUE_THRESHOLD_INR ?? 2000),
  deliveryFeeInr: 30,
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
  sarvamApiKey: process.env.SARVAM_API_KEY?.trim() || '',
  firebaseWebApiKey:
    process.env.FIREBASE_WEB_API_KEY?.trim() ||
    process.env.VITE_FIREBASE_API_KEY?.trim() ||
    '',
  datasetDir: path.resolve(__dirname, '../../../twiggy_genie_v1'),
};
