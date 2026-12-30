import { useState } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";

// Safari only lets a page copy right at the click, so it gets a promise of the link.
// Browsers without that copy once the link is here.
async function copyText(promise) {
  if (window.ClipboardItem && navigator.clipboard?.write) {
    try {
      const blob = promise.then((text) => new Blob([text], { type: "text/plain" }));
      blob.catch(() => {});
      return await navigator.clipboard.write([new window.ClipboardItem({ "text/plain": blob })]);
    } catch { /* the plain way below */ }
  }
  await navigator.clipboard.writeText(await promise);
}

// A group's WhatsApp invite link, for whoever runs Shelf: they needn't be in the group, and
// copying it doesn't put them there. It's fetched when asked for, never listed with the numbers.
export default function CopyInviteLink({ groupId }) {
  const [state, setState] = useState("");
  const [url, setUrl] = useState(""); // shown only when the browser wouldn't copy it
  const [error, setError] = useState("");

  const copy = async () => {
    setState("busy");
    setError("");
    const link = api.functions.invoke("getInviteLink", { group_id: groupId }).then((res) => res.data.url);
    try {
      await copyText(link);
      setUrl("");
      setState("copied");
      setTimeout(() => setState(""), 2000);
    } catch {
      setState("");
      await link.then(setUrl, (e) => setError(e?.response?.data?.error || e?.message || t("Could not get the invite. Try again.")));
    }
  };

  const Icon = state === "busy" ? Loader2 : state === "copied" ? Check : Copy;
  return (
    <div>
      <Button type="button" variant="outline" size="sm" onClick={copy} disabled={state === "busy"} className="gap-1.5 whitespace-nowrap">
        <Icon className={`w-4 h-4 ${state === "busy" ? "animate-spin" : ""}`} />
        {state === "copied" ? t("Copied") : t("Copy invite link")}
      </Button>
      {url && <p className="mt-2 text-xs">{t("Copy this link:")} <bdi className="select-all">{url}</bdi></p>}
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}
