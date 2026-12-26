import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';

const EXIT_PHRASES = [
  "i don't want this",
  'i dont want this',
  'stop listening',
  'exit voice',
  'close voice',
  'cancel voice',
  'band karo',
  'goodbye',
  'bye genie',
  'bye',
  'exit',
];

export function isVoiceExitCommand(text: string): boolean {
  const lower = text.trim().toLowerCase().replace(/[.!?]+$/g, '');
  return EXIT_PHRASES.some((p) => lower === p || lower.includes(p));
}

/**
 * Production voice hook supporting BOTH:
 * 1. Push-to-talk recording (`startRecording` / `stopRecording`).
 * 2. Continuous Hands-Free **Live Voice Mode** (ChatGPT voice-assistant style):
 *    Auto-records with Web Audio API silence detection -> transcribes via Gemini
 *    -> sends to Genie (/mcp) -> speaks reply (Sarvam Bulbul v4 Flash primary,
 *    automatic browser `speechSynthesis` fallback) -> auto-listens again until
 *    the user says "exit" / "bye" / "I don't want this" or clicks X!
 */
export function useVoice(onTranscript: (text: string, fromVoice: boolean) => void) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [liveMode, setLiveMode] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [activeTtsEngine, setActiveTtsEngine] = useState<'sarvam' | 'browser' | null>(null);

  const liveModeRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const cleanupRecording = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (vadRafRef.current) {
      cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setSeconds(0);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
    setActiveTtsEngine(null);
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  }, []);

  const stopLiveMode = useCallback(() => {
    liveModeRef.current = false;
    setLiveMode(false);
    stopRecording();
    stopSpeaking();
    cleanupRecording();
  }, [cleanupRecording, stopRecording, stopSpeaking]);

  useEffect(() => {
    return () => {
      liveModeRef.current = false;
      cleanupRecording();
      stopSpeaking();
    };
  }, [cleanupRecording, stopSpeaking]);

  const startRecording = useCallback(
    async (withSilenceDetection = false) => {
      setVoiceError(null);
      stopSpeaking();
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setVoiceError('Microphone API not available. Open on http://localhost or HTTPS.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        chunksRef.current = [];

        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';

        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };

        recorder.onstop = async () => {
          const finalMime = recorder.mimeType || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: finalMime });
          cleanupRecording();

          if (blob.size < 400) {
            if (liveModeRef.current) {
              // Retry listening gently in live mode
              window.setTimeout(() => {
                if (liveModeRef.current) void startRecording(true);
              }, 350);
            } else {
              setVoiceError('Recording too short — speak for at least 1 second.');
            }
            return;
          }

          setTranscribing(true);
          try {
            const base64 = await blobToBase64(blob);
            const { transcript } = await api.transcribeAudio(base64, finalMime);
            if (!transcript) {
              if (liveModeRef.current) {
                window.setTimeout(() => {
                  if (liveModeRef.current) void startRecording(true);
                }, 400);
              } else {
                setVoiceError('Could not hear clearly. Please try speaking closer to the mic.');
              }
            } else if (isVoiceExitCommand(transcript)) {
              stopLiveMode();
              setVoiceError(null);
            } else {
              onTranscript(transcript, true);
            }
          } catch (err) {
            setVoiceError(err instanceof Error ? err.message : 'Transcription failed.');
            if (liveModeRef.current) {
              stopLiveMode();
            }
          } finally {
            setTranscribing(false);
          }
        };

        recorder.start(250);
        setRecording(true);
        setSeconds(0);

        timerRef.current = window.setInterval(() => {
          setSeconds((s) => {
            if (s >= 24) {
              stopRecording();
              return 25;
            }
            return s + 1;
          });
        }, 1000);

        // Web Audio API silence detection for hands-free Live Voice Mode
        if (withSilenceDetection) {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            audioCtxRef.current = ctx;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 512;
            source.connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);

            let speechDetected = false;
            let silenceStart = 0;
            const startedAt = Date.now();

            const check = () => {
              if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') return;
              analyser.getByteTimeDomainData(data);
              let sum = 0;
              for (let i = 0; i < data.length; i++) {
                const v = (data[i] - 128) / 128;
                sum += v * v;
              }
              const rms = Math.sqrt(sum / data.length);
              const now = Date.now();

              if (rms > 0.032) {
                speechDetected = true;
                silenceStart = 0;
              } else if (speechDetected) {
                if (!silenceStart) silenceStart = now;
                if (now - silenceStart > 1400) {
                  stopRecording();
                  return;
                }
              } else if (now - startedAt > 9000) {
                // Stop quietly if nobody spoke for 9s
                stopRecording();
                return;
              }
              vadRafRef.current = requestAnimationFrame(check);
            };
            vadRafRef.current = requestAnimationFrame(check);
          }
        }
      } catch (err) {
        cleanupRecording();
        setRecording(false);
        liveModeRef.current = false;
        setLiveMode(false);
        const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
        setVoiceError(
          msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')
            ? 'Microphone permission denied. Allow mic access in your browser address bar.'
            : msg
        );
      }
    },
    [cleanupRecording, onTranscript, stopLiveMode, stopRecording, stopSpeaking]
  );

  const startLiveMode = useCallback(() => {
    liveModeRef.current = true;
    setLiveMode(true);
    setTtsEnabled(true);
    void startRecording(true);
  }, [startRecording]);

  const speakBrowserFallback = useCallback((cleaned: string): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = 'en-IN';
      utter.rate = 1.04;
      utter.onstart = () => {
        setSpeaking(true);
        setActiveTtsEngine('browser');
      };
      utter.onend = () => {
        setSpeaking(false);
        setActiveTtsEngine(null);
        resolve();
      };
      utter.onerror = () => {
        setSpeaking(false);
        setActiveTtsEngine(null);
        resolve();
      };
      window.speechSynthesis.speak(utter);
    });
  }, []);

  /** Speaks reply via Sarvam AI Bulbul v4 Flash (fallback: browser TTS). Auto-resumes listening in Live Voice Mode! */
  const speak = useCallback(
    async (text: string, force = false) => {
      if (!ttsEnabled && !force) return;
      stopSpeaking();

      const cleaned = text
        .replace(/[*_`#>]/g, '')
        .replace(/₹/g, 'rupees ')
        .replace(/\n+/g, '. ')
        .slice(0, 420)
        .trim();
      if (!cleaned) return;

      try {
        const res = await api.synthesizeSpeech(cleaned, 'en-IN', 'simran_en_customer');
        await new Promise<void>((resolve) => {
          const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
          audioRef.current = audio;
          setSpeaking(true);
          setActiveTtsEngine('sarvam');
          audio.onended = () => {
            setSpeaking(false);
            setActiveTtsEngine(null);
            audioRef.current = null;
            resolve();
          };
          audio.onerror = () => {
            audioRef.current = null;
            void speakBrowserFallback(cleaned).then(resolve);
          };
          audio.play().catch(() => {
            audioRef.current = null;
            void speakBrowserFallback(cleaned).then(resolve);
          });
        });
      } catch {
        await speakBrowserFallback(cleaned);
      }

      // Continuous ChatGPT-style conversation loop: listen again after speaking!
      if (liveModeRef.current) {
        window.setTimeout(() => {
          if (liveModeRef.current) {
            void startRecording(true);
          }
        }, 300);
      }
    },
    [ttsEnabled, stopSpeaking, speakBrowserFallback, startRecording]
  );

  return {
    supported: typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia),
    recording,
    transcribing,
    liveMode,
    seconds,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    ttsEnabled,
    setTtsEnabled,
    speaking,
    activeTtsEngine,
    startRecording,
    stopRecording,
    startLiveMode,
    stopLiveMode,
    speak,
    stopSpeaking,
  };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio recording.'));
    reader.readAsDataURL(blob);
  });
}
