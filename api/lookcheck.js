// Temporary, for trying the photo check on a preview. Never merged.
import { lookAtPhoto } from '../server/agent/bookcaseLook.js';
import { smallJpeg } from '../server/agent/vision.js';
export const maxDuration = 60;
const H = { 'user-agent': 'photo-check/1.0' };
export async function GET(request) {
  if (process.env.VERCEL_ENV !== 'preview') return new Response('no', { status: 404 });
  const p = new URL(request.url).searchParams;
  const api = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: `${p.get('q')} filetype:bitmap`, gsrnamespace: '6', gsrlimit: p.get('n') || '4', prop: 'imageinfo', iiprop: 'url', iiurlwidth: '1280', format: 'json' })}`;
  const found = Object.values((await (await fetch(api, { headers: H })).json()).query?.pages || {});
  const out = await Promise.all(found.map(async (f) => {
    try {
      const start = Date.now();
      const data = Buffer.from(await (await fetch(f.imageinfo[0].thumburl, { headers: H })).arrayBuffer());
      const { look, jpeg } = await lookAtPhoto(await smallJpeg({ data }), { lang: p.get('lang') || 'en', place: { address: 'Herzl 1', city: 'Haifa' } });
      return `<div style="width:400px"><img style="width:400px" src="data:image/jpeg;base64,${jpeg.toString('base64')}"><p>${JSON.stringify(look)} ${Date.now() - start}ms</p></div>`;
    } catch (e) { return `<p>${e.message}</p>`; }
  }));
  return new Response(`<meta charset=utf8><body style="font:12px sans-serif;display:flex;flex-wrap:wrap;gap:8px">${out.join('')}`, { headers: { 'content-type': 'text/html' } });
}
