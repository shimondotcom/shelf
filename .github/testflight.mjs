// What the TestFlight workflow asks App Store Connect. Never prints a key, a name or an email address: the logs
// of this repository are public.
//   node .github/testflight.mjs team      the team's ID, for signing
//   node .github/testflight.mjs testers   a group for whoever owns the Apple account, which gets every build
import { sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH } = process.env;
const BUNDLE = 'is.shelf.app';
const GROUP = 'Shelf team';

const part = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const text = `${part({ alg: 'ES256', kid: ASC_KEY_ID, typ: 'JWT' })}.${part({ iss: ASC_ISSUER_ID, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`;
  return `${text}.${sign('sha256', Buffer.from(text), { key: readFileSync(ASC_KEY_PATH), dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

async function ask(path, body) {
  const res = await fetch(`https://api.appstoreconnect.apple.com/v1/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify({ data: body }),
  });
  if (res.ok) return (await res.json()).data;
  const { errors = [] } = await res.json().catch(() => ({}));
  throw new Error(`App Store Connect answered ${res.status} to ${path.split('?')[0]}: ${errors.map((e) => e.code).join(', ')}`);
}

async function team() {
  const found = (await ask(`bundleIds?filter[identifier]=${BUNDLE}`)).find((b) => b.attributes.identifier === BUNDLE);
  if (!found) throw new Error(`${BUNDLE} isn't registered in the Apple account yet`);
  console.log(found.attributes.seedId);
}

async function testers() {
  const app = (await ask(`apps?filter[bundleId]=${BUNDLE}`)).find((a) => a.attributes.bundleId === BUNDLE);
  if (!app) throw new Error("The app isn't in App Store Connect yet");
  const groups = await ask(`apps/${app.id}/betaGroups`);
  if (groups.some((g) => g.attributes.name === GROUP)) return;
  const group = await ask('betaGroups', {
    type: 'betaGroups',
    attributes: { name: GROUP, isInternalGroup: true, hasAccessToAllBuilds: true },
    relationships: { app: { data: { type: 'apps', id: app.id } } },
  });
  const [owner] = await ask('users?filter[roles]=ACCOUNT_HOLDER');
  const { username, firstName, lastName } = owner.attributes;
  await ask('betaTesters', {
    type: 'betaTesters',
    attributes: { email: username, firstName, lastName },
    relationships: { betaGroups: { data: [{ type: 'betaGroups', id: group.id }] } },
  });
  console.log('The owner of the Apple account gets every build.');
}

await ({ team, testers })[process.argv[2]]();
