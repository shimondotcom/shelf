// What an AI assistant calls while it's being connected (server/assistants.js):
//   GET  /.well-known/oauth-protected-resource/mcp, /.well-known/oauth-authorization-server
//   POST /oauth/register, /oauth/token
import { exchange, register, resourceDoc, serverDoc } from '../../server/assistants.js';

const NO_STORE = { 'Cache-Control': 'no-store' };

// The path can be the one that was asked for or the one it was sent on to (vercel.json).
export function GET(request) {
  const { pathname } = new URL(request.url);
  if (pathname.includes('oauth-protected-resource')) return Response.json(resourceDoc());
  if (pathname.includes('oauth-authorization-server')) return Response.json(serverDoc());
  return Response.json({ error: 'not_found' }, { status: 404 });
}

export async function POST(request) {
  const step = new URL(request.url).pathname.split('/').pop();
  try {
    if (step === 'register') {
      const body = await request.json().catch(() => null);
      const client = register(body || {});
      if (client) return Response.json(client, { status: 201, headers: NO_STORE });
      // When an assistant changes its address, this is where it shows.
      console.warn('oauth: unknown redirect', JSON.stringify(body?.redirect_uris ?? null).slice(0, 300));
      return Response.json({ error: 'invalid_redirect_uri', error_description: 'Shelf does not know this assistant yet.' }, { status: 400, headers: NO_STORE });
    }
    if (step === 'token') {
      const result = await exchange(Object.fromEntries(new URLSearchParams(await request.text())));
      return Response.json(result, { status: result.error ? 400 : 200, headers: NO_STORE });
    }
  } catch (e) {
    console.error('oauth', step, e);
    return Response.json({ error: 'server_error' }, { status: 500, headers: NO_STORE });
  }
  return Response.json({ error: 'not_found' }, { status: 404 });
}
