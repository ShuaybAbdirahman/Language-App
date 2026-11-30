import type { TargetLanguage } from '../types/lingua';

const ttsCache = new Map<string, string>();
let activeAudio: HTMLAudioElement | null = null;

export function stopSpeaking(): void {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speakWithBrowserSynthesis(
  text: string,
  language: TargetLanguage,
  playbackRate?: number
): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === 'arabic' ? 'ar-SA' : 'en-US';
    utterance.rate = playbackRate ?? (language === 'arabic' ? 0.88 : 0.95);

    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find((v) =>
      language === 'arabic' ? v.lang.startsWith('ar') : v.lang === 'en-US' || v.lang.startsWith('en')
    );
    if (preferred) {
      utterance.voice = preferred;
    }

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const fallbackTimer = setTimeout(finish, 12000);
    utterance.onend = () => {
      clearTimeout(fallbackTimer);
      finish();
    };
    utterance.onerror = () => {
      clearTimeout(fallbackTimer);
      finish();
    };
    window.speechSynthesis.speak(utterance);
  });
}

/**
 * Plays natural American English or Modern Standard Arabic pronunciation.
 * Supports adjustable playback speed (0.75x to 1.25x) for Listening Academy.
 */
export async function speakText(
  text: string,
  language: TargetLanguage,
  playbackRate = 1.0
): Promise<{ provider: 'gemini-tts' | 'browser-tts' }> {
  stopSpeaking();
  const cleanText = text.trim().slice(0, 900);
  if (!cleanText) return { provider: 'browser-tts' };
  const clampedRate = Math.max(0.65, Math.min(1.5, playbackRate));

  const cacheKey = `${language}:${cleanText}`;
  const cachedBase64 = ttsCache.get(cacheKey);
  if (cachedBase64) {
    const audio = new Audio(`data:audio/wav;base64,${cachedBase64}`);
    audio.playbackRate = clampedRate;
    activeAudio = audio;
    await audio.play().catch(() => speakWithBrowserSynthesis(cleanText, language, clampedRate));
    return { provider: 'gemini-tts' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText, language }),
      });
      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string };
        if (data.audioBase64) {
          ttsCache.set(cacheKey, data.audioBase64);
          const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
          audio.playbackRate = clampedRate;
          activeAudio = audio;
          await audio.play();
          return { provider: 'gemini-tts' };
        }
      }
    } catch {
      // Fall back to browser SpeechSynthesis
    }
  }

  await speakWithBrowserSynthesis(cleanText, language, clampedRate);
  return { provider: 'browser-tts' };
}

export interface SpeechCaptureController {
  stop: () => void;
}

/**
 * Captures student voice using Web Speech API (instant on Android Chrome/Edge)
 * or MediaRecorder -> Gemini 3.5 Transcribe when SpeechRecognition isn't available.
 */
export function startVoiceCapture(
  language: TargetLanguage,
  onTranscript: (text: string) => void,
  onError: (message: string) => void,
  onEnded: () => void
): SpeechCaptureController {
  const win = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((e: { error: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((e: { error: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
  };

  const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (SpeechRec) {
    const recognition = new SpeechRec();
    recognition.lang = language === 'arabic' ? 'ar-SA' : 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    let settled = false;

    recognition.onresult = (event) => {
      settled = true;
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript.trim()) {
        onTranscript(transcript.trim());
      }
    };
    recognition.onerror = (event) => {
      settled = true;
      onError(
        event.error === 'not-allowed'
          ? 'Microphone permission was denied. Please allow microphone access in your browser.'
          : `Voice capture error: ${event.error}`
      );
      onEnded();
    };
    recognition.onend = () => {
      if (!settled) settled = true;
      onEnded();
    };

    try {
      recognition.start();
    } catch {
      onError('Unable to start microphone speech recognition.');
      onEnded();
    }
    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
      },
    };
  }

  // Fallback: MediaRecorder + Gemini Transcribe endpoint
  if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
    let recorder: MediaRecorder | null = null;
    let streamRef: MediaStream | null = null;
    const chunks: BlobPart[] = [];

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        streamRef = stream;
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = async () => {
            try {
              const dataUrl = String(reader.result || '');
              const base64 = dataUrl.split(',')[1] || '';
              const res = await fetch('/api/ai/transcribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  audioBase64: base64,
                  mimeType: blob.type || 'audio/webm',
                  language,
                }),
              });
              const json = (await res.json()) as { transcript?: string; error?: string };
              if (!res.ok) {
                onError(json.error || 'Could not transcribe audio.');
              } else if (json.transcript) {
                onTranscript(json.transcript);
              }
            } catch {
              onError('Network error while transcribing audio.');
            } finally {
              onEnded();
            }
          };
          reader.readAsDataURL(blob);
        };
        recorder.start();
      })
      .catch(() => {
        onError('Microphone access is unavailable in this browser.');
        onEnded();
      });

    return {
      stop: () => {
        if (recorder && recorder.state !== 'inactive') {
          recorder.stop();
        } else if (streamRef) {
          streamRef.getTracks().forEach((t) => t.stop());
          onEnded();
        }
      },
    };
  }

  onError('Voice input is not supported in this browser.');
  onEnded();
  return { stop: () => {} };
}
