// Connecting an AI assistant (Meta's Muse, Claude) to someone's Shelf, with OAuth, so no key is
// ever typed or pasted. The assistant opens shelf.is/oauth/authorize, where the person signs in
// and taps Allow (src/pages/ConnectAssistant.jsx). It gets a one-time code, trades it
// for a token (api/oauth/[step].js), and uses that at shelf.is/mcp (server/mcp.js).
//
//   - Only the assistants listed here, sent back only to their own address.
//   - PKCE always: a code is useless without the secret its assistant kept.
//   - The token only works at /mcp, for what's offered there. It isn't a Shelf sign-in.
//   - Codes and tokens are stored as hashes. Deleting the row ends the connection at once.
//   - No refresh token: after TOKEN_MS the person taps Allow again.
import { createHash, randomBytes } from 'node:crypto';
import { createEntities } from '../lib/entities.js';
import { admin } from './client.js';
import { waiting } from './shared/inviteOnly.js';

const db = createEntities(admin);
const APP_URL = (process.env.APP_URL || 'https://shelf.is').replace(/\/$/, '');
export const RESOURCE = `${APP_URL}/mcp`;
export const RESOURCE_DOC = `${APP_URL}/.well-known/oauth-protected-resource/mcp`;
export const SCOPE = 'books';
export const CODE_MS = 5 * 60 * 1000;
export const TOKEN_MS = 90 * 24 * 3600 * 1000;

export const ASSISTANTS = {
  // Meta doesn't publish this address. It's the one Muse registers with other services (December 2026).
  muse: { name: 'Muse', company: 'Meta', redirects: ['https://agent.meta.ai/api/hatch/oauth/callback'] },
  claude: { name: 'Claude', company: 'Anthropic', redirects: ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'] },
};

// Everyone who can use Shelf. Checked again on every call, not just at the start.
export const canConnect = (user) => !!user && !user.disabled && !waiting(user);

const secret = () => randomBytes(32).toString('base64url');
const hash = (s) => createHash('sha256').update(String(s)).digest('base64url');
const later = (ms) => new Date(Date.now() + ms).toISOString();
const expired = (row) => new Date(row.expires_at).getTime() < Date.now();

export const serverDoc = () => ({
  issuer: APP_URL,
  authorization_endpoint: `${APP_URL}/oauth/authorize`,
  token_endpoint: `${APP_URL}/oauth/token`,
  registration_endpoint: `${APP_URL}/oauth/register`,
  scopes_supported: [SCOPE],
  response_types_supported: ['code'],
  response_modes_supported: ['query'],
  grant_types_supported: ['authorization_code'],
  token_endpoint_auth_methods_supported: ['none'],
  code_challenge_methods_supported: ['S256'],
  authorization_response_iss_parameter_supported: true,
});

export const resourceDoc = () => ({
  resource: RESOURCE,
  resource_name: 'Shelf',
  authorization_servers: [APP_URL],
  scopes_supported: [SCOPE],
  bearer_methods_supported: ['header'],
});

// Every copy of an assistant is the same client, so there is nothing to store.
// -> the registration, or null for an assistant that isn't listed
export function register({ redirect_uris: uris } = {}) {
  if (!Array.isArray(uris) || !uris.length) return null;
  const id = Object.keys(ASSISTANTS).find((k) => uris.every((u) => ASSISTANTS[k].redirects.includes(u)));
  if (!id) return null;
  return {
    client_id: id,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: ASSISTANTS[id].name,
    redirect_uris: uris,
    token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code'],
    response_types: ['code'],
    scope: SCOPE,
  };
}

// What the assistant put in the address of the Allow page -> the assistant, or null when any of
// it is wrong. Then nobody is sent anywhere: the address to return to can't be trusted either.
export function readAsk(ask) {
  const a = ask && typeof ask.client_id === 'string' && Object.hasOwn(ASSISTANTS, ask.client_id) ? ASSISTANTS[ask.client_id] : null;
  if (!a || !a.redirects.includes(ask.redirect_uri)) return null;
  if (ask.response_type !== 'code' || ask.code_challenge_method !== 'S256') return null;
  if (typeof ask.code_challenge !== 'string' || !/^[\w-]{43}$/.test(ask.code_challenge)) return null;
  if (ask.resource && ![RESOURCE, `${RESOURCE}/`, APP_URL, `${APP_URL}/`].includes(ask.resource)) return null;
  return a;
}

function back(ask, params) {
  const url = new URL(ask.redirect_uri);
  for (const [k, v] of Object.entries({ ...params, state: ask.state, iss: APP_URL })) if (typeof v === 'string' && v) url.searchParams.set(k, v);
  return url.toString();
}

export const refuse = (ask) => back(ask, { error: 'access_denied' });

export async function allow(user, ask) {
  const code = secret();
  await db.AssistantLink.create({
    user_email: user.email.toLowerCase(),
    assistant: ask.client_id,
    redirect_uri: ask.redirect_uri,
    code_challenge: ask.code_challenge,
    code_hash: hash(code),
    expires_at: later(CODE_MS),
    created_by: user.email,
  });
  return back(ask, { code });
}

const same = (email) => ({ user_email: email.toLowerCase() });

// The code for a token. -> { access_token, … } or { error }
export async function exchange({ grant_type, code, client_id, redirect_uri, code_verifier } = {}) {
  if (grant_type !== 'authorization_code') return { error: 'unsupported_grant_type' };
  if (![code, client_id, code_verifier].every((v) => typeof v === 'string' && v)) return { error: 'invalid_request' };
  const [row] = await db.AssistantLink.filter({ code_hash: hash(code) }, null, 1);
  if (!row || expired(row) || row.assistant !== client_id || (redirect_uri && row.redirect_uri !== redirect_uri)
    || row.code_challenge !== hash(code_verifier)) return { error: 'invalid_grant' };
  const token = secret();
  // Only one caller finds the code still there.
  const { data, error } = await admin.from('assistant_links')
    .update({ code_hash: null, token_hash: hash(token), expires_at: later(TOKEN_MS) })
    .eq('id', row.id).eq('code_hash', row.code_hash).select('id');
  if (error) throw error;
  if (data.length !== 1) return { error: 'invalid_grant' };
  // Connecting again replaces the earlier connection.
  for (const old of await db.AssistantLink.filter({ ...same(row.user_email), assistant: row.assistant })) {
    if (old.id !== row.id) await db.AssistantLink.delete(old.id);
  }
  return { access_token: token, token_type: 'Bearer', expires_in: TOKEN_MS / 1000, scope: SCOPE };
}

// -> { user, link } for a token that works, or null
export async function whoIs(authorization) {
  const token = String(authorization || '').match(/^Bearer ([\w-]{43})$/i)?.[1];
  if (!token) return null;
  const [link] = await db.AssistantLink.filter({ token_hash: hash(token) }, null, 1);
  if (!link || expired(link)) return null;
  const [user] = await db.User.filter({ email: link.user_email }, null, 1);
  return canConnect(user) ? { user, link } : null;
}

export async function connected(user) {
  const rows = await db.AssistantLink.filter(same(user.email));
  return rows.filter((r) => r.token_hash && !expired(r) && ASSISTANTS[r.assistant])
    .map((r) => ({ id: r.id, name: ASSISTANTS[r.assistant].name, since: r.created_date }));
}

export async function disconnect(user, id) {
  const [row] = await db.AssistantLink.filter({ ...same(user.email), id: String(id) }, null, 1);
  if (row) await db.AssistantLink.delete(row.id);
}

export const remember = (link, ask) => db.AssistantLink.update(link.id, { ask });
