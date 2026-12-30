import { useState, useRef, useEffect, useCallback } from 'react';
import { Language } from '../i18n/translations';

export interface RecordedAudioPayload {
  audioBase64: string;
  mimeType: string;
  durationSeconds: number;
}

interface UseAiVoiceRecorderOptions {
  lang: Language;
  maxDurationSeconds?: number;
  autoStopOnSilence?: boolean;
  silenceDurationMs?: number;
  onLiveTranscript?: (transcript: string) => void;
  onRecordedAudio: (payload: RecordedAudioPayload) => Promise<void> | void;
  onFallbackTranscript?: (transcript: string) => Promise<void> | void;
}

interface SpeechRecResultItem {
  transcript: string;
}

interface SpeechRecResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecResultItem;
}

interface SpeechRecEvent {
  resultIndex: number;
  results: ArrayLike<SpeechRecResult>;
}

interface SpeechRecErrorEvent {
  error?: string;
}

interface SpeechRecInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: SpeechRecEvent) => void) | null;
  onerror: ((ev: SpeechRecErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
];

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  for (const mime of PREFERRED_MIME_TYPES) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // ignore invalid type checks
    }
  }
  return '';
}

function downsampleTo16kPcmBase64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  let samples: Float32Array;

  if (inputSampleRate === targetRate) {
    samples = input;
  } else {
    const ratio = inputSampleRate / targetRate;
    const newLength = Math.max(1, Math.floor(input.length / ratio));
    samples = new Float32Array(newLength);
    for (let i = 0; i < newLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = input[idx] || 0;
      const s1 = input[Math.min(idx + 1, input.length - 1)] || s0;
      samples[i] = s0 + (s1 - s0) * frac;
    }
  }

  const buffer = new ArrayBuffer(samples.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Invalid audio encoding result'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read audio blob'));
    reader.readAsDataURL(blob);
  });
}

function mapMediaError(err: unknown, lang: Language): string {
  const name = (err as { name?: string })?.name || '';
  const message = (err as { message?: string })?.message || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || /denied|permission/i.test(message)) {
    return lang === 'ar'
      ? 'تم رفض إذن الميكروفون. يرجى السماح للموقع باستخدام الميكروفون من أيقونة القفل في المتصفح ثم المحاولة مجدداً.'
      : 'Permission micro refusée. Autorisez l’accès au microphone dans le navigateur puis réessayez.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return lang === 'ar'
      ? 'لم يتم العثور على أي ميكروفون متصل بهذا الجهاز.'
      : 'Aucun microphone détecté sur cet appareil.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return lang === 'ar'
      ? 'الميكروفون مستخدم حالياً من طرف تطبيق آخر. أغلقه وحاول مجدداً.'
      : 'Le microphone est déjà utilisé par une autre application.';
  }
  if (name === 'SecurityError') {
    return lang === 'ar'
      ? 'تتطلب ميزة الميكروفون اتصالاً آمناً (HTTPS) وسماح الإطار.'
      : 'Le microphone nécessite une connexion sécurisée (HTTPS).';
  }
  return lang === 'ar'
    ? 'تعذر تشغيل الميكروفون. تأكد من توصيله والسماح بالوصول إليه.'
    : 'Impossible de démarrer le microphone.';
}

function mapSpeechError(code: string | undefined, lang: Language): string {
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return lang === 'ar'
      ? 'تم حظر إذن الميكروفون أو خدمة الإملاء في المتصفح.'
      : 'Permission microphone ou service vocal bloqué.';
  }
  if (code === 'audio-capture') {
    return lang === 'ar'
      ? 'تعذر الوصول إلى الميكروفون. تأكد من توصيل الميكروفون.'
      : 'Aucun microphone accessible.';
  }
  if (code === 'no-speech') {
    return lang === 'ar'
      ? 'لم يتم سماع أي كلام. حاول التحدث بوضوح قرب الميكروفون.'
      : 'Aucune parole détectée. Parlez plus près du micro.';
  }
  if (code === 'network') {
    return lang === 'ar'
      ? 'خدمة الإملاء المباشر غير متاحة في المتصفح — يرجى استخدام متصفح يدعم تسجيل الصوت أو الكتابة.'
      : 'Service vocal réseau indisponible dans ce navigateur.';
  }
  return lang === 'ar'
    ? 'تعذر التقاط الصوت. حاول مجدداً.'
    : 'Erreur lors de la capture vocale.';
}

