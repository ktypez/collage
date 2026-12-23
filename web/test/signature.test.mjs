/* Parity tests for the local LINE webhook signature check.
   The reference HMAC is computed independently with node:crypto and compares
   byte-for-byte with @line/bot-sdk's validateSignature semantics. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { validateSignature } from '../src/lib/server/lineSignature.ts';

const SECRET = 'test-channel-secret';
const BODY = '{"events":[{"type":"message"}]}';
const sign = (body, secret = SECRET) =>
	createHmac('sha256', secret).update(body).digest('base64');

test('accepts a valid LINE signature', async () => {
	assert.equal(await validateSignature(BODY, SECRET, sign(BODY)), true);
	assert.equal(await validateSignature('', SECRET, sign('')), true);
	assert.equal(await validateSignature('{"events":[]}', SECRET, sign('{"events":[]}')), true);
});

test('rejects tampered body, wrong secret, empty or malformed signature', async () => {
	const valid = sign(BODY);
	assert.equal(await validateSignature(BODY + ' ', SECRET, valid), false);
	assert.equal(await validateSignature(BODY, 'other-secret', valid), false);
	assert.equal(await validateSignature(BODY, SECRET, ''), false);
	assert.equal(await validateSignature(BODY, '', valid), false);
	assert.equal(await validateSignature(BODY, SECRET, valid.slice(0, -2)), false);
	assert.equal(await validateSignature(BODY, SECRET, 'not-base64!!!'), false);
});
