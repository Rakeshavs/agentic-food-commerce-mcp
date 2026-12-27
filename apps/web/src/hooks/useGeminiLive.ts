import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE } from '../api';
import type { CartView, OrderRecord, ToolTraceEntry } from '../types';

interface GeminiLiveCallbacks {
  onUserTranscript?: (text: string) => void;
  onAiTranscript?: (text: string) => void;
  onTool?: (entry: ToolTraceEntry) => void;
  onCart?: (cart: CartView) => void;
  onConfirmation?: (confirmationId: string) => void;
  onOrderPlaced?: (order: OrderRecord) => void;
  onTurnComplete?: () => void;
  onError?: (msg: string) => void;
}

/**
 * Bidirectional Gemini Live API voice hook (inspired by cuppibla/live-dj):
 * - Single WebSocket (`/ws/live?token=<JWT>`) for ~300–600ms real-time audio streaming.
 * - Native Gemini Live `Aoede` voice output (24kHz PCM16).
 * - Instant **client-side RMS barge-in gate**: cuts queued AI playback the instant
 *   sustained mic speech crosses the threshold so you can interrupt mid-sentence!
 */
export function useGeminiLive(callbacks: GeminiLiveCallbacks) {
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceName, setVoiceName] = useState('Aoede');
  const [bargeInCount, setBargeInCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextPlayTimeRef = useRef(0);
  const speechStreakRef = useRef(0);
  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  /** Immediately stop all queued Aoede audio buffers (instant barge-in!). */
  const flushPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current.clear();
    if (playCtxRef.current) {
      nextPlayTimeRef.current = playCtxRef.current.currentTime;
    }
    setSpeaking(false);
  }, []);

  const disconnect = useCallback(() => {
    flushPlayback();
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (captureCtxRef.current) {
      void captureCtxRef.current.close().catch(() => {});
      captureCtxRef.current = null;
    }
    if (playCtxRef.current) {
      void playCtxRef.current.close().catch(() => {});
      playCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setConnected(false);
    setConnecting(false);
    setSpeaking(false);
  }, [flushPlayback]);

  useEffect(() => {
    return () => disconnect();
  }, [disconnect]);

  const schedulePcm24k = useCallback((base64Pcm: string) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!playCtxRef.current) {
      playCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      nextPlayTimeRef.current = playCtxRef.current.currentTime;
    }
    const ctx = playCtxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const binary = atob(base64Pcm);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const int16 = new Int16Array(bytes.buffer);
    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.add(src);
    setSpeaking(true);

    src.onended = () => {
      activeSourcesRef.current.delete(src);
      if (activeSourcesRef.current.size === 0) {
        setSpeaking(false);
      }
    };
  }, []);

  const connect = useCallback(
    async (token: string) => {
      if (connected || connecting) return;
      setError(null);
      setConnecting(true);

      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Microphone API unavailable. Use http://localhost or HTTPS.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;

        const baseHttp = API_BASE || window.location.origin;
        const wsBase = baseHttp.replace(/^http/i, 'ws');
        const ws = new WebSocket(`${wsBase}/ws/live?token=${encodeURIComponent(token)}`);
        wsRef.current = ws;

        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as {
              type: string;
              voice?: string;
              data?: string;
              text?: string;
              message?: string;
              tool?: string;
              args?: Record<string, unknown>;
              result?: unknown;
              isError?: boolean;
              durationMs?: number;
              cart?: CartView;
              confirmationId?: string;
              order?: OrderRecord;
            };

            if (msg.type === 'ready' || msg.type === 'setupComplete') {
              if (msg.voice) setVoiceName(msg.voice);
              setConnected(true);
              setConnecting(false);
            } else if (msg.type === 'audio' && msg.data) {
              schedulePcm24k(msg.data);
            } else if (msg.type === 'interrupted') {
              flushPlayback();
            } else if (msg.type === 'userTranscript' && msg.text) {
              cbRef.current.onUserTranscript?.(msg.text);
            } else if (msg.type === 'aiTranscript' && msg.text) {
              cbRef.current.onAiTranscript?.(msg.text);
            } else if (msg.type === 'tool' && msg.tool) {
              cbRef.current.onTool?.({
                tool: msg.tool,
                args: msg.args ?? {},
                result: msg.result,
                isError: Boolean(msg.isError),
                durationMs: msg.durationMs ?? 0,
              });
            } else if (msg.type === 'cart' && msg.cart) {
              cbRef.current.onCart?.(msg.cart);
            } else if (msg.type === 'confirmation' && msg.confirmationId) {
              cbRef.current.onConfirmation?.(msg.confirmationId);
            } else if (msg.type === 'orderPlaced' && msg.order) {
              cbRef.current.onOrderPlaced?.(msg.order);
            } else if (msg.type === 'turnComplete') {
              cbRef.current.onTurnComplete?.();
            } else if (msg.type === 'error' && msg.message) {
              setError(msg.message);
              cbRef.current.onError?.(msg.message);
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onerror = () => {
          const msg = 'Could not connect to Gemini Live WebSocket (/ws/live).';
          setError(msg);
          cbRef.current.onError?.(msg);
          disconnect();
        };

        ws.onclose = () => {
          setConnected(false);
          setConnecting(false);
          setSpeaking(false);
        };

        // Start 16kHz PCM16 capture + instant client-side RMS barge-in gate
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const captureCtx = new AudioCtx({ sampleRate: 16000 });
        captureCtxRef.current = captureCtx;
        const source = captureCtx.createMediaStreamSource(stream);
        const processor = captureCtx.createScriptProcessor(1024, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (event) => {
          const input = event.inputBuffer.getChannelData(0);

          // Client-side RMS gate (inspired by cuppibla/live-dj)
          let sum = 0;
          for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
          const rms = Math.sqrt(sum / input.length);

          if (activeSourcesRef.current.size > 0) {
            if (rms > 0.045) {
              speechStreakRef.current += 1;
              if (speechStreakRef.current >= 2) {
                flushPlayback();
                setBargeInCount((c) => c + 1);
                speechStreakRef.current = 0;
              }
            } else {
              speechStreakRef.current = 0;
            }
          }

          if (ws.readyState !== WebSocket.OPEN) return;

          // Float32 [-1, 1] -> Int16 PCM16 Little-Endian -> base64
          const pcm16 = new Int16Array(input.length);
          for (let i = 0; i < input.length; i++) {
            const s = Math.max(-1, Math.min(1, input[i]));
            pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
          }
          const bytes = new Uint8Array(pcm16.buffer);
          let binary = '';
          for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
          ws.send(JSON.stringify({ type: 'audio', data: btoa(binary) }));
        };

        source.connect(processor);
        processor.connect(captureCtx.destination);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to start Gemini Live voice.';
        setError(msg);
        cbRef.current.onError?.(msg);
        disconnect();
      }
    },
    [connected, connecting, disconnect, flushPlayback, schedulePcm24k]
  );

  return {
    connected,
    connecting,
    speaking,
    voiceName,
    bargeInCount,
    error,
    connect,
    disconnect,
    flushPlayback,
  };
}
