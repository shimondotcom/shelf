import { useState, useEffect } from "react";
import { api } from "@/api/client";
import StarRating from "@/components/StarRating";
import { t, tn } from "@/i18n";

// The signed-in person's average rating as a borrower and as a lender.
export default function ProfileRatings() {
  const [ratings, setRatings] = useState(null);

  useEffect(() => {
    api.functions.invoke("getMyRatings", {})
      .then((res) => setRatings(res.data))
      .catch((e) => console.error("Failed to load ratings", e));
  }, []);

  if (!ratings) return null;
  return (
    <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
      <Score label={t("As a borrower")} score={ratings.borrower} empty={t("No borrower reviews yet")} showOnTime />
      <Score label={t("As a lender")} score={ratings.lender} empty={t("No lender reviews yet")} />
    </div>
  );
}

function Score({ label, score, empty, showOnTime }) {
  if (!score.count) return <p>{empty}</p>;
  return (
    <div className="flex flex-wrap items-center gap-x-2">
      <span>{label}</span>
      <StarRating value={Math.round(score.average)} readOnly size="w-4 h-4" />
      <span>
        {score.average.toFixed(1)} · {tn(score.count, "{count} review", "{count} reviews")}
        {showOnTime && score.always_on_time && <> · {t("always on time")}</>}
      </span>
    </div>
  );
}
