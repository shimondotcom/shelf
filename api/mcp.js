// shelf.is/mcp: where a connected AI assistant asks (server/mcp.js). Without a token it's told
// where to sign in, which is how an assistant that only has this address finds the rest.
import { handlers } from '../server/registry.js';
import { setRegistry } from '../server/client.js';
import { RESOURCE_DOC, SCOPE, whoIs } from '../server/assistants.js';
import { answer } from '../server/mcp.js';

setRegistry(handlers);
export const maxDuration = 60;

async function handle(request) {
  try {
    const who = await whoIs(request.headers.get('authorization'));
    if (!who) {
      const given = request.headers.has('authorization') ? 'error="invalid_token", ' : '';
      return Response.json({ error: given ? 'invalid_token' : 'unauthorized' }, {
        status: 401, headers: { 'WWW-Authenticate': `Bearer ${given}resource_metadata="${RESOURCE_DOC}", scope="${SCOPE}"` },
      });
    }
    return await answer(request, who);
  } catch (e) {
    console.error('mcp', e);
    return Response.json({ error: 'server_error' }, { status: 500 });
  }
}

export { handle as GET, handle as POST, handle as DELETE };
