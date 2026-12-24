import { useState, useEffect } from "react";
import { api } from "@/api/client";
import StarRating from "@/components/StarRating";
import { t, tn } from "@/i18n";

// The signed-in person's one score, from lending and borrowing together.
export default function ProfileRatings() {
  const [ratings, setRatings] = useState(null);

  useEffect(() => {
    api.functions.invoke("getMyRatings", {})
      .then((res) => setRatings(res.data))
      .catch((e) => console.error("Failed to load ratings", e));
  }, []);

  if (!ratings) return null;
  if (!ratings.count) return <p className="mt-1 text-xs text-muted-foreground">{t("No reviews yet")}</p>;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
      <StarRating value={Math.round(ratings.average)} readOnly size="w-4 h-4" />
      <span>
        {ratings.average.toFixed(1)} · {tn(ratings.count, "{count} review", "{count} reviews")}
        {ratings.always_on_time && <> · {t("always on time")}</>}
      </span>
    </div>
  );
}
