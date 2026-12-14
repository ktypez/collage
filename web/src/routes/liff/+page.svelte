<script lang="ts">
	import { CONFIG } from '#lib/config';
	import Studio from '#lib/components/Studio.svelte';
	import { loadLiff, REQUIRED_SCOPES, isPermissionError, classifySendError, type Liff } from '#lib/liff';

	let liff = $state<Liff | null>(null);
	let bootError = $state('');
	let notice = $state<{ text: string; kind: 'loading' | 'success' | 'error' } | null>(null);

	function forceReAuth(message?: string) {
		if (message) notice = { text: message, kind: 'loading' };
		try {
			liff?.logout();
		} catch {
			/* already logged out */
		}
		liff?.login({ redirectUri: window.location.href, scope: REQUIRED_SCOPES });
	}

	function hasGrantedSendScope(): Promise<boolean> {
		const p = liff?.permission;
		if (!p || typeof p.getGrantedAll !== 'function') return Promise.resolve(true);
		return p
			.getGrantedAll()
			.then((scopes) => Array.isArray(scopes) && scopes.includes('chat_message.write'))
			.catch(() => true);
	}

	async function send(imageUrl: string, previewImageUrl: string) {
		if (!liff) throw new Error('LINE ยังไม่พร้อมใช้งาน');
		const messages = [
			{ type: 'image', originalContentUrl: imageUrl, previewImageUrl },
		];
		try {
			await liff.sendMessages(messages);
		} catch (err) {
			throw Object.assign(err as Error, classifySendError(err));
		}
	}

	async function boot() {
		try {
			const sdk = await loadLiff();
			await sdk.init({ liffId: CONFIG.LIFF_ID });
			if (!sdk.isLoggedIn()) {
				await sdk.login({ redirectUri: window.location.href, scope: REQUIRED_SCOPES });
			}
			liff = sdk;

			if (!(await hasGrantedSendScope())) {
				let tried = false;
				try {
					tried = sessionStorage.getItem('collageReauth') === '1';
				} catch {
					tried = false;
				}
				if (!tried) {
					try {
						sessionStorage.setItem('collageReauth', '1');
					} catch {
						/* private mode */
					}
					forceReAuth('ยังไม่ได้ให้สิทธิ์ส่งข้อความ กำลังขอสิทธิ์ใหม่...');
				} else {
					notice = { text: 'ยังไม่ได้ให้สิทธิ์ส่งข้อความ กรุณากด "สร้างและส่งเข้ากลุ่ม" อีกครั้ง', kind: 'error' };
				}
			}
		} catch (err) {
			console.error('LIFF init error:', err);
			bootError = isPermissionError(err)
				? 'ยังไม่ได้ให้สิทธิ์บอท กรุณาอนุญาตสิทธิ์ส่งข้อความให้ครบก่อนใช้งาน'
				: `ไม่สามารถเชื่อมต่อ LINE: ${(err as Error).message ?? ''}`;
		}
	}

	async function onresult(results: Array<{ imageUrl: string; previewUrl: string }>) {
		notice = {
			text: results.length > 1 ? `กำลังส่ง ${results.length} ใบเข้ากลุ่ม LINE...` : 'กำลังส่งเข้ากลุ่ม LINE...',
			kind: 'loading',
		};
		try {
			for (const r of results) await send(r.imageUrl, r.previewUrl);
		} catch (err) {
			const e = err as Error & { needsScope?: boolean; needsReAuth?: boolean };
			if (e.needsScope || e.needsReAuth) {
				forceReAuth(
					e.needsReAuth ? 'เซสชันหมดอายุ กำลังเข้าสู่ระบบใหม่...' : 'ยังไม่ได้ให้สิทธิ์ส่งข้อความ กำลังขอสิทธิ์ใหม่...',
				);
				return;
			}
			throw err;
		}
		notice = { text: results.length > 1 ? `ส่งสำเร็จแล้ว ${results.length} ใบ!` : 'ส่งสำเร็จแล้ว!', kind: 'success' };
		setTimeout(() => {
			try {
				liff?.closeWindow();
			} catch {
				/* already closed */
			}
		}, 1500);
	}

	$effect(() => {
		boot();
	});
</script>

<svelte:head>
	<title>Collage Studio — ส่งเข้ากลุ่ม LINE</title>
	<meta property="og:title" content="Collage Studio — ส่งเข้ากลุ่ม LINE" />
	<meta property="og:description" content="สร้างคอลลาจและส่งเข้ากลุ่ม LINE" />
	<meta property="og:image" content={`${CONFIG.SITE_URL}/previews/og.jpg`} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:url" content={`${CONFIG.SITE_URL}/liff`} />
	<meta property="og:type" content="website" />
	<meta property="og:locale" content="th_TH" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Collage Studio — ส่งเข้ากลุ่ม LINE" />
	<meta name="twitter:description" content="สร้างคอลลาจและส่งเข้ากลุ่ม LINE" />
	<meta name="twitter:image" content={`${CONFIG.SITE_URL}/previews/og.jpg`} />
</svelte:head>

<div class="wrap">
	<header class="topbar">
		<div class="brand">
			<div class="brand-mark" aria-hidden="true">
				<svg viewBox="0 0 24 24" fill="none"><path d="M12 3v18M4.3 7.5l15.4 9M19.7 7.5l-15.4 9" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>
			</div>
			<div class="brand-text">
				<div class="brand-name">Collage <span>Studio</span></div>
				<div class="brand-sub">LINE · LIFF</div>
			</div>
		</div>
		<div class="top-actions">
			<div class="liff-banner"><span class="dot"></span> ส่งเข้ากลุ่ม LINE</div>
		</div>
	</header>

	{#if bootError}
		<div class="boot-error" role="alert">{bootError}</div>
	{/if}

	<!-- upload=true: LINE needs a public HTTPS URL, so the finished JPEG goes to R2.
	     getIdToken feeds the Authorization header /api/collage now requires. -->
	<Studio cta="สร้างและส่งเข้ากลุ่ม" {onresult} upload getIdToken={() => liff?.getIDToken() ?? null} />

	{#if notice}
		<div class="status {notice.kind}" role="status" aria-live="polite">{notice.text}</div>
	{/if}

	<footer class="footer">
		<span>Collage Studio <span class="dot"></span> Field Guide</span>
		<span>LIFF · LINE Messaging API</span>
	</footer>
</div>
