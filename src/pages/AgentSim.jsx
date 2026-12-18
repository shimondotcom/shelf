// /agent-sim — try the texting agent without a phone number. Looks like a message
// thread; sends to /api/agent/sim, which runs the same conversation as the Twilio
// webhook and writes to your real shelf. Admins only.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/api/base44Client";
import { ImagePlus, Send, RotateCcw } from "lucide-react";

const MAX_SIDE = 1600;

function resize(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      URL.revokeObjectURL(img.src);
      resolve(dataUrl);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export default function AgentSim() {
  const [messages, setMessages] = useState([
    { from: "agent", text: "Text me a photo of your books, spines facing out, and I'll add them to your shelf." },
  ]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(null);
  const fileRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [messages, busy]);
  // Each preview URL is its own site, so a shelf.is sign-in doesn't carry over.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);

  if (signedIn === false) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-muted-foreground">Sign in on this site to try the texting agent.</p>
        <Link to="/login?next=/agent-sim" className="underline">Sign in</Link>
      </div>
    );
  }

  async function send(payload, bubble) {
    setMessages((m) => [...m, bubble]);
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/agent/sim", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}` },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401) setSignedIn(false);
      const replies = res.ok ? body.replies : [`Error: ${body.error || res.status}`];
      setMessages((m) => [...m, ...replies.map((r) => ({ from: "agent", text: r }))]);
    } catch (e) {
      setMessages((m) => [...m, { from: "agent", text: `Error: ${e.message}` }]);
    } finally {
      setBusy(false);
    }
  }

  async function onPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const dataUrl = await resize(file);
    const [, mediaType, b64] = dataUrl.match(/^data:([^;]+);base64,(.*)$/);
    send({ text, image: { data: b64, mediaType } }, { from: "me", text, image: dataUrl });
    setText("");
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
          <div>
            <div className="font-medium">Shelf</div>
            <div className="text-xs text-muted-foreground">Texting prototype</div>
          </div>
          <button
            onClick={() => send({ reset: true }, { from: "me", text: "(reset)" })}
            className="text-muted-foreground hover:text-foreground p-2"
            title="Clear pending confirmations"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-2">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.from === "me" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${
                  m.from === "me" ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-muted rounded-bl-sm"
                }`}
              >
                {m.image && <img src={m.image} alt="" className="rounded-lg mb-1 max-h-64" />}
                {m.text}
              </div>
            </div>
          ))}
          {busy && <div className="text-xs text-muted-foreground px-2">Shelf is typing…</div>}
          <div ref={endRef} />
        </div>

        <form onSubmit={onSend} className="flex items-center gap-2 p-3 border-t border-border">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="p-2 text-muted-foreground hover:text-foreground">
            <ImagePlus className="w-5 h-5" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPhoto} />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Text message"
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
