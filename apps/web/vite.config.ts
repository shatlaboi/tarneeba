import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type PluginOption } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

/**
 * `vite build` makes the installable app with online play.
 * `vite build --mode single` makes one self-contained HTML file with offline play only.
 */
export default defineConfig(({ mode }) => {
  const single = mode === 'single';
  return {
    define: { __ONLINE__: JSON.stringify(!single) },
    server: { proxy: { '/socket.io': { target: 'http://localhost:3001', ws: true } } },
    build: { outDir: single ? 'dist-single' : 'dist', target: 'es2022', assetsInlineLimit: single ? 1e8 : undefined, chunkSizeWarningLimit: 900 },
    publicDir: single ? false : 'public',
    plugins: [
      react(),
      tailwindcss(),
      single
        ? [viteSingleFile(), dropHeadLinks()]
        : VitePWA({
            registerType: 'autoUpdate',
            injectRegister: false,
            includeAssets: ['icon.svg', 'apple-touch-icon.png'],
            workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallbackDenylist: [/^\/socket\.io/, /^\/healthz/] },
            manifest: {
              name: 'Tarneeba – طرنيبة',
              short_name: 'طرنيبة',
              description: 'Tarneeb for four: online with friends, or offline against bots.',
              theme_color: '#0b0d0c',
              background_color: '#0b0d0c',
              display: 'standalone',
              orientation: 'any',
              start_url: '/',
              categories: ['games', 'cards'],
              icons: [
                { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
                { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
                { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
              ],
            },
          }),
    ] as PluginOption[],
  };
});

/** The one-file build has no neighbours to link to. */
function dropHeadLinks(): PluginOption {
  return {
    name: 'drop-head-links',
    transformIndexHtml: (html) => html.replace(/\s*<link rel="(icon|apple-touch-icon)"[^>]*>/g, ''),
  };
}
