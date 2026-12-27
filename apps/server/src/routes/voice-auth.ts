import { Router, type Response } from 'express';
import { SarvamAIClient } from 'sarvamai';
import { z } from 'zod';
import { config } from '../config.js';
import { getStore } from '../store/index.js';
import { hashPassword, signToken } from '../utils/auth.js';

export const voiceAuthRouter = Router();

// Short-lived in-memory OTP store (keyed by normalized phone number)
const otpStore = new Map<string, { code: string; expiresAt: number }>();

function handleErr(res: Response, err: unknown) {
  if (err instanceof z.ZodError) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid input.', issues: err.flatten() });
    return;
  }
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: err instanceof Error ? err.message : 'Something went wrong.',
  });
}

// ---- Phone + OTP Auth (Zomato/Swiggy style) ----
voiceAuthRouter.post('/auth/otp/send', async (req, res) => {
  try {
    const schema = z.object({
      phone: z.string().regex(/^\d{10}$/, 'Enter a valid 10-digit Indian mobile number'),
    });
    const { phone } = schema.parse(req.body);
    // Generate 6-digit OTP (demo mode returns devOtp so anyone can test without an SMS bill)
    const code = String(Math.floor(100000 + Math.random() * 900000));
    otpStore.set(phone, { code, expiresAt: Date.now() + 5 * 60 * 1000 });
    res.json({
      sent: true,
      phone: `+91-${phone}`,
      expiresInSeconds: 300,
      demoOtp: code,
      message: 'OTP sent (demo mode: auto-shown because no SMS gateway is attached).',
    });
  } catch (err) {
    handleErr(res, err);
  }
});

voiceAuthRouter.post('/auth/otp/verify', async (req, res) => {
  try {
    const schema = z.object({
      phone: z.string().regex(/^\d{10}$/),
      otp: z.string().length(6),
      name: z.string().optional(),
    });
    const { phone, otp, name } = schema.parse(req.body);
    const entry = otpStore.get(phone);
    if (!entry || entry.expiresAt < Date.now() || entry.code !== otp) {
      res.status(401).json({ error: 'INVALID_OTP', message: 'Invalid or expired OTP. Please request a new code.' });
      return;
    }
    otpStore.delete(phone);

    const store = getStore();
    const email = `phone_${phone}@twiggy.in`;
    let user = await store.findUserByEmail(email);
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      const created = await store.createUserWithProfile({
        email,
        name: name?.trim() || `Foodie ${phone.slice(-4)}`,
        passwordHash: hashPassword(`otp_${phone}_${Date.now()}`),
        diet: 'veg',
        allergens: [],
        defaultBudget: 500,
        city: 'Bengaluru',
        addressLine: 'Indiranagar, Bengaluru',
      });
      user = created.user;
    }

    const profile = await store.getProfile(user.id);
    const addresses = await store.getAddresses(user.id);
    const token = signToken(user.id, user.email, false);

    res.json({
      token,
      isNewUser,
      user: { id: user.id, email: user.email, name: user.name },
      profile,
      addresses,
    });
  } catch (err) {
    handleErr(res, err);
  }
});

// ---- Google Sign-In (demo-ready OAuth bridge) ----
voiceAuthRouter.post('/auth/google', async (req, res) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      name: z.string().min(1),
    });
    const { email, name } = schema.parse(req.body);
    const store = getStore();
    let user = await store.findUserByEmail(email);
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      const created = await store.createUserWithProfile({
        email,
        name: name.trim(),
        passwordHash: hashPassword(`google_${email}_${Date.now()}`),
        diet: 'veg',
        allergens: [],
        defaultBudget: 500,
        city: 'Bengaluru',
        addressLine: 'Koramangala, Bengaluru',
      });
      user = created.user;
    }

    const profile = await store.getProfile(user.id);
    const addresses = await store.getAddresses(user.id);
    const token = signToken(user.id, user.email, false);

    res.json({
      token,
      isNewUser,
      user: { id: user.id, email: user.email, name: user.name },
      profile,
      addresses,
    });
  } catch (err) {
    handleErr(res, err);
  }
});

