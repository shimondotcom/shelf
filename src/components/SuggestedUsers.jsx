import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { rich, t } from "@/i18n";

const DISMISS_KEY = "shelf_suggested_dismissed";
const NO_IDS_KEY = "shelf_suggested_no_ids";
const ACCEPTED_KEY = "shelf_suggested_accepted";
// How many cards the strip above the books holds. Phones scroll it sideways; wider
// screens show only as many as fit on one line.
const STRIP_SIZE = 8;
const STRIP_LAYOUT = "flex overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 [&>*]:shrink-0 [&>*]:w-72 md:[&>*]:w-auto md:max-xl:[&>*:nth-child(n+3)]:hidden xl:max-2xl:[&>*:nth-child(n+4)]:hidden 2xl:[&>*:nth-child(n+5)]:hidden";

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
 * "Suggested for you": Shelf members to connect with — friends-of-friends only.
 * A one-line strip above the books, or everyone when `showAll` (Friends page). Renders nothing while loading or if there are no suggestions.
 * The user can turn down an individual card ("No") — it won't reappear — and
 * once they accept one, the strip hides. `onAdded` fires after a successful
 * add so parents can refresh.
 */
export default function SuggestedUsers({ onAdded, showAll = false }) {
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
  // Once the user has accepted a suggested friend, hide the strip entirely.
  if (accepted && !showAll) return null;

  const visible = suggestions
    .filter((u) => !added.has(u.id) && !noIds.has(u.id))
    .slice(0, showAll ? undefined : STRIP_SIZE);
  if (visible.length === 0) return null;

  if (dismissed && !showAll) {
    return (
      <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-card/60 px-4 py-3">
        <p className="text-sm text-muted-foreground">
          {rich("Suggested friends are always available in the <0>Friends</0> section, alongside your friends list.", {}, [<Link to="/friends" className="font-semibold text-primary hover:underline" />])}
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
    <div className={showAll ? "" : "mb-6"}>
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-fraunces text-base font-semibold">{t("Suggested for you")}</h2>
        {!showAll && (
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
        )}
      </div>
      <div className={cn("gap-3", showAll ? "grid grid-cols-1 md:grid-cols-2" : STRIP_LAYOUT)}>
        {visible.map((user) => {
          const mutualText = user.mutual_count > 1
            ? t("Friends with {mutualName} +{mutualCount}", { mutualName: user.mutual_name, mutualCount: user.mutual_count - 1 })
            : t("Friends with {mutualName}", { mutualName: user.mutual_name });
          const person = (
            <>
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-medium shrink-0 ${colorFor(user.full_name)}`}>
                {initials(user.full_name)}
              </div>
              <div className="min-w-0">
                <p className={cn("font-medium text-sm truncate", user.username && "text-primary group-hover:underline")}><bdi>{user.full_name}</bdi></p>
                <p className="text-xs text-muted-foreground truncate" title={mutualText}>{mutualText}</p>
              </div>
            </>
          );
          return (
            <div key={user.id} className="flex items-center gap-2 bg-card border border-border rounded-2xl p-3">
              {user.username ? (
                <Link
                  to={`/shelf/${user.username}`}
                  title={t("View {fullName}'s shelf", { fullName: user.full_name })}
                  className="group flex items-center gap-3 flex-1 min-w-0"
                >
                  {person}
                </Link>
              ) : (
                <div className="flex items-center gap-3 flex-1 min-w-0">{person}</div>
              )}
              <Button size="sm" onClick={() => handleAdd(user)} disabled={adding === user.id} className="h-8 text-xs shrink-0">
                {adding === user.id ? "…" : t("Add")}
              </Button>
              <button
                type="button"
                onClick={() => handleNo(user)}
                aria-label={t("No, not {fullName}", { fullName: user.full_name })}
                title={t("No, remove this suggestion")}
                className="shrink-0 p-1 text-muted-foreground/70 hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}