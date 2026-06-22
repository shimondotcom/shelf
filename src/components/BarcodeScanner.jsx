import { useEffect, useRef, useState } from "react";
import { X, Loader2 } from "lucide-react";

export default function BarcodeScanner({ onScanned, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const readerRef = useRef(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stopped = false;

    const start = async () => {
      try {
        // Try native BarcodeDetector first (Chrome/Edge)
        if ("BarcodeDetector" in window) {
          const detector = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
          streamRef.current = stream;
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setLoading(false);

          const scan = async () => {
            if (stopped) return;
            if (videoRef.current?.readyState >= 2) {
              const barcodes = await detector.detect(videoRef.current).catch(() => []);
              if (barcodes.length > 0) { onScanned(barcodes[0].rawValue); return; }
            }
            requestAnimationFrame(scan);
          };
          requestAnimationFrame(scan);
          return;
        }

        // Fallback: ZXing via ESM (works on Firefox & Safari)
        const { BrowserMultiFormatReader } = await import("https://esm.sh/@zxing/browser@0.1.5");
        if (stopped) return;

        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        streamRef.current = stream;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setLoading(false);

        const reader = new BrowserMultiFormatReader();
        readerRef.current = reader;

        reader.decodeFromVideoElement(videoRef.current, (result) => {
          if (stopped || !result) return;
          onScanned(result.getText());
        });
      } catch (e) {
        if (!stopped) setError(e.name === "NotAllowedError"
          ? "Camera access denied. Please allow camera access and try again."
          : "Could not start camera. Please type the ISBN manually.");
        setLoading(false);
      }
    };

    start();

    return () => {
      stopped = true;
      readerRef.current?.reset?.();
      streamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, []);

  return (
    <div className="fixed inset-0 bg-black/80 z-[60] flex flex-col items-center justify-center p-4">
      <div className="relative w-full max-w-sm bg-black rounded-2xl overflow-hidden">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 z-10 bg-black/60 rounded-full p-1.5 text-white"
        >
          <X className="w-5 h-5" />
        </button>

        {error ? (
          <div className="flex items-center justify-center h-48 text-white text-sm px-6 text-center py-8">{error}</div>
        ) : (
          <>
            {loading && (
              <div className="flex items-center justify-center h-48">
                <Loader2 className="w-8 h-8 text-white animate-spin" />
              </div>
            )}
            <video ref={videoRef} className={`w-full ${loading ? "hidden" : ""}`} autoPlay muted playsInline />
            {!loading && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-56 h-32 border-2 border-white/70 rounded-lg" />
              </div>
            )}
          </>
        )}

        <p className="text-white/70 text-xs text-center py-3">
          {error ? "Close and type the ISBN instead" : "Point the barcode at the camera"}
        </p>
      </div>
    </div>
  );
}