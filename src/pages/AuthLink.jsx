// /auth/link?token_hash=…&next=/dashboard — the one-tap sign-in link the texting
// agent sends to people whose account is just their phone number.
import { useEffect, useState } from "react";
import { supabase } from "@/api/client";
import { takeNext } from "@/lib/whatsappSignIn";
import { t } from "@/i18n";

function safeNext(raw) {
  try {
    const url = new URL(raw || "/dashboard", window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search + url.hash : "/dashboard";
  } catch {
    return "/dashboard";
  }
}

export default function AuthLink() {
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenHash = params.get("token_hash");
    const asked = params.get("next");
    // From the sign-in page: on to where they were going.
    const saved = takeNext();
    const next = safeNext((!asked || asked === "/dashboard") && saved ? saved : asked);
    if (!tokenHash) {
      setError(t("This link is missing its code."));
      return;
    }
    supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" }).then(({ error }) => {
      if (error) setError(t("This link has expired or was already used. Text \"link\" to Shelf for a new one."));
      else window.location.replace(next);
    });
  }, []);

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-6 text-center">
      <p className="text-muted-foreground">{error || t("Signing you in…")}</p>
    </div>
  );
}
