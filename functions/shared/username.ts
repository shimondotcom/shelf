const slugify = (str) => String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14);

// Saves a free username made from the person's name or email, and returns it. The database
// refuses one that's taken (code 23505); then a few random characters are added.
export async function assignUsername(user, save) {
  if (user.username) return user.username;
  const email = String(user.email || '');
  const base = slugify(user.full_name) || (/@phone\.shelf\.is$/i.test(email) ? '' : slugify(email.split('@')[0])) || 'reader';
  for (let attempt = 0; ; attempt++) {
    const username = attempt ? base + Math.random().toString(36).slice(2, 6) : base;
    try {
      await save(username);
      return username;
    } catch (e) {
      if (e?.data?.code !== '23505' || attempt >= 5) throw e;
    }
  }
}
