import { createClientFromRequest } from '../server/client.js';
import { activeMembership, normEmail } from "./shared/groups.ts";
import { canShareGroup, connectMessage, friendInvite, groupInvite } from "./shared/invites.ts";
import { typedNumber } from "./shared/loanLinks.ts";
import { userLang } from "./shared/emailLanguage.ts";

// The WhatsApp invite links Dewey hands out, for the website.
//   {}                 — your own link: whoever uses it becomes your friend
//   { reset: true }    — replace your own link; the old one stops working
//   { phone }          — your own link for a friend's number, which isn't kept and which Shelf never writes
//                        to: -> also { phone, connect_message }, for a friend with an email account
//   { group_id }       — a group's link (its members, see canShareGroup, and whoever runs Shelf, for the
//                        admin page): whoever uses it joins right away
// -> { url, message }, and for a group also its name and photo, for its QR code page
Deno.serve(async (req) => {
  try {
    const api = createClientFromRequest(req);
    const user = await api.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { group_id, reset, phone: typed } = await req.json();
    const entities = api.asServiceRole.entities;
    if (!group_id && typed !== undefined) {
      const { phone, error } = await typedNumber(entities, user, typed);
      if (error) return Response.json({ error }, { status: 400 });
      return Response.json({ ...await friendInvite(entities, user), phone, connect_message: connectMessage(userLang(user)) });
    }
    if (!group_id) return Response.json(await friendInvite(entities, user, { reset: reset === true }));

    const runsShelf = user.role === 'admin';
    const membership = await activeMembership(api, group_id, normEmail(user.email));
    const group = (membership || runsShelf) && await entities.LendingGroup.get(group_id);
    if (!group || !(runsShelf || canShareGroup(group, membership))) {
      return Response.json({ error: 'Only a group admin can invite people.' }, { status: 403 });
    }
    if (!group.join_link_active) return Response.json({ error: 'The join link is off.' }, { status: 409 });
    return Response.json({
      ...await groupInvite(entities, group, user.locale),
      group: { name: group.name, photo_url: group.photo_url || null },
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