// ---- Multimodal Audio Transcription via Gemini 2.5 Flash ----
voiceAuthRouter.post('/voice/transcribe', async (req, res) => {
  try {
    const schema = z.object({
      audioBase64: z.string().min(20),
      mimeType: z.string().default('audio/webm'),
    });
    const { audioBase64, mimeType } = schema.parse(req.body);

    if (!config.geminiApiKey || config.geminiApiKey.startsWith('your-gemini-api-key')) {
      res.status(503).json({
        error: 'GEMINI_NOT_CONFIGURED',
        message: 'GEMINI_API_KEY is not configured for voice transcription.',
      });
      return;
    }

    // Strip any codec suffix like "audio/webm;codecs=opus" -> "audio/webm"
    const cleanMime = mimeType.split(';')[0].trim() || 'audio/webm';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.geminiModel
    )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: 'Transcribe the spoken food-ordering audio accurately into plain text in ONLY English or Hinglish (Hindi words transliterated strictly in Roman/Latin script, e.g. "fast", "mujhe veg biryani chahiye"). NEVER output Devanagari or any other script. Output ONLY the exact transcript text with no quotes, labels, or commentary. If the audio is silent or unintelligible, return an empty string.',
              },
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: audioBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
        },
      }),
    });

    const data = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
      error?: { message?: string };
    };

    if (!resp.ok || data.error) {
      res.status(502).json({
        error: 'TRANSCRIBE_FAILED',
        message: data.error?.message ?? `Gemini audio transcription failed (${resp.status}).`,
      });
      return;
    }

    const transcript = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join(' ')
      .trim();

    res.json({ transcript });
  } catch (err) {
    handleErr(res, err);
  }
});

// ---- Sarvam AI Bulbul v4 Flash Text-to-Speech ----
voiceAuthRouter.post('/voice/tts', async (req, res) => {
  try {
    const schema = z.object({
      text: z.string().min(1).max(1200),
      targetLanguageCode: z.string().default('en-IN'),
      speaker: z.string().default('simran_en_customer'),
    });
    const { text, targetLanguageCode, speaker } = schema.parse(req.body);

    if (!config.sarvamApiKey || config.sarvamApiKey.startsWith('your-sarvam-api-key')) {
      res.status(503).json({
        error: 'SARVAM_NOT_CONFIGURED',
        message: 'SARVAM_API_KEY is not configured.',
      });
      return;
    }

    const client = new SarvamAIClient({ apiSubscriptionKey: config.sarvamApiKey });
    const response = await client.textToSpeech.convert({
      text,
      language_code: targetLanguageCode as 'en-IN',
      model: 'bulbul:v4-flash',
      speaker: speaker as 'simran_en_customer',
      pace: 1.0,
      speech_sample_rate: 22050,
    });

    const audioBase64 = response.audios?.[0];
    if (!audioBase64) {
      res.status(502).json({ error: 'TTS_EMPTY', message: 'No audio returned by Sarvam AI.' });
      return;
    }

    res.json({ audioBase64, mimeType: 'audio/wav', model: 'bulbul:v4-flash' });
  } catch (err) {
    handleErr(res, err);
  }
});

// ---- Firebase Authentication: Server-Side ID Token Verification Bridge ----
voiceAuthRouter.post('/auth/firebase', async (req, res) => {
  try {
    const schema = z.object({
      idToken: z.string().min(20),
      name: z.string().optional(),
    });
    const { idToken, name } = schema.parse(req.body);

    if (!config.firebaseWebApiKey) {
      res.status(503).json({
        error: 'FIREBASE_NOT_CONFIGURED',
        message: 'Set FIREBASE_WEB_API_KEY (or VITE_FIREBASE_API_KEY) on the server to verify Firebase ID tokens.',
      });
      return;
    }

    // Verify Firebase ID token server-side via Google Identity Platform
    const verifyResp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        config.firebaseWebApiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    const data = (await verifyResp.json()) as {
      users?: Array<{
        localId: string;
        email?: string;
        phoneNumber?: string;
        displayName?: string;
      }>;
      error?: { message?: string };
    };

    if (!verifyResp.ok || !data.users?.length) {
      res.status(401).json({
        error: 'INVALID_FIREBASE_TOKEN',
        message: data.error?.message ?? 'Invalid or expired Firebase ID token.',
      });
      return;
    }

    const fbUser = data.users[0];
    const email =
      fbUser.email ||
      (fbUser.phoneNumber
        ? `phone_${fbUser.phoneNumber.replace(/\D/g, '').slice(-10)}@twiggy.in`
        : `fb_${fbUser.localId}@twiggy.in`);
    const displayName = name?.trim() || fbUser.displayName || 'Twiggy User';

    const store = getStore();
    let user = await store.findUserByEmail(email);
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      const created = await store.createUserWithProfile({
        email,
        name: displayName,
        passwordHash: hashPassword(`fb_${fbUser.localId}_${Date.now()}`),
        diet: 'veg',
        allergens: [],
        defaultBudget: 500,
        city: 'Bengaluru',
        addressLine: 'Indiranagar, Bengaluru',
      });
      user = created.user;
    }

    const profile = await store.getProfile(user.id);
    const addresses = await store.getAddresses(user.id);
    const token = signToken(user.id, user.email, false);

    res.json({
      token,
      isNewUser,
      firebaseUid: fbUser.localId,
      user: { id: user.id, email: user.email, name: user.name },
      profile,
      addresses,
    });
  } catch (err) {
    handleErr(res, err);
  }
});