export function useAiVoiceRecorder({
  lang,
  maxDurationSeconds = 45,
  autoStopOnSilence = true,
  silenceDurationMs = 1350,
  onLiveTranscript,
  onRecordedAudio,
  onFallbackTranscript,
}: UseAiVoiceRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [isLiveStreaming, setIsLiveStreaming] = useState(false);
  const [voiceError, setVoiceError] = useState('');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const discardOnStopRef = useRef<boolean>(false);

  // AudioContext + VAD Silence Detection
  const timerIntervalRef = useRef<number | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const hasSpokenRef = useRef<boolean>(false);
  const lastVoiceAtRef = useRef<number>(0);

  // Live Gemini WebSocket Transcription State
  const wsRef = useRef<WebSocket | null>(null);
  const wsReadyRef = useRef<boolean>(false);
  const wsFinalTextRef = useRef<string>('');
  const wsInterimTextRef = useRef<string>('');

  // Browser SpeechRecognition Legacy Fallback
  const speechRecRef = useRef<SpeechRecInstance | null>(null);
  const speechFinalChunksRef = useRef<string[]>([]);

  const onLiveTranscriptRef = useRef(onLiveTranscript);
  const onRecordedAudioRef = useRef(onRecordedAudio);
  const onFallbackTranscriptRef = useRef(onFallbackTranscript);
  const langRef = useRef(lang);
  const autoStopRef = useRef(autoStopOnSilence);
  const silenceMsRef = useRef(silenceDurationMs);

  useEffect(() => {
    onLiveTranscriptRef.current = onLiveTranscript;
  }, [onLiveTranscript]);

  useEffect(() => {
    onRecordedAudioRef.current = onRecordedAudio;
  }, [onRecordedAudio]);

  useEffect(() => {
    onFallbackTranscriptRef.current = onFallbackTranscript;
  }, [onFallbackTranscript]);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  useEffect(() => {
    autoStopRef.current = autoStopOnSilence;
    silenceMsRef.current = silenceDurationMs;
  }, [autoStopOnSilence, silenceDurationMs]);

  const cleanupResources = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (levelRafRef.current !== null) {
      window.cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {
        // ignore
      }
      audioCtxRef.current = null;
      analyserRef.current = null;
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
    wsReadyRef.current = false;
    setIsLiveStreaming(false);

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopSpeechFallback = useCallback((discard = false) => {
    const rec = speechRecRef.current;
    if (!rec) return;
    if (discard) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort?.();
      } catch {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
    } else {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    speechRecRef.current = null;
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardOnStopRef.current = false;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        cleanupResources();
        setIsRecording(false);
      }
      return;
    }
    if (speechRecRef.current) {
      stopSpeechFallback(false);
      setIsRecording(false);
    }
  }, [cleanupResources, stopSpeechFallback]);

  const cancelRecording = useCallback(() => {
    discardOnStopRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
    wsFinalTextRef.current = '';
    wsInterimTextRef.current = '';
    setLiveTranscript('');
    stopSpeechFallback(true);
    cleanupResources();
    setIsRecording(false);
    setElapsedSeconds(0);
  }, [cleanupResources, stopSpeechFallback]);

  const startSpeechFallback = useCallback(() => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError(
        langRef.current === 'ar'
          ? 'المتصفح الحالي لا يدعم تسجيل الميكروفون. جرب متصفح Chrome أو Edge أو اكتب مباشرة.'
          : 'Enregistrement micro non supporté par ce navigateur.'
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = langRef.current === 'ar' ? 'ar-MA' : 'fr-FR';
      rec.interimResults = true;
      rec.continuous = true;
      speechFinalChunksRef.current = [];
      discardOnStopRef.current = false;

      rec.onresult = (ev) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          const txt = res[0]?.transcript?.trim();
          if (!txt) continue;
          if (res.isFinal) {
            speechFinalChunksRef.current.push(txt);
          } else {
            interim += (interim ? ' ' : '') + txt;
          }
        }
        const combined = [...speechFinalChunksRef.current, interim].filter(Boolean).join(' ').trim();
        if (combined) {
          setLiveTranscript(combined);
          onLiveTranscriptRef.current?.(combined);
        }
      };
      rec.onerror = (ev) => {
        setIsRecording(false);
        cleanupResources();
        setVoiceError(mapSpeechError(ev?.error, langRef.current));
      };
      rec.onend = async () => {
        setIsRecording(false);
        cleanupResources();
        const combined = speechFinalChunksRef.current.join(' ').trim();
        speechRecRef.current = null;
        if (discardOnStopRef.current || !combined) return;
        if (onFallbackTranscriptRef.current) {
          setIsProcessing(true);
          try {
            await onFallbackTranscriptRef.current(combined);
          } catch (err) {
            setVoiceError(
              err instanceof Error
                ? err.message
                : langRef.current === 'ar'
                ? 'تعذر تحليل النص الصوتي.'
                : 'Erreur lors de l’analyse vocale.'
            );
          } finally {
            setIsProcessing(false);
          }
        }
      };

      speechRecRef.current = rec;
      rec.start();
      startedAtRef.current = Date.now();
      setElapsedSeconds(0);
      setLiveTranscript('');
      setIsRecording(true);
      timerIntervalRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setElapsedSeconds(secs);
        if (secs >= maxDurationSeconds) {
          stopRecording();
        }
      }, 250);
    } catch (err) {
      cleanupResources();
      setIsRecording(false);
      setVoiceError(mapMediaError(err, langRef.current));
    }
  }, [cleanupResources, maxDurationSeconds, stopRecording]);

  const startRecording = useCallback(async () => {
    setVoiceError('');
    if (isRecording || isProcessing) return;

    const canRecordMedia =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';

    if (!canRecordMedia) {
      startSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      wsFinalTextRef.current = '';
      wsInterimTextRef.current = '';
      wsReadyRef.current = false;
      setLiveTranscript('');
      hasSpokenRef.current = false;
      startedAtRef.current = Date.now();
      lastVoiceAtRef.current = Date.now();

      // Open Real-Time Live Transcription WebSocket in parallel (non-blocking)
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(
          `${protocol}//${window.location.host}/ws/transcribe?lang=${encodeURIComponent(langRef.current)}`
        );
        wsRef.current = ws;

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'ready') {
              wsReadyRef.current = true;
              setIsLiveStreaming(true);
            } else if (msg.type === 'interim' && typeof msg.text === 'string') {
              wsInterimTextRef.current = msg.text;
              const combined = `${wsFinalTextRef.current} ${wsInterimTextRef.current}`.trim();
              setLiveTranscript(combined);
              if (combined) onLiveTranscriptRef.current?.(combined);
            } else if (msg.type === 'final' && typeof msg.text === 'string') {
              wsFinalTextRef.current = `${wsFinalTextRef.current} ${msg.text}`.trim();
              wsInterimTextRef.current = '';
              const combined = wsFinalTextRef.current.trim();
              setLiveTranscript(combined);
              if (combined) onLiveTranscriptRef.current?.(combined);
            } else if (msg.type === 'error') {
              // Quietly fall back to MediaRecorder audio upload if live WS isn't supported
              wsReadyRef.current = false;
              setIsLiveStreaming(false);
            }
          } catch {
            // ignore
          }
        };

        ws.onerror = () => {
          wsReadyRef.current = false;
          setIsLiveStreaming(false);
        };
        ws.onclose = () => {
          wsReadyRef.current = false;
          setIsLiveStreaming(false);
        };
      } catch {
        wsReadyRef.current = false;
      }

      // Setup live AudioContext for PCM streaming, level meter, and auto-silence VAD
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          let ctx: AudioContext;
          try {
            ctx = new AudioCtx({ sampleRate: 16000 });
          } catch {
            ctx = new AudioCtx();
          }
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);

          // Live PCM streamer to WebSocket
          if (typeof ctx.createScriptProcessor === 'function') {
            const processor = ctx.createScriptProcessor(2048, 1, 1);
            processor.onaudioprocess = (ev) => {
              if (!wsReadyRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
                return;
              }
              const input = ev.inputBuffer.getChannelData(0);
              const b64 = downsampleTo16kPcmBase64(input, ctx.sampleRate);
              wsRef.current.send(JSON.stringify({ type: 'audio', data: b64 }));
            };
            src.connect(processor);
            const silentGain = ctx.createGain();
            silentGain.gain.value = 0;
            processor.connect(silentGain);
            silentGain.connect(ctx.destination);
            processorRef.current = processor;
          }

          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const updateLevelAndVad = () => {
            if (!analyserRef.current) return;
            analyserRef.current.getByteTimeDomainData(dataArray);
            let sumSq = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const normalized = (dataArray[i] - 128) / 128;
              sumSq += normalized * normalized;
            }
            const rms = Math.sqrt(sumSq / dataArray.length);
            const scaled = Math.min(1, rms * 4.5);
            setAudioLevel(scaled);

            const now = Date.now();
            if (rms > 0.032) {
              hasSpokenRef.current = true;
              lastVoiceAtRef.current = now;
            } else if (
              autoStopRef.current &&
              hasSpokenRef.current &&
              now - startedAtRef.current > 850 &&
              now - lastVoiceAtRef.current >= silenceMsRef.current
            ) {
              // User finished speaking and paused briefly -> stop immediately!
              stopRecording();
              return;
            }

            levelRafRef.current = window.requestAnimationFrame(updateLevelAndVad);
          };
          levelRafRef.current = window.requestAnimationFrame(updateLevelAndVad);
        }
      } catch {
        // Ignore AudioContext restrictions; MediaRecorder still runs cleanly
      }

      const preferredMime = pickSupportedAudioMimeType();
      const recorderOptions: MediaRecorderOptions = {
        audioBitsPerSecond: 24000, // Compact, crisp speech audio for near-instant upload
      };
      if (preferredMime) {
        recorderOptions.mimeType = preferredMime;
      }

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, recorderOptions);
      } catch {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);
      }

      audioChunksRef.current = [];
      discardOnStopRef.current = false;
      setElapsedSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        cleanupResources();
        setIsRecording(false);
        setVoiceError(
          langRef.current === 'ar'
            ? 'حدث خطأ أثناء تسجيل الصوت. حاول مجدداً.'
            : 'Erreur durant l’enregistrement audio.'
        );
      };

      recorder.onstop = async () => {
        const durationSeconds = Math.max(
          1,
          Math.round((Date.now() - startedAtRef.current) / 1000)
        );
        const chunks = audioChunksRef.current;
        const rawMime = recorder.mimeType || preferredMime || 'audio/webm';
        const cleanMime = rawMime.split(';')[0].trim().toLowerCase() || 'audio/webm';
        const instantWsTranscript = `${wsFinalTextRef.current} ${wsInterimTextRef.current}`.trim();

        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        cleanupResources();
        setIsRecording(false);

        if (discardOnStopRef.current) {
          return;
        }

        // Fast path: if live WebSocket transcription already captured clean text, skip audio upload & STT!
        if (instantWsTranscript.length >= 2 && onFallbackTranscriptRef.current) {
          setIsProcessing(true);
          try {
            await onFallbackTranscriptRef.current(instantWsTranscript);
            return;
          } catch (err) {
            // If fast text path fails due to API error, surface it clearly
            setVoiceError(
              err instanceof Error
                ? err.message
                : langRef.current === 'ar'
                ? 'تعذر تحليل النص الصوتي.'
                : 'Erreur lors de l’analyse vocale.'
            );
            return;
          } finally {
            setIsProcessing(false);
          }
        }

        // Fallback/standard path: compressed 24kbps Blob -> streaming NDJSON endpoint
        const blob = new Blob(chunks, { type: cleanMime });
        if (blob.size < 350) {
          setVoiceError(
            langRef.current === 'ar'
              ? 'التسجيل قصير جداً أو فارغ. تحدث بوضوح ثم انتظر لحظة.'
              : 'Enregistrement trop court ou vide. Parlez puis arrêtez.'
          );
          return;
        }

        setIsProcessing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          await onRecordedAudioRef.current({
            audioBase64,
            mimeType: cleanMime,
            durationSeconds,
          });
        } catch (err) {
          setVoiceError(
            err instanceof Error
              ? err.message
              : langRef.current === 'ar'
              ? 'تعذر تحليل الصوت بالذكاء الاصطناعي.'
              : 'Impossible d’analyser l’audio avec l’IA.'
          );
        } finally {
          setIsProcessing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);
      setIsRecording(true);

      timerIntervalRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setElapsedSeconds(secs);
        if (secs >= maxDurationSeconds) {
          stopRecording();
        }
      }, 250);
    } catch (err) {
      cleanupResources();
      setIsRecording(false);
      setVoiceError(mapMediaError(err, langRef.current));
    }
  }, [
    cleanupResources,
    isProcessing,
    isRecording,
    maxDurationSeconds,
    startSpeechFallback,
    stopRecording,
  ]);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  useEffect(() => {
    return () => {
      cancelRecording();
    };
  }, [cancelRecording]);

  return {
    isRecording,
    isProcessing,
    elapsedSeconds,
    audioLevel,
    liveTranscript,
    isLiveStreaming,
    voiceError,
    setVoiceError,
    startRecording,
    stopRecording,
    cancelRecording,
    toggleRecording,
  };
}
