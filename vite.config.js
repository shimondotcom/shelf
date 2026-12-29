import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import path from 'node:path'
import { WATCH } from './src/lib/watch.js'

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

// /watch/<language>, the video Dewey links to: the same app, with a preview for WhatsApp in that
// language (title, and the video's own picture). vercel.json serves these pages.
const watchPages = () => {
  const poster = (lang) => `src/assets/video/shelf${lang === 'en' ? '' : `-${lang}`}-poster.jpg`;
  return {
    name: 'watch-pages',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_options, bundle) {
      const html = bundle['index.html'].source;
      for (const [lang, [title, about]] of Object.entries(WATCH)) {
        const picture = Object.values(bundle).find((f) => f.originalFileNames?.includes(poster(lang)));
        if (!picture) this.error(`No picture for /watch/${lang}`);
        const set = { 'og:title': title, 'og:description': about, 'og:url': `https://shelf.is/watch/${lang}`, 'og:image': `https://shelf.is/${picture.fileName}`, 'og:image:width': 1280, 'og:image:height': 720 };
        let page = html.replace('<html lang="en">', `<html lang="${lang}">`).replace(/<title>.*?<\/title>/, `<title>${title}</title>`);
        for (const [name, value] of Object.entries(set)) page = page.replace(new RegExp(`(property="${name}" content=")[^"]*`), `$1${value}`);
        this.emitFile({ type: 'asset', fileName: `watch/${lang}.html`, source: page });
      }
    },
  };
};

// A secret Mapbox token (sk....) must never reach the page.
const publicToken = (token = '') => (token.startsWith('pk.') ? token : '');

export default defineConfig(({ mode }) => ({
  logLevel: 'error',
  plugins: [react(), preloadApp(), watchPages()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  define: {
    // One setting for the server and the browser (src/lib/inviteOnly.js).
    'import.meta.env.VITE_INVITE_ONLY_SINCE': JSON.stringify(loadEnv(mode, __dirname, '').INVITE_ONLY_SINCE || ''),
    // Named without VITE_, which Vercel doesn't accept for a secret. It still ends up in the page:
    // a public token, limited to the site's addresses (src/components/BookcaseMap.jsx).
    'import.meta.env.VITE_MAPBOX_TOKEN': JSON.stringify(publicToken(loadEnv(mode, __dirname, '').MAPBOX_TOKEN)),
  },
}));
