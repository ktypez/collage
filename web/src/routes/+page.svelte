<script lang="ts">
	import { fly, fade } from 'svelte/transition';
	import { CONFIG } from '#lib/config';
	import Studio from '#lib/components/Studio.svelte';
	import SharedButton from '@mcky/ui/button';

	let result = $state<Array<{ imageUrl: string; blob: Blob }> | null>(null);

	function download(r: { imageUrl: string }, i: number) {
		const a = document.createElement('a');
		a.href = r.imageUrl;
		a.download = `collage-${Date.now()}-${i + 1}.jpg`;
		document.body.appendChild(a);
		a.click();
		a.remove();
	}
</script>

<svelte:head>
	<title>Collage Studio</title>
	<meta property="og:title" content="Collage Studio" />
	<meta property="og:description" content="สร้างคอลลาจจากรูปกลุ่ม ทั้งดาวน์โหลดหรือส่งเข้า LINE" />
	<meta property="og:image" content={`${CONFIG.SITE_URL}/previews/og.jpg`} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:url" content={CONFIG.SITE_URL} />
	<meta property="og:type" content="website" />
	<meta property="og:locale" content="th_TH" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content="Collage Studio" />
	<meta name="twitter:description" content="สร้างคอลลาจจากรูปกลุ่ม ทั้งดาวน์โหลดหรือส่งเข้า LINE" />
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
				<div class="brand-sub">Field Guide</div>
			</div>
		</div>
		<div class="top-actions">
			<a class="btn btn-line btn-icon" href={CONFIG.LINE_FRIEND_URL} target="_blank" rel="noopener" aria-label="เพิ่มเพื่อนบอท LINE" title="เพิ่มเพื่อนบอท LINE">
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>
			</a>
			<a class="btn btn-acc btn-sm" href={`https://liff.line.me/${CONFIG.LIFF_ID}`} target="_blank" rel="noopener">
				<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3C6.5 3 2 6.9 2 11.7c0 3 1.6 5.6 4.1 7.2V22l2.8-1.5c1 .3 2 .4 3.1.4 5.5 0 10-3.9 10-8.7S17.5 3 12 3z"/></svg>
				เปิดใน LINE
			</a>
		</div>
	</header>

	<!-- upload=false: the web flow renders and downloads locally, no server needed -->
	<Studio onresult={(results) => (result = results.map((r) => ({ imageUrl: r.imageUrl, blob: r.blob })))} upload={false} />

	{#if result?.length}
		<section class="result-area card" in:fly={{ y: 16, duration: 320, opacity: 0.01 }} out:fade={{ duration: 140 }}>
			<div class="result-title">
				<span class="count-sticker"><span class="count-sticker-n">✓</span><span class="count-sticker-l">พร้อมแล้ว</span></span>
				<span>{result.length > 1 ? `ภาพคอลลาจพร้อมใช้งาน (${result.length} ใบ)` : 'ภาพคอลลาจพร้อมใช้งาน'}</span>
			</div>
			<div class="result-grid">
				{#each result as r, i (r.imageUrl)}
					<figure class="result-item">
						<img class="result-img" src={r.imageUrl} alt={result.length > 1 ? `ภาพคอลลาจใบที่ ${i + 1}` : 'ภาพคอลลาจที่สร้างเสร็จ'} />
						<SharedButton type="button" variant="primary" class="btn btn-acc result-download" onclick={() => download(r, i)}>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
							{result.length > 1 ? `ดาวน์โหลดใบที่ ${i + 1}` : 'ดาวน์โหลดรูป'}
						</SharedButton>
					</figure>
				{/each}
			</div>
		</section>
	{/if}

	<footer class="footer">
		<span>Collage Studio <span class="dot"></span> Field Guide</span>
		<span>เรนเดอร์ในเบราว์เซอร์</span>
	</footer>
</div>
