// How the printed stickers and the bookcase sign look: one HTML page each, in millimetres, with
// 3 mm of bleed around the cut line. scripts/stickers/make.mjs turns them into PDFs.
import qrcode from 'qrcode-generator';

export const BLEED = 3;
export const STICKER = { w: 80, h: 50 };
export const SIGN = { w: 105, h: 148 }; // A6, a laminated card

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
.text h1{font-weight:700;font-size:5.8mm;line-height:1.05;text-align:right;white-space:nowrap}
.text h2{font-weight:500;font-size:2.85mm;line-height:1.1;margin-top:1.5mm;white-space:nowrap;text-align:right;color:${MARIGOLD}}
.text p{line-height:1.25;text-align:right;white-space:nowrap}
.text p.he{font-size:2.5mm;margin-top:2.1mm}
.text p.en{font-size:2.1mm;margin-top:.4mm;opacity:.88}
.text p.he.sm{font-size:2.05mm;margin-top:1.6mm;opacity:.88}
.text p.en.sm{font-size:1.85mm}
.brand{position:absolute;right:${BLEED + 4.5}mm;bottom:${BLEED + 3.4}mm;display:flex;align-items:center;gap:.6mm;font:600 4mm/1 "Source Serif 4",serif;direction:ltr}
.mark{width:6mm;height:6mm}`;

export const sticker = (url) => `<div class="sheet">
<div class="panel">${qr(url)}<div class="code">${url.replace('https://', '')}</div><div class="scan he sans">סרקו אותי · Scan me</div></div>
<div class="text">
<h1 class="he">ספר ציבורי,<br>חינם לכולם</h1>
<h2 class="en">This is a free public book</h2>
<p class="he sans">עזרו לו להמשיך לעבור מיד ליד.</p>
<p class="en sans">Help keep it in circulation.</p>
<p class="he sans sm">לקחתם אותו או העברתם הלאה? סרקו.</p>
<p class="en sans sm">Scan when you take it or pass it on.</p>
</div>
<div class="brand">${logo}Shelf</div>
</div>`;

const signCss = `
.sheet{text-align:center;padding:${BLEED + 7}mm ${BLEED + 7}mm}
h1{font-weight:700;font-size:11.6mm;line-height:1;text-wrap:balance}
h2{font-weight:500;font-size:6.5mm;line-height:1.1;margin-top:3mm;color:${MARIGOLD}}
.panel{width:55mm;margin:4.5mm auto 0;border-radius:3mm;padding:.6mm .6mm 2.8mm}
.code{font:600 4mm/1 Inter,sans-serif}
p.he{font-size:4.5mm;line-height:1.3;margin-top:4mm;text-wrap:balance}
p.en{font-size:3.4mm;line-height:1.3;margin-top:1mm;opacity:.9;white-space:nowrap}
.brand{position:absolute;left:0;right:0;bottom:${BLEED + 5.5}mm;display:flex;justify-content:center;align-items:center;gap:.8mm;font:600 5.2mm/1 "Source Serif 4",serif}
.mark{width:8mm;height:8mm}`;

export const sign = (url) => page(SIGN, signCss, `<div class="sheet">
<h1 class="he">יש עוד ספריות רחוב בסביבה</h1>
<h2 class="en">Find more street bookcases</h2>
<div class="panel">${qr(url)}<div class="code">${url.replace('https://', '')}</div></div>
<p class="he sans">סרקו וראו במפה איפה עוד אפשר לקחת ספר, ואיפה להשאיר אחד.</p>
<p class="en sans">Scan for a map of places to take a book, or leave one.</p>
<div class="brand">${logo}Shelf</div>
</div>`);

export const stickers = (urls) => page(STICKER, stickerCss, urls.map(sticker).join('\n'));

// "This book belongs to:", for books people own. The line is for writing a name on.
const homeCss = stickerCss + `
.sheet{background:#f7f0e0;color:${GREEN}}
.panel{border:.35mm solid ${GREEN}}
.text{width:37.5mm}
.text h1{font-size:5.7mm}
.text h2{color:#b5502f;font-size:3.3mm;margin-top:1mm}
.line{position:absolute;right:${BLEED + 4.5}mm;width:37.5mm;top:${BLEED + 25.6}mm;border-bottom:.3mm solid ${GREEN}}
.ask{position:absolute;right:${BLEED + 4.5}mm;width:37.5mm;top:${BLEED + 27.2}mm;text-align:right;white-space:nowrap}
.ask .he{font-size:2.35mm;line-height:1.25}
.ask .en{font-size:1.9mm;line-height:1.25;margin-top:.2mm;opacity:.85}
.ask .en+.he{margin-top:1.3mm}
.brand{bottom:${BLEED + 2.6}mm;font-size:3.4mm}
.mark{width:4.6mm;height:4.6mm}`;

export const homeSticker = (url) => `<div class="sheet">
<div class="panel">${qr(url)}<div class="code">${url.replace('https://', '')}</div><div class="scan he sans">סרקו אותי · Scan me</div></div>
<div class="text"><h1 class="he">הספר הזה שייך ל:</h1><h2 class="en">This book belongs to:</h2></div>
<div class="line"></div>
<div class="ask">
<p class="he sans">שאלתם אותו? סרקו כדי להחזיר.</p>
<p class="en sans">Borrowed it? Scan to return it.</p>
<p class="he sans">מצאתם ברחוב? סרקו, אולי הוא חופשי.</p>
<p class="en sans">Found outside? Scan to see if it's free.</p>
</div>
<div class="brand">${logo.replaceAll(CREAM, GREEN)}Shelf</div>
</div>`;

export const homeStickers = (urls) => page(STICKER, homeCss, urls.map(homeSticker).join('\n'));
