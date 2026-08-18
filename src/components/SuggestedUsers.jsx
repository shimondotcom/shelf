import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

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
 * "Suggested for you" list of Shelf members to connect with, prioritizing
 * friends-of-friends. Renders nothing while loading or if there are no
 * suggestions. `onAdded` fires after a successful add so parents can refresh.
 */
export default function SuggestedUsers({ onAdded }) {
  const [suggestions, setSuggestions] = useState(null); // null = loading
  const [adding, setAdding] = useState(null);
  const [added, setAdded] = useState(new Set());

  useEffect(() => {
    load();
  }, []);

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

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-fraunces text-base font-semibold">Suggested for you</h2>
        <Link to="/friends" className="text-sm font-semibold text-primary hover:underline">
          See all
        </Link>
      </div>
      <div className="bg-card border border-border rounded-2xl divide-y divide-border overflow-hidden">
        {visible.map((user) => {
          const mutualText = user.mutual_count > 0
            ? user.mutual_count > 1
              ? `Friends with ${user.mutual_name} + ${user.mutual_count - 1} more`
              : `Friends with ${user.mutual_name}`
            : "On Shelf";
          return (
            <div key={user.id} className="flex items-center gap-3 px-4 py-3">
              <div className={`w-11 h-11 rounded-full flex items-center justify-center text-white font-medium text-sm shrink-0 ${colorFor(user.full_name)}`}>
                {initials(user.full_name)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{user.full_name}</p>
                <p className="text-xs text-muted-foreground truncate">{mutualText}</p>
              </div>
              {added.has(user.id) ? (
                <span className="text-xs font-medium text-green-600 shrink-0">Added</span>
              ) : (
                <Button
                  size="sm"
                  onClick={() => handleAdd(user)}
                  disabled={adding === user.id}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 shrink-0 h-8 px-3 text-xs"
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