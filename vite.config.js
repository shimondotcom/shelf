import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import path from 'node:path'

// main.jsx imports the app after picking a language. Preload it from index.html
// so that extra step doesn't cost first-time visitors a round trip.
const preloadApp = () => ({
  name: 'preload-app',
  transformIndexHtml: {
    order: 'post',
    handler(_html, { bundle }) {
      const app = Object.values(bundle || {}).find((c) => c.type === 'chunk' && c.name === 'App');
      if (!app) return [];
      return [app.fileName, ...app.imports].map((file) => ({
        tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${file}` }, injectTo: 'head',
      }));
    },
  },
});

// A secret Mapbox token (sk....) must never reach the page.
const publicToken = (token = '') => (token.startsWith('pk.') ? token : '');

export default defineConfig(({ mode }) => ({
  logLevel: 'error',
  plugins: [react(), preloadApp()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  define: {
    // One setting for the server and the browser (src/lib/inviteOnly.js).
    'import.meta.env.VITE_INVITE_ONLY_SINCE': JSON.stringify(loadEnv(mode, __dirname, '').INVITE_ONLY_SINCE || ''),
    // Named without VITE_, which Vercel doesn't accept for a secret. It still ends up in the
    // page: a public token, limited to the site's addresses (src/components/ShelvesMap.jsx).
    'import.meta.env.VITE_MAPBOX_TOKEN': JSON.stringify(publicToken(loadEnv(mode, __dirname, '').MAPBOX_TOKEN)),
  },
}));
