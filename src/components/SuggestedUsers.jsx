import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

const DISMISS_KEY = "shelf_suggested_dismissed";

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

/**
 * "Suggested for you" grid of Shelf members to connect with — friends-of-
 * friends only. Renders nothing while loading or if there are no suggestions.
 * `onAdded` fires after a successful add so parents can refresh.
 */
export default function SuggestedUsers({ onAdded }) {
  const [suggestions, setSuggestions] = useState(null); // null = loading
  const [adding, setAdding] = useState(null);
  const [added, setAdded] = useState(new Set());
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
      const res = await base44.functions.invoke("getSuggestedUsers", {});
      setSuggestions(res?.data?.suggested || []);
    } catch (e) {
      console.error("Failed to load suggested users", e);
      setSuggestions([]);
    }
  };

  const handleAdd = async (user) => {
    setAdding(user.id);
    try {
      await base44.functions.invoke("addSuggestedFriend", { user_id: user.id });
      setAdded((prev) => new Set(prev).add(user.id));
      onAdded?.();
    } catch (e) {
      console.error("Failed to add suggested friend", e);
    } finally {
      setAdding(null);
    }
  };

  if (!suggestions) return null;
  const visible = suggestions.filter((u) => !added.has(u.id));
  if (visible.length === 0) return null;

  if (dismissed) {
    return (
      <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-card/60 px-4 py-3">
        <p className="text-sm text-muted-foreground">
          Suggested friends are always available in the{" "}
          <Link to="/friends" className="font-semibold text-primary hover:underline">
            Share
          </Link>{" "}
          section, alongside your friends list.
        </p>
        <button
          type="button"
          onClick={restore}
          className="text-sm font-semibold text-primary hover:underline whitespace-nowrap"
        >
          Show
        </button>
      </div>
    );
  }

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-fraunces text-base font-semibold">Suggested for you</h2>
        <div className="flex items-center gap-3">
          <Link to="/friends" className="text-sm font-semibold text-primary hover:underline">
            See all
          </Link>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss suggested friends"
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {visible.map((user) => {
          const mutualText = user.mutual_count > 1
            ? `Friends with ${user.mutual_name} +${user.mutual_count - 1}`
            : `Friends with ${user.mutual_name}`;
          return (
            <div
              key={user.id}
              className="flex flex-col items-center text-center bg-card border border-border rounded-2xl p-4"
            >
              <div className={`w-14 h-14 rounded-full flex items-center justify-center text-white font-medium ${colorFor(user.full_name)}`}>
                {initials(user.full_name)}
              </div>
              <p className="font-medium text-sm mt-2 w-full truncate">{user.full_name}</p>
              <p className="text-xs text-muted-foreground mt-0.5 w-full truncate h-4">{mutualText}</p>
              {added.has(user.id) ? (
                <span className="mt-3 w-full text-xs font-medium text-green-600 border border-green-200 rounded-md py-1.5">
                  Added
                </span>
              ) : (
                <Button
                  size="sm"
                  onClick={() => handleAdd(user)}
                  disabled={adding === user.id}
                  className="mt-3 w-full bg-primary text-primary-foreground hover:bg-primary/90 h-8 text-xs"
                >
                  {adding === user.id ? "…" : "Add"}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}