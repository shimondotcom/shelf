import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { t } from "@/i18n";

// iPhones can't read codes by themselves, so they get the reader the server uses.
async function makeReader() {
  const formats = ["qr_code", "ean_13"];
  if ("BarcodeDetector" in window) {
    const can = await window.BarcodeDetector.getSupportedFormats().catch(() => []);
    if (formats.every((f) => can.includes(f))) {
      const detector = new window.BarcodeDetector({ formats });
      return async (video) => (await detector.detect(video)).map((c) => c.rawValue);
    }
  }
  const [{ prepareZXingModule, readBarcodes }, { default: wasm }] = await Promise.all([
    import("zxing-wasm/reader"), import("zxing-wasm/reader/zxing_reader.wasm?url"),
  ]);
  await prepareZXingModule({ overrides: { locateFile: () => wasm }, fireImmediately: true });
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    const scale = Math.min(1, 1280 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const found = await readBarcodes(ctx.getImageData(0, 0, canvas.width, canvas.height), { formats: ["QRCode", "EAN13"], maxNumberOfSymbols: 4 });
    return found.filter((c) => c.isValid !== false).map((c) => c.text);
  };
}

const EVERY = 120; // ms
const AGAIN = 2500; // the same code, still in front of the camera

// A camera that stays on and hands over every code it reads, one after the other.
export default function LiveScanner({ onScan }) {
  const video = useRef(null);
  const handler = useRef(onScan);
  handler.current = onScan;
  const [state, setState] = useState("starting"); // on, denied, failed

  useEffect(() => {
    let stopped = false, stream, timer;
    const seen = new Map();
    (async () => {
      try {
        const [media, read] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } }),
          makeReader(),
        ]);
        stream = media;
        if (stopped) { stream.getTracks().forEach((track) => track.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        setState("on");
        const look = async () => {
          if (stopped) return;
          const texts = video.current?.readyState >= 2 && !document.hidden ? await read(video.current).catch(() => []) : [];
          for (const text of texts) {
            const last = seen.get(text) || 0;
            seen.set(text, Date.now());
            if (!stopped && Date.now() - last > AGAIN) handler.current(text);
          }
          timer = setTimeout(look, EVERY);
        };
        look();
      } catch (e) {
        console.error("scanner", e);
        if (!stopped) setState(e?.name === "NotAllowedError" ? "denied" : "failed");
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <div className="relative h-[38dvh] rounded-2xl overflow-hidden bg-black text-white">
      <video ref={video} autoPlay muted playsInline className="w-full h-full object-cover" />
      {state === "on" && <div className="absolute inset-0 m-auto w-56 h-36 border-2 border-white/70 rounded-xl pointer-events-none" />}
      {state !== "on" && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm">
          {state === "starting" ? <Loader2 className="w-7 h-7 animate-spin" />
            : state === "denied" ? t("Camera access denied. Please allow camera access and try again.")
              : t("The camera didn't start. Close other apps that use it and open this page again.")}
        </div>
      )}
    </div>
  );
}
