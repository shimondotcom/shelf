import { useMemo } from "react";
import qrcode from "qrcode-generator";

// A QR code drawn in the browser, for links that shouldn't be sent to a QR service.
export default function QrCode({ value, label, className }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    const n = qr.getModuleCount();
    let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { size: n, path: d };
  }, [value]);
  return (
    <svg viewBox={`-3 -3 ${size + 6} ${size + 6}`} role="img" aria-label={label} shapeRendering="crispEdges" className={className}>
      <rect x="-3" y="-3" width={size + 6} height={size + 6} fill="#fff" />
      <path fill="#1c1917" d={path} />
    </svg>
  );
}
