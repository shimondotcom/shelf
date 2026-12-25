// /agent-sim — try the texting agent without a phone number. Looks like a message
// thread; sends to /api/agent/sim, which runs the same conversation as the Twilio
// webhook and writes to your real shelf. Admins only; anyone else gets "page not found".
import LanguageToggle from "@/components/LanguageToggle";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/api/client";
import { ImagePlus, Send, RotateCcw, Mic, Square } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import PageNotFound from "@/lib/PageNotFound";
import { t } from "@/i18n";

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(",")[1]);
  r.onerror = reject;
  r.readAsDataURL(blob);
});

export default function AgentSim() {
  const { user } = useAuth();
  return user && user.role !== "admin" ? <PageNotFound /> : <Simulator />;
}

function Simulator() {
  const [messages, setMessages] = useState([
    { from: "agent", text: t("Hi, I'm Dewey 🤓. Send me a photo of a few books, covers or backs, and I'll add them to your shelf.") },
  ]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(null);
  const fileRef = useRef(null);
  const recorderRef = useRef(null);
  const [recording, setRecording] = useState(false);
  const endRef = useRef(null);

  // In braces: scrollIntoView returns a promise in newer Chrome, which React would take for a cleanup.
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);
  // Each preview URL is its own site, so a shelf.is sign-in doesn't carry over.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);

  // Pick the conversation back up after a refresh. If the last message is still
  // being read, keep checking until the reply lands.
  useEffect(() => {
    if (!signedIn) return;
    let stop = false;
    let timer;
    async function load(tries = 0) {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/agent/sim", { headers: { Authorization: `Bearer ${data.session?.access_token || ""}` } });
      const body = await res.json().catch(() => ({}));
      if (stop || !body.log?.length) return;
      setMessages(body.log);
      const last = body.log[body.log.length - 1];
      const waiting = last.from === "me" && Date.now() - new Date(last.at).getTime() < 150000;
      setBusy(waiting);
      if (waiting && tries < 40) timer = setTimeout(() => load(tries + 1), 4000);
    }
    load();
    return () => { stop = true; clearTimeout(timer); };
  }, [signedIn]);

  if (signedIn === false) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-muted-foreground">{t("Sign in on this site to try the texting agent.")}</p>
        <Link to="/login?next=/agent-sim" className="underline">{t("Sign in")}</Link>
      </div>
    );
  }

  async function send(payload, bubble) {
    if (bubble) setMessages((m) => [...m, bubble]);
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 150000);
      const res = await fetch("/api/agent/sim", {
        signal: ctrl.signal,
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}` },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      clearTimeout(timer);
      if (res.status === 401) setSignedIn(false);
      const replies = res.ok && body.replies ? body.replies : [t("Error: {error}", { error: body.error || (res.status === 504 ? t("it took too long, try again") : res.status) })];
      setMessages((m) => [...m, ...replies.map((r) => (typeof r === "string" ? { from: "agent", text: r } : { from: "agent", text: r.text, image: r.image, buttons: r.buttons }))]);
    } catch (e) {
      const msg = e.name === "AbortError" ? t("No reply after 2.5 minutes. Try again.") : e.message;
      setMessages((m) => [...m, { from: "agent", text: t("Error: {msg}", { msg }) }]);
    } finally {
      setBusy(false);
    }
  }

  // Photos go up at full resolution (barcodes need every pixel), so upload them to
  // storage first; the server reads the photo, then deletes it. HEIC is fine.
  async function onPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const preview = URL.createObjectURL(file);
    setMessages((m) => [...m, { from: "me", text, image: preview }]);
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `uploads/${data.session.user.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("covers").upload(path, file, { contentType: file.type || "image/jpeg" });
      if (error) throw error;
      await send({ text, image_path: path }, null);
    } catch (err) {
      setMessages((m) => [...m, { from: "agent", text: t("Error: {message}", { message: err.message }) }]);
      setBusy(false);
    }
    setText("");
  }

  async function toggleRecording() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks = [];
      rec.ondataavailable = (ev) => chunks.push(ev.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        send({ audio: { data: await toBase64(blob), mediaType: blob.type } }, { from: "me", text: t("🎤 Voice note") });
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch (err) {
      setMessages((m) => [...m, { from: "agent", text: t("Microphone unavailable: {message}", { message: err.message }) }]);
    }
  }

  function onSend(e) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    send({ text }, { from: "me", text });
    setText("");
  }

  return (
    <div className="min-h-[100dvh] bg-muted/30 flex justify-center">
      <div className="w-full max-w-md flex flex-col bg-background border-x border-border min-h-[100dvh]">
        <header className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-muted flex items-center justify-center text-xl" aria-hidden>🤓</div>
            <div>
              <div className="font-medium">{t("Dewey")}</div>
              <div className="text-xs text-muted-foreground">{t("Shelf librarian · prototype")}</div>
            </div>
          </div>
          <LanguageToggle className="ms-auto" />
          <button
            onClick={() => send({ reset: true }, { from: "me", text: "(reset)" })}
            className="text-muted-foreground hover:text-foreground p-2"
            title={t("Clear pending confirmations")}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-2">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${
                  m.from === "me" ? "bg-primary text-primary-foreground rounded-ee-sm" : "bg-muted rounded-es-sm"
                }`}
              >
                {m.image && (
                  <img src={m.image} alt={t("Photo")} className="rounded-lg mb-1 max-h-64" onError={(e) => { e.currentTarget.replaceWith(document.createTextNode(t("📷 Photo"))); }} />
                )}
                {m.text}
                {m.buttons?.length > 0 && (
                  <div className="mt-2 -mx-1 flex flex-col gap-1">
                    {m.buttons.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        disabled={busy}
                        onClick={() => send({ text: b.title, payload: b.id }, { from: "me", text: b.title })}
                        className="rounded-xl bg-background text-primary font-medium py-1.5 px-3 text-sm disabled:opacity-50"
                      >
                        {b.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && <div className="text-xs text-muted-foreground px-2">{recording ? t("Recording…") : <Elapsed />}</div>}
          <div ref={endRef} />
        </div>

        <form onSubmit={onSend} className="flex items-center gap-2 p-3 border-t border-border">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="p-2 text-muted-foreground hover:text-foreground">
            <ImagePlus className="w-5 h-5" />
          </button>
          <input ref={fileRef} type="file" accept="image/*,.heic,.heif" className="hidden" onChange={onPhoto} />
          <button type="button" onClick={toggleRecording} disabled={busy && !recording} className={`p-2 ${recording ? "text-red-500" : "text-muted-foreground hover:text-foreground"}`} title={recording ? t("Stop and send") : t("Record a voice note")}>
            {recording ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("Text message")}
            className="flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm outline-none"
          />
          <button type="submit" disabled={busy || !text.trim()} className="p-2 text-primary disabled:opacity-40">
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
}

// "Dewey is reading… 12s": photos take a while, so show that it's still working.
function Elapsed() {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return t(secs > 10 ? "Dewey is reading… {secs}s (photos can take up to a minute)" : "Dewey is reading… {secs}s", { secs });
}
