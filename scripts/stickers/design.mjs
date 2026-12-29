// How the printed stickers and the bookcase sign look: one HTML page each, in millimetres, with
// 3 mm of bleed around the cut line. scripts/stickers/make.mjs turns them into PDFs.
import qrcode from 'qrcode-generator';

export const BLEED = 3;
export const STICKER = { w: 80, h: 50 };
export const SIGN = { w: 148, h: 210 }; // A5

const GREEN = '#1f4c38';
const CREAM = '#f7f3ea';
const MARIGOLD = '#e3a13b';
const CLAY = '#d05f39';

const FONTS = 'https://fonts.googleapis.com/css2?family=Frank+Ruhl+Libre:wght@500;700&family=Heebo:wght@400;500;600&family=Inter:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,500;8..60,600&display=block';

// Capitals only: a QR code stores them in fewer squares, so each square prints bigger.
export function qr(url, level = 'Q') {
  const code = qrcode(0, level);
  code.addData(url.toUpperCase(), 'Alphanumeric');
  code.make();
  const n = code.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  // Four empty squares all round, as the QR standard asks.
  return `<svg viewBox="-4 -4 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><path d="${d}" fill="#14231c"/></svg>`;
}

export const logo = `<svg class="mark" viewBox="0 0 32 32"><rect x="7" y="8" width="4" height="15" rx="1" fill="${MARIGOLD}"/><rect x="12" y="6" width="4" height="17" rx="1" fill="${CREAM}"/><rect x="17" y="9" width="4" height="14" rx="1" fill="${CLAY}"/><rect x="21.2" y="8.4" width="4" height="15" rx="1" fill="${CREAM}" opacity=".75" transform="rotate(14 23.2 23)"/><rect x="5.5" y="23" width="21" height="2.2" rx="1.1" fill="${CREAM}"/></svg>`;

export const page = ({ w, h }, css, body) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>
@page{size:${w + 2 * BLEED}mm ${h + 2 * BLEED}mm;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.sheet{position:relative;width:${w + 2 * BLEED}mm;height:${h + 2 * BLEED}mm;overflow:hidden;background:${GREEN};color:${CREAM};break-after:page}
.sheet:last-child{break-after:auto}
.he{direction:rtl;font-family:"Frank Ruhl Libre",serif}
.en{direction:ltr;font-family:"Source Serif 4",serif}
.sans.he{font-family:Heebo,sans-serif}.sans.en{font-family:Inter,sans-serif}
.panel{background:#fff;color:#14231c}
.panel svg{display:block;width:100%}
${css}</style></head><body>${body}</body></html>`;

export const stickerCss = `
.panel{position:absolute;left:${BLEED + 4}mm;top:${BLEED + 4}mm;width:31mm;height:42mm;border-radius:2mm;padding:.8mm .8mm 0;text-align:center}
.code{font:600 2.05mm/1 Inter,sans-serif;margin-top:.9mm}
.scan{font:500 2.5mm/1.2 Heebo,sans-serif;margin-top:1.1mm}
.text{position:absolute;right:${BLEED + 4.5}mm;top:${BLEED + 5}mm;width:37mm}
.text h1{font-weight:700;font-size:6.1mm;line-height:1.05;text-align:right}
.text h2{font-weight:500;font-size:2.82mm;line-height:1.1;margin-top:1.8mm;white-space:nowrap;text-align:right;color:${MARIGOLD}}
.text p.he{font-size:2.6mm;line-height:1.35;margin-top:3mm;text-align:right}
.text p.en{font-size:2.15mm;line-height:1.35;margin-top:.9mm;text-align:right;opacity:.88;text-wrap:balance}
.brand{position:absolute;right:${BLEED + 4.5}mm;bottom:${BLEED + 3.4}mm;display:flex;align-items:center;gap:.6mm;font:600 4mm/1 "Source Serif 4",serif;direction:ltr}
.mark{width:6mm;height:6mm}`;

export const sticker = (url) => `<div class="sheet">
<div class="panel">${qr(url)}<div class="code">${url.replace('https://', '')}</div><div class="scan he sans">סרקו אותי · Scan me</div></div>
<div class="text">
<h1 class="he">איפה הספר הזה כבר היה?</h1>
<h2 class="en">Where has this book been?</h2>
<p class="he sans">הספר הזה בחינם. קחו אותו הביתה, קראו והעבירו הלאה.</p>
<p class="en sans">This book is free. Take it home, read it, pass it on.</p>
</div>
<div class="brand">${logo}Shelf</div>
</div>`;

const signCss = `
.sheet{text-align:center;padding:${BLEED + 12}mm ${BLEED + 11}mm}
h1{font-weight:700;font-size:16mm;line-height:1;text-wrap:balance}
h2{font-weight:500;font-size:8.6mm;line-height:1.1;margin-top:4mm;color:${MARIGOLD}}
.panel{width:82mm;margin:8mm auto 0;border-radius:4mm;padding:1mm 1mm 4mm}
.code{font:600 5mm/1 Inter,sans-serif}
p.he{font-size:5.6mm;line-height:1.35;margin-top:7mm;text-wrap:balance}
p.en{font-size:4.4mm;line-height:1.35;margin-top:1.6mm;opacity:.88}
.brand{position:absolute;left:0;right:0;bottom:${BLEED + 9}mm;display:flex;justify-content:center;align-items:center;gap:1mm;font:600 7mm/1 "Source Serif 4",serif}
.mark{width:11mm;height:11mm}`;

export const sign = (url) => page(SIGN, signCss, `<div class="sheet">
<h1 class="he">יש עוד ספריות רחוב בסביבה</h1>
<h2 class="en">Find more street bookcases</h2>
<div class="panel">${qr(url)}<div class="code">${url.replace('https://', '')}</div></div>
<p class="he sans">סרקו וראו במפה איפה עוד אפשר לקחת ספר, ואיפה להשאיר אחד.</p>
<p class="en sans">Scan for a map of places to take a book, or leave one.</p>
<div class="brand">${logo}Shelf</div>
</div>`);

export const stickers = (urls) => page(STICKER, stickerCss, urls.map(sticker).join('\n'));
