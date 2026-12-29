import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { bookcaseName, bookcasePlace } from "@/lib/bookcases";
import { isRemembered, useRemembered } from "@/lib/remembered";
import { lang, t } from "@/i18n";
import { ago, Nothing, Panel, Section } from "./parts";

const WHAT = { photo: t("A photo"), new: t("A new bookshelf"), gone: t("A report") };
const REASON = { gone: t("It's gone"), wrong_place: t("It's in the wrong place on the map"), not_public: t("It isn't open to everyone"), other: t("Something else") };
const RESULT = {
  no_answer: t("The AI couldn't look at it"), unsure: t("Not sure it's a street bookcase"), copied: t("Doesn't look like a photo taken on the spot"), words: t("What they typed doesn't look like a place"),
  no_location: t("Nobody knows where the photo was taken"), far: t("The photo was taken somewhere else"), another: t("Looks like a different bookcase"), no_photo: t("No photo"), faces: t("A face may not be blurred"),
  not_bookcase: t("Not a street bookcase"), unclear: t("Too blurry or dark"), unsuitable: t("Not suitable for all ages, so the photo wasn't kept"),
};
const ADVICE = { remove: t("The AI would remove it"), keep: t("The AI would keep it"), unsure: t("The AI can't tell") };
const distance = (m) => (m < 1000 ? t("{n} m away", { n: m }) : t("{n} km away", { n: Math.round(m / 1000) }));

function Item({ item: i, busy, act }) {
  const place = [bookcaseName(i.bookcase, lang), bookcasePlace(i.bookcase, lang)].filter(Boolean).join(", ") || t("Street bookcase");
  const [code, ...note] = i.reason.split(": ");
  const v = i.verdict || {};
  const ai = [ADVICE[v.advice], RESULT[v.result], typeof v.meters === "number" && distance(v.meters)].filter(Boolean).join(" · ");
  const waiting = i.status === "waiting";
  const outcome = i.status === "approved"
    ? { photo: t("On the map"), new: t("On the map"), gone: t("Off the map") }[i.kind]
    : { photo: t("Not used"), new: t("Not on the map"), gone: t("Kept on the map") }[i.kind];
  return (
    <li className="p-4 flex flex-col sm:flex-row gap-4">
      {i.photo && <a href={i.photo} target="_blank" rel="noopener noreferrer" className="shrink-0"><img src={i.photo} alt={t("The photo they sent")} loading="lazy" className={waiting ? "w-full sm:w-56 max-h-64 object-cover rounded-lg bg-muted" : "w-24 h-24 object-cover rounded-lg bg-muted"} /></a>}
      <div className="flex-1 min-w-0 space-y-1 text-sm">
        <p className="font-medium">{WHAT[i.kind]}: <a href={`https://www.google.com/maps/search/?api=1&query=${i.bookcase.lat},${i.bookcase.lng}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline"><bdi>{place}</bdi></a></p>
        {i.reason && <p>{REASON[code] || code}{note.length > 0 && <>: <bdi>{note.join(": ")}</bdi></>}</p>}
        {ai && <p className="text-muted-foreground">{ai}</p>}
        {v.why && <p className="text-muted-foreground" dir="ltr">{v.why}</p>}
        <p className="text-muted-foreground">
          {t("From {name}", { name: i.from })} · {ago(i.at)}{!waiting && <> · <span className="text-foreground">{outcome}</span> ({i.by_ai ? t("decided by the AI") : t("decided by an admin")})</>}
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          {waiting ? (
            <>
              <Button size="sm" disabled={busy} onClick={() => act("approve", i.id)}>{i.kind === "gone" ? t("Take it off the map") : t("Put it on the map")}</Button>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => act("decline", i.id)}>{i.kind === "gone" ? t("Keep it") : t("No")}</Button>
            </>
          ) : i.status === "approved" ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => act("decline", i.id)}>{t("Undo")}</Button>
          ) : i.can_approve && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => act("approve", i.id)}>{i.kind === "gone" ? t("Take it off after all") : t("Put it on after all")}</Button>
          )}
        </div>
      </div>
    </li>
  );
}

// What people sent in about street bookcases: what waits for an admin, and what was decided.
export default function Bookcases({ reload }) {
  const [data, setData] = useRemembered("admin-bookcases", null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const act = async (action, id) => {
    setBusy(true);
    setError("");
    try {
      setData((await api.functions.invoke("manageBookcases", { action, id })).data);
      if (action) reload();
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  useEffect(() => { act(); }, []);

  const list = (items) => <Panel><ul className="divide-y divide-border">{items.map((i) => <Item key={i.id} item={i} busy={busy} act={act} />)}</ul></Panel>;
  return (
    <div className="space-y-8">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!data && !isRemembered("admin-bookcases") ? !error && <div className="flex justify-center py-24"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div> : (
        <>
          <Section title={t("Waiting for you")} note={t("The AI puts clear photos on the map by itself. These need a person.")}>
            {data.waiting.length ? list(data.waiting) : <Nothing>{t("Nothing needs you right now.")}</Nothing>}
          </Section>
          <Section title={t("Decided")} note={t("The latest 50. Undo puts the map back as it was.")}>
            {data.log.length ? list(data.log) : <Nothing>{t("Nothing yet.")}</Nothing>}
          </Section>
        </>
      )}
    </div>
  );
}
