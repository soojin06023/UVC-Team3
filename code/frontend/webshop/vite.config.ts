import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// The webshop is a single-page app: `npm run build` writes static files to build/,
			// and every route falls back to index.html, which loads its data from webshop-service.
			adapter: adapter({ fallback: 'index.html' })
		})
	],
	server: { port: 5173 }
});
