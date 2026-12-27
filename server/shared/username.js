const slugify = (str) => String(str || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
async function assignUsername(user, save) {
  if (user.username) return user.username;
  const base = (String(user.full_name || "").includes("@") ? "" : slugify(user.full_name)) || "reader";
  for (let attempt = 0; ; attempt++) {
    const username = attempt ? base + Math.random().toString(36).slice(2, 6) : base;
    try {
      await save(username);
      return username;
    } catch (e) {
      if (e?.data?.code !== "23505" || attempt >= 5) throw e;
    }
  }
}
export {
  assignUsername
};
