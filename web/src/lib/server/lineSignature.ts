/* =============================================================================
   server/lineSignature.ts — LINE webhook signature check
   -----------------------------------------------------------------------------
   Same HMAC-SHA256 + constant-time comparison as @line/bot-sdk's
   `validateSignature`, without pulling the whole SDK into the Vercel function.
   LINE signs the exact raw request body with the channel secret and sends the
   digest base64-encoded in `x-line-signature`.
   ============================================================================= */

const encoder = new TextEncoder();

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> | null {
	// Reject characters outside base64 so atob's forgiving parser cannot
	// silently turn malformed signatures into a valid digest.
	if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) return null;
	try {
		const binary = atob(value);
		const out = new Uint8Array(new ArrayBuffer(binary.length));
		for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
		return out;
	} catch {
		return null;
	}
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
	return diff === 0;
}

export async function validateSignature(
	body: string,
	channelSecret: string,
	signature: string,
): Promise<boolean> {
	if (!channelSecret || !signature) return false;
	const actual = base64ToBytes(signature);
	if (!actual) return false;

	const key = await crypto.subtle.importKey(
		'raw',
		encoder.encode(channelSecret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign'],
	);
	const expected = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body)));
	return constantTimeEqual(actual, expected);
}
