import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";

export default function BarcodeScanner({ onScanned, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const animFrameRef = useRef(null);
  const [error, setError] = useState(null);
  const [detecting, setDetecting] = useState(false);

  useEffect(() => {
    let detector;

    const start = async () => {
      // Check for BarcodeDetector support
      if (!("BarcodeDetector" in window)) {
        setError("Barcode scanning is not supported on this browser. Please type the ISBN manually.");
        return;
      }

      try {
        detector = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" }
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setDetecting(true);

        const scan = async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) {
            animFrameRef.current = requestAnimationFrame(scan);
            return;
          }
          const barcodes = await detector.detect(videoRef.current).catch(() => []);
          if (barcodes.length > 0) {
            onScanned(barcodes[0].rawValue);
            return; // stop scanning after first hit
          }
          animFrameRef.current = requestAnimationFrame(scan);
        };

        animFrameRef.current = requestAnimationFrame(scan);
      } catch (e) {
        setError("Camera access denied or not available. Please type the ISBN manually.");
      }
    };

    start();

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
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
            <video ref={videoRef} className="w-full" autoPlay muted playsInline />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-56 h-32 border-2 border-white/70 rounded-lg" />
            </div>
          </>
        )}

        <p className="text-white/70 text-xs text-center py-3">Point the barcode at the camera</p>
      </div>
    </div>
  );
}