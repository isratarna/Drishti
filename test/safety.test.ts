import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isRiskyEnter, isRiskyLabel, isRiskyUrl, isYes } from '../src/safety.ts';

test('buttons that commit to something are risky', () => {
  for (const label of ['Send', 'SEND', 'Audio call', 'Place Order', 'Buy Now', 'Post', 'Delete chat', 'পাঠান', 'অর্ডার করুন', 'কল করুন'])
    assert.equal(isRiskyLabel(label), true, label);
});

test('ordinary buttons and long rows are not', () => {
  for (const label of ['Search', 'Home', 'Add to cart', 'Sender info', 'খুঁজুন', '', 'Rafi shared a post: call me when you see this message'])
    assert.equal(isRiskyLabel(label), false, label);
});

test('only a clear yes counts', () => {
  for (const answer of ['হ্যাঁ', 'হ্যাঁ করো', 'জি', 'ঠিক আছে', 'Yes', 'ok']) assert.equal(isYes(answer), true, answer);
  for (const answer of ['', 'না', 'না করো না', 'হ্যাঁ না থাক', "don't do it", 'no', 'জিনিস', 'কী?']) assert.equal(isYes(answer), false, answer);
});

test('unknown sites and Enter in chat apps are risky', () => {
  assert.equal(isRiskyUrl('https://www.youtube.com/results?search_query=a'), false);
  assert.equal(isRiskyUrl('https://youtube.com.evil.example/'), true);
  assert.equal(isRiskyUrl('https://evil.example/?u=youtube.com'), true);
  assert.equal(isRiskyUrl('https://youtube.com@evil.example/'), true);
  assert.equal(isRiskyEnter('Messenger'), true);
  assert.equal(isRiskyEnter('YouTube'), false);
});
