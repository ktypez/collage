import adapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	server: {
		// '.e2b.app' covers the sandbox live-preview hosts ({port}-{sandbox}.e2b.app).
		allowedHosts: ['paseo.mcky.space', '.e2b.app']
	},
	plugins: [
		sveltekit({
			compilerOptions: {
				// force runes mode outside node_modules
				runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
			},
			// the whole app (UI + /api) ships as one Vercel project
			adapter: adapter()
		})
	]
});