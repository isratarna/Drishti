import * as Speech from 'expo-speech';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';

import { setStatus } from './status';

// Android's speech services sometimes never answer. Without limits, one lost answer would block every later command.
const START_LIMIT_MS = 5_000;
const LISTEN_LIMIT_MS = 30_000;
const speakLimitMs = (text: string) => 10_000 + text.length * 150;

const languageOf = (text: string) => (/[\u0980-\u09FF]/.test(text) ? 'bn-BD' : 'en-US');

let cancelListening: (() => void) | undefined;

/** Resolves when the speech ends, or at once if it is stopped. */
export async function speak(text: string): Promise<void> {
  setStatus(text);
  await Speech.stop();
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, speakLimitMs(text));
    Speech.speak(text.slice(0, Speech.maxSpeechInputLength), {
      language: languageOf(text),
      onDone: done,
      onStopped: done,
      onError: done,
    });
  });
}

/** One spoken sentence as text; empty if nothing was heard. */
export async function listen(): Promise<string> {
  await Speech.stop();
  setStatus('শুনছি…');
  const heard = (await listenOnce()) ?? (await listenOnce());
  if (heard === undefined) throw new Error('Speech recognition did not start');
  return heard;
}

/** Undefined if the recogniser never started. */
function listenOnce(): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    let started = false;
    let heard = '';
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      subscriptions.forEach((subscription) => subscription.remove());
      cancelListening = undefined;
      settle();
    };
    const giveUp = () => {
      ExpoSpeechRecognitionModule.abort();
      finish(() => resolve(started ? heard.trim() : undefined));
    };
    let timer = setTimeout(giveUp, START_LIMIT_MS);
    const subscriptions = [
      ExpoSpeechRecognitionModule.addListener('start', () => {
        started = true;
        clearTimeout(timer);
        timer = setTimeout(giveUp, LISTEN_LIMIT_MS);
      }),
      ExpoSpeechRecognitionModule.addListener('result', (event) => {
        heard = event.results[0]?.transcript ?? heard;
      }),
      // Before "start", these two belong to the session that was cancelled just before this one.
      ExpoSpeechRecognitionModule.addListener('end', () => {
        if (started) finish(() => resolve(heard.trim()));
      }),
      ExpoSpeechRecognitionModule.addListener('error', (event) => {
        if (event.error === 'aborted') return;
        finish(() =>
          ['no-speech', 'speech-timeout'].includes(event.error)
            ? resolve('')
            : reject(new Error(`Speech recognition: ${event.error} ${event.message}`)),
        );
      }),
    ];
    cancelListening = () => {
      ExpoSpeechRecognitionModule.abort();
      finish(() => resolve(''));
    };
    ExpoSpeechRecognitionModule.start({ lang: 'bn-BD', interimResults: false, continuous: false });
  });
}

export function stopVoice() {
  void Speech.stop();
  cancelListening?.();
}
