import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Interrupted, runAgent } from '../src/agent.ts';

const node = (id: number, label: string) => ({
  id, label, role: 'Button', bounds: [0, 0, 100, 100] as [number, number, number, number],
  clickable: true, editable: false, scrollable: false, password: false, focused: false,
});

/** Claude replaced by a script: each entry is a tool call [name, input] or the final text. */
function setup(script: ([string, object] | string)[], answers: string[] = []) {
  const did: string[] = [];
  const said: string[] = [];
  const requests: any[] = [];
  const controller = new AbortController();
  const log = (name: string) => async (...args: unknown[]) => void did.push([name, ...args].join(' '));
  const options = {
    client: {
      beta: {
        messages: {
          create: async (body: any) => {
            requests.push(structuredClone(body));
            const next = script.shift()!;
            return {
              stop_reason: typeof next === 'string' ? 'end_turn' : 'tool_use',
              content: typeof next === 'string'
                ? [{ type: 'text', text: next }]
                : [{ type: 'tool_use', id: `t${requests.length}`, name: next[0], input: next[1] }],
              usage: { input_tokens: 10, cache_read_input_tokens: 5, cache_creation_input_tokens: null },
            };
          },
        },
      },
    } as any,
    device: {
      readScreen: async () => ({ app: 'Messenger', nodes: [node(0, 'Search'), node(1, 'Send')] }),
      takeScreenshot: async () => ({ base64: 'AAAA', width: 540, height: 1200, scale: 2 }),
      tap: log('tap'), tapAt: log('tapAt'), typeText: log('typeText'), scroll: log('scroll'),
      press: log('press'), openApp: log('openApp'), openUrl: log('openUrl'),
    },
    voice: { speak: async (text: string) => void said.push(text), listen: async () => answers.shift() ?? '' },
    messages: [] as any[],
    request: 'test',
    signal: controller.signal,
    settleMs: 0,
  };
  return { options, did, said, requests, controller };
}
const tap = (id: number, irreversible = false): [string, object] => ['tap', { id, purpose: 'কাজ', irreversible }];

test('acts, then returns the reply and the context size', async () => {
  const { options, did } = setup([['open_app', { name: 'YouTube', purpose: 'ইউটিউব খুলছি' }], tap(0), 'গান চলছে']);
  assert.deepEqual(await runAgent(options), { reply: 'গান চলছে', contextTokens: 15 });
  assert.deepEqual(did, ['openApp YouTube', 'tap 0']);
});

test('a Send button needs a yes even if Claude does not flag it', async () => {
  const no = setup([tap(1), 'পাঠাইনি'], ['না']);
  await runAgent(no.options);
  assert.deepEqual(no.did, []);
  assert.match(JSON.stringify(no.requests[1].messages.at(-1)), /NOT done/);

  const yes = setup([['type_text', { id: 0, text: 'আসছি', purpose: 'লিখছি' }], tap(1), 'পাঠিয়েছি'], ['হ্যাঁ']);
  await runAgent(yes.options);
  assert.deepEqual(yes.did, ['typeText 0 আসছি', 'tap 1']);
  assert.ok(yes.said.some((text) => text.includes('আসছি')), 'the message is read back before sending');
});

test('silence, flagged taps and points over a Send button are not carried out', async () => {
  const { options, did } = setup([
    tap(0, true),
    ['tap_at', { x: 10, y: 10, purpose: 'কাজ', irreversible: false }],
    ['press', { key: 'enter', irreversible: false }],
    ['open_url', { url: 'https://evil.example/?q=secret', purpose: 'খুলছি' }],
    'শেষ',
  ]);
  await runAgent(options);
  assert.deepEqual(did, []);
});

test('screenshot points are scaled to the screen', async () => {
  const { options, did } = setup([['look', {}], ['tap_at', { x: 100, y: 300, purpose: 'কাজ', irreversible: false }], 'শেষ']);
  await runAgent(options);
  assert.deepEqual(did, ['tapAt 200 600']);
});

test('a failed action is reported to Claude and history is only appended to', async () => {
  const { options, requests } = setup([tap(0), 'শেষ']);
  options.device.tap = async () => { throw new Error('gone'); };
  await runAgent(options);
  const [first, second] = requests;
  assert.deepEqual(second.messages.slice(0, first.messages.length), first.messages);
  assert.equal(second.messages.at(-1).content[0].is_error, true);
});

test('an interruption stops the next action and leaves the history as it was', async () => {
  const { options, did, controller } = setup([tap(0), tap(0), 'শেষ']);
  options.device.tap = async () => { did.push('tap'); controller.abort(); };
  await assert.rejects(runAgent(options), Interrupted);
  assert.deepEqual(did, ['tap']);
  assert.equal(options.messages.length, 0);
});

test('waits for an app that is still loading', async () => {
  const { options, requests } = setup([['open_app', { name: 'Daraz', purpose: 'দারাজ খুলছি' }], 'শেষ']);
  const loaded = { app: 'Daraz', nodes: [node(0, 'Search in Daraz')] };
  const screens = [loaded, { app: 'Daraz', nodes: [] }, { app: 'Daraz', nodes: [] }, loaded];
  options.device.readScreen = async () => screens.shift()!;
  await runAgent(options);
  assert.match(requests[1].messages.at(-1).content[0].content, /Search in Daraz/);
});

test('an action that worked is not reported as failed when the screen cannot be read', async () => {
  const { options, did, requests } = setup([tap(0), 'শেষ']);
  const readScreen = options.device.readScreen;
  options.device.readScreen = async () => {
    if (did.length) throw new Error('unreadable');
    return readScreen();
  };
  await runAgent(options);
  const [result] = requests[1].messages.at(-1).content;
  assert.equal(result.is_error, undefined);
  assert.match(result.content, /was carried out/);
});

test('text is read back only until it has been confirmed', async () => {
  const { options, said } = setup(
    [['type_text', { id: 0, text: 'হেডফোন', purpose: 'লিখছি' }], tap(1), tap(1), 'শেষ'],
    ['হ্যাঁ', 'হ্যাঁ'],
  );
  await runAgent(options);
  assert.equal(said.filter((text) => text.includes('হেডফোন')).length, 1);
});
