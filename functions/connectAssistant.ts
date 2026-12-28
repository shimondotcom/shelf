import { createClientFromRequest } from '../server/client.js';
import { allow, canConnect, connected, disconnect, readAsk, refuse } from '../server/assistants.js';

// The person's side of connecting an AI assistant (server/assistants.js).
//   check, allow, refuse: the Allow page, with what the assistant put in its address (`ask`)
//   list, disconnect: the Profile page
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canConnect(user)) return Response.json({ error: 'Not available for this account.' }, { status: 403 });

    const { action, ask, id } = await req.json();
    if (action === 'list') return Response.json({ assistants: await connected(user) });
    if (action === 'disconnect') {
      await disconnect(user, id);
      return Response.json({ assistants: await connected(user) });
    }
    const assistant = readAsk(ask);
    if (!assistant) return Response.json({ error: 'This link is not valid.' }, { status: 400 });
    if (action === 'check') return Response.json({ name: assistant.name, company: assistant.company });
    if (action === 'allow') return Response.json({ url: await allow(user, ask) });
    if (action === 'refuse') return Response.json({ url: refuse(ask) });
    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('connectAssistant', error);
    return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
});
