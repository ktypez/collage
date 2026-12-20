import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Collage carries its own V5 structure with its own field-guide palette', async () => {
  const css = await read('../src/app.css');
  const layout = await read('../src/routes/+layout.svelte');
  assert.ok(layout.includes("import '../app.css'"));
  assert.ok(!layout.includes('@mcky/ui'));
  assert.ok(!css.includes('@mcky/ui'));
  assert.match(css, /--r3:\s*20px/);
  assert.match(css, /--pad-card:\s*20px/);
  assert.match(css, /--bg:\s*var\(--paper\)/);
  assert.match(css, /--accent:\s*var\(--acc\)/);
  // the palette is the field-guide skin, not the shared matcha defaults
  assert.match(css, /--paper:\s*#f7f6f2/);
  assert.match(css, /--acc:\s*#141413/);
  assert.doesNotMatch(css, /--paper:\s*#f6f2e9/);
  assert.doesNotMatch(css, /--acc:\s*#158068/);
});

test('the field-guide mode is resolved before the app stylesheet paints', async () => {
  const html = await read('../src/app.html');
  assert.match(html, /data-palette="fieldguide"/);
  assert.match(html, /data-texture="on"/);
  assert.match(html, /root\.dataset\.mode\s*=\s*window\.matchMedia/);
});

test('the field-guide skin paints a dithered pixel backdrop and serif titles', async () => {
  const css = await read('../src/app.css');
  assert.match(css, /--font-serif:\s*"Source Serif 4"/);
  assert.match(css, /--backdrop-img:\s*url\('\/textures\/dither-day\.png'\)/);
  assert.match(css, /--backdrop-img:\s*url\('\/textures\/dither-night\.png'\)/);
  assert.match(css, /image-rendering:\s*pixelated/);
});

test('the collage output theme registry remains independent of application palettes', async () => {
  const themePicker = await read('../src/lib/components/ThemePicker.svelte');
  const renderer = await read('../src/lib/collage/render.ts');
  assert.match(themePicker, /THEME_IDS/);
  assert.match(renderer, /renderCollage|THEMES/);
});


test('primary Studio and download actions use the local Button component', async () => {
  const studio = await read('../src/lib/components/Studio.svelte');
  const page = await read('../src/routes/+page.svelte');
  const button = await read('../src/lib/components/Button.svelte');
  assert.ok(studio.includes("Button from './Button.svelte'"));
  assert.ok(studio.includes('<Button type="button" variant="primary"'));
  assert.ok(page.includes("Button from '#lib/components/Button.svelte'"));
  assert.ok(page.includes('<Button type="button" variant="primary"'));
  assert.ok(button.includes("'btn'"));
  assert.ok(button.includes("variant === 'primary' && 'btn-acc'"));
});

test('the app no longer depends on @mcky/ui', async () => {
  const pkg = JSON.parse(await read('../package.json'));
  const page = await read('../src/routes/+page.svelte');
  const studio = await read('../src/lib/components/Studio.svelte');
  assert.equal(pkg.dependencies?.['@mcky/ui'], undefined);
  assert.ok(!page.includes('@mcky/ui'));
  assert.ok(!studio.includes('@mcky/ui'));
});
