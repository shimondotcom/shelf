import { normEmail } from "./groups.js";
import { userLang } from "./emailLanguage.js";
const HOME = { en: "Home", he: "\u05D1\u05D9\u05EA", ar: "\u0627\u0644\u0645\u0646\u0632\u0644", es: "Casa", fr: "Maison", de: "Zuhause", hi: "\u0918\u0930", pt: "Casa", zh: "\u5BB6" };
async function homeShelf(entities, user) {
  const own = { owner_email: { $in: [.../* @__PURE__ */ new Set([user.email, normEmail(user.email)])] } };
  const first = async () => (await entities.Library.filter(own, "created_date", 1))[0];
  const shelf = await first();
  if (shelf) return shelf;
  try {
    return await entities.Library.create({
      id: `home-${user.id}`,
      // the same each time, so two books added at once can't make two shelves
      name: HOME[userLang(user)] || HOME.en,
      category: "home",
      slug: "home",
      visibility: "friends_only",
      is_public: false,
      owner_email: user.email,
      owner_name: user.full_name || null,
      owner_username: user.username || null,
      created_by: user.email
    });
  } catch (e) {
    const made = await first();
    if (made) return made;
    throw e;
  }
}
export {
  homeShelf
};
