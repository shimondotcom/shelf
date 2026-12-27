import { normEmail } from "./groups.ts";
import { userLang } from "./emailLanguage.ts";

// Everyone has a shelf at home without being asked to make one. It's saved the first time it's
// needed: their first book, or saying where they are. A second location is their own choice.

const HOME = { en: "Home", he: "בית", ar: "المنزل", es: "Casa", fr: "Maison", de: "Zuhause", hi: "घर", pt: "Casa", zh: "家" };

// Someone's shelf (their oldest, with more than one), made now if they have none.
export async function homeShelf(entities, user) {
  const own = { owner_email: { $in: [...new Set([user.email, normEmail(user.email)])] } };
  const first = async () => (await entities.Library.filter(own, "created_date", 1))[0];
  const shelf = await first();
  if (shelf) return shelf;
  try {
    return await entities.Library.create({
      id: `home-${user.id}`, // the same each time, so two books added at once can't make two shelves
      name: HOME[userLang(user)] || HOME.en,
      category: "home",
      slug: "home",
      visibility: "friends_only",
      is_public: false,
      owner_email: user.email,
      owner_name: user.full_name || null,
      owner_username: user.username || null,
      created_by: user.email,
    });
  } catch (e) {
    const made = await first();
    if (made) return made;
    throw e;
  }
}
