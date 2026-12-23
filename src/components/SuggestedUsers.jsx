import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { rich, t } from "@/i18n";

const DISMISS_KEY = "shelf_suggested_dismissed";
const NO_IDS_KEY = "shelf_suggested_no_ids";
const ACCEPTED_KEY = "shelf_suggested_accepted";
// How many cards to show at once in the grid.
const PAGE_SIZE = 8;

// Warm, Shelf-palette avatar colors keyed off the name so the same person
// always gets the same color.
const AVATAR_COLORS = [
  "bg-amber-800",
  "bg-orange-800",
  "bg-stone-700",
  "bg-yellow-900",
  "bg-red-900",
  "bg-emerald-800",
  "bg-teal-800",
  "bg-rose-800",
];

const colorFor = (name = "") => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
};

const initials = (name = "") => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
};

const loadNoIds = () => {
  try {
    const raw = localStorage.getItem(NO_IDS_KEY) || "";
    return new Set(raw.split(",").filter(Boolean));
  } catch {
    return new Set();
  }
};
const saveNoIds = (set) => {
  localStorage.setItem(NO_IDS_KEY, [...set].join(","));
};

/**
 * "Suggested for you" grid of Shelf members to connect with — friends-of-
 * friends only. Renders nothing while loading or if there are no suggestions.
 * The user can turn down an individual card ("No") — it won't reappear — and
 * once they accept one, the section hides. `onAdded` fires after a successful
 * add so parents can refresh.
 */
export default function SuggestedUsers({ onAdded }) {
  const [suggestions, setSuggestions] = useState(null); // null = loading
  const [adding, setAdding] = useState(null);
  const [added, setAdded] = useState(new Set());
  const [noIds, setNoIds] = useState(loadNoIds);
  const [accepted, setAccepted] = useState(
    () => localStorage.getItem(ACCEPTED_KEY) === "1"
  );
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(DISMISS_KEY) === "1"
  );

  useEffect(() => {
    load();
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };
  const restore = () => {
    localStorage.removeItem(DISMISS_KEY);
    setDismissed(false);
  };

  const load = async () => {
    try {
      const res = await api.functions.invoke("getSuggestedUsers", {});
      setSuggestions(res?.data?.suggested || []);
    } catch (e) {
      console.error("Failed to load suggested users", e);
      setSuggestions([]);
    }
  };

  const handleAdd = async (user) => {
    setAdding(user.id);
    try {
      await api.functions.invoke("addSuggestedFriend", { user_id: user.id });
      setAdded((prev) => new Set(prev).add(user.id));
      // Once the user has accepted a suggestion, stop surfacing the section.
      localStorage.setItem(ACCEPTED_KEY, "1");
      setAccepted(true);
      onAdded?.();
    } catch (e) {
      console.error("Failed to add suggested friend", e);
    } finally {
      setAdding(null);
    }
  };

  const handleNo = (user) => {
    setNoIds((prev) => {
      const next = new Set(prev).add(user.id);
      saveNoIds(next);
      return next;
    });
  };

  if (!suggestions) return null;
  // Once the user has accepted a suggested friend, hide the section entirely.
  if (accepted) return null;

  const visible = suggestions
    .filter((u) => !added.has(u.id) && !noIds.has(u.id))
    .slice(0, PAGE_SIZE);
  if (visible.length === 0) return null;

  if (dismissed) {
    return (
      <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-card/60 px-4 py-3">
        <p className="text-sm text-muted-foreground">
          {rich("Suggested friends are always available in the <0>Share</0> section, alongside your friends list.", {}, [<Link to="/friends" className="font-semibold text-primary hover:underline" />])}
        </p>
        <button
          type="button"
          onClick={restore}
          className="text-sm font-semibold text-primary hover:underline whitespace-nowrap"
        >
          {t("Show")}
        </button>
      </div>
    );
  }

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-fraunces text-base font-semibold">{t("Suggested for you")}</h2>
        <div className="flex items-center gap-3">
          <Link to="/friends" className="text-sm font-semibold text-primary hover:underline">
            {t("See all")}
          </Link>
          <button
            type="button"
            onClick={dismiss}
            aria-label={t("Dismiss suggested friends")}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {visible.map((user) => {
          const mutualText = user.mutual_count > 1
            ? t("Friends with {mutualName} +{mutualCount}", { mutualName: user.mutual_name, mutualCount: user.mutual_count - 1 })
            : t("Friends with {mutualName}", { mutualName: user.mutual_name });
          return (
            <div
              key={user.id}
              className="group relative flex flex-col items-center text-center bg-card border border-border rounded-2xl p-4"
            >
              <button
                type="button"
                onClick={() => handleNo(user)}
                aria-label={t("No, not {fullName}", { fullName: user.full_name })}
                title={t("No, remove this suggestion")}
                className="absolute top-2 end-2 text-muted-foreground/70 hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              {user.username ? (
                <Link
                  to={`/shelf/${user.username}`}
                  title={t("View {fullName}'s shelf", { fullName: user.full_name })}
                  className="flex flex-col items-center w-full"
                >
                  <div className={`w-14 h-14 rounded-full flex items-center justify-center text-white font-medium ring-2 ring-transparent transition group-hover:ring-primary/30 ${colorFor(user.full_name)}`}>
                    {initials(user.full_name)}
                  </div>
                  <span className="font-medium text-sm mt-2 w-full truncate pe-4 text-primary hover:underline">
                    {user.full_name}
                  </span>
                </Link>
              ) : (
                <>
                  <div className={`w-14 h-14 rounded-full flex items-center justify-center text-white font-medium ${colorFor(user.full_name)}`}>
                    {initials(user.full_name)}
                  </div>
                  <p className="font-medium text-sm mt-2 w-full truncate pe-4">{user.full_name}</p>
                </>
              )}
              <p className="text-xs text-muted-foreground mt-0.5 w-full truncate h-4">{mutualText}</p>
              <Button
                size="sm"
                onClick={() => handleAdd(user)}
                disabled={adding === user.id}
                className="mt-3 w-full bg-primary text-primary-foreground hover:bg-primary/90 h-8 text-xs"
              >
                {adding === user.id ? "…" : t("Add")}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}