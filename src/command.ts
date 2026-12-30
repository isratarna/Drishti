import Anthropic from '@anthropic-ai/sdk';

import Drishti from '../modules/drishti-accessibility';
import { Interrupted, runAgent } from './agent.ts';
import { getApiKey } from './apiKey';
import { setStatus } from './status';
import { listen, speak, stopVoice } from './voice';

const FORGET_AFTER_MS = 10 * 60_000;
const MAX_CONTEXT_TOKENS = 100_000;

let messages: Anthropic.Beta.Messages.BetaMessageParam[] = [];
let lastUsed = 0;
let controller: AbortController | undefined;
let running: Promise<void> = Promise.resolve();

/** The headless task behind Volume Up and the talk button. A new command interrupts the one in progress. */
export function handleCommand(): Promise<void> {
  controller?.abort();
  stopVoice();
  const { signal } = (controller = new AbortController());
  running = running.then(() => (signal.aborted ? undefined : command(signal)));
  return running;
}

async function command(signal: AbortSignal) {
  try {
    const apiKey = await getApiKey();
    if (!apiKey) return await speak('আগে দৃষ্টি অ্যাপ খুলে সেটআপ শেষ করুন।');

    Drishti.vibrate(80);
    const request = await listen();
    if (signal.aborted) return;
    if (!request) return await speak('কিছু শুনতে পাইনি। আবার চেষ্টা করুন।');
    Drishti.vibrate(40);
    setStatus(`কাজ করছি: ${request}`);

    if (Date.now() - lastUsed > FORGET_AFTER_MS) messages = [];
    // The key belongs to the user and stays on their phone, so there is no secret to leak from the app itself.
    const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
    const { reply, contextTokens } = await runAgent({
      client,
      device: Drishti,
      voice: { speak, listen },
      messages,
      request,
      signal,
    });
    lastUsed = Date.now();
    if (contextTokens > MAX_CONTEXT_TOKENS) messages = [];
    await speak(reply);
  } catch (error) {
    if (error instanceof Interrupted || signal.aborted) return;
    console.error(error);
    await speak(explain(error));
  } finally {
    if (!signal.aborted) setStatus('প্রস্তুত');
  }
}

function explain(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return 'API কী ঠিক নেই। দৃষ্টি অ্যাপে গিয়ে কী বদলান।';
  if (error instanceof Anthropic.RateLimitError) return 'এখন অনেক চাপ। একটু পরে আবার বলুন।';
  if (error instanceof Anthropic.APIConnectionError) return 'ইন্টারনেটে সংযোগ পাচ্ছি না।';
  if (error instanceof Anthropic.APIError) return 'Claude এখন কাজটা নিতে পারেনি। API ব্যালান্স দেখে আবার চেষ্টা করুন।';
  return 'কাজটা শেষ করতে পারিনি। আবার বলুন।';
}
