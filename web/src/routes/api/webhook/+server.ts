/* =============================================================================
   LINE Messaging API webhook
   -----------------------------------------------------------------------------
   The bot no longer answers messages: the `!` / `*` text commands, the flex
   cards and the customer search were removed. The route stays so LINE's
   webhook verification and the signature check keep working; valid events are
   acknowledged and dropped.

   Raw body is required: validateSignature hashes the exact bytes LINE sent,
   so this route must never go through body parsing.
   ============================================================================= */

import { validateSignature } from '#lib/server/lineSignature';
import { LINE_CHANNEL_SECRET } from '$app/env/private';
import { json, text } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	if (!LINE_CHANNEL_SECRET) return text('webhook not configured', { status: 503 });

	const rawBody = await request.text();
	const signature = request.headers.get('x-line-signature');

	if (!(await validateSignature(rawBody, LINE_CHANNEL_SECRET, signature ?? ''))) {
		return text('Invalid signature', { status: 401 });
	}

	// Always 200 — a non-2xx makes LINE retry the entire batch.
	return json({ ok: true });
};
