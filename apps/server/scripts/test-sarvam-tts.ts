import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFile } from 'node:fs/promises';
import dotenv from 'dotenv';
import { SarvamAIClient } from 'sarvamai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

async function main() {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('SARVAM_API_KEY is missing in .env');
  }

  const client = new SarvamAIClient({ apiSubscriptionKey: apiKey });
  const response = await client.textToSpeech.convert({
    text: 'Namaste! Welcome to Twiggy Genie. Your spicy paneer biryani will arrive in 25 minutes.',
    language_code: 'en-IN',
    model: 'bulbul:v4-flash',
    speaker: 'simran_en_customer',
    pace: 1.0,
    speech_sample_rate: 22050,
  });

  const audioBase64 = response.audios?.[0];
  if (!audioBase64) {
    throw new Error('No audio returned by Sarvam AI.');
  }

  const outPath = path.resolve(__dirname, 'sarvam-test.wav');
  const buf = Buffer.from(audioBase64, 'base64');
  await writeFile(outPath, buf);
  console.log(`Sarvam AI Bulbul v4 Flash OK — saved ${buf.length} bytes to ${outPath}`);
}

main().catch((err) => {
  console.error('Sarvam TTS test failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
