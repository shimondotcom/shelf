// Shared layout + components for every Shelf email.
//
// All emails go through renderEmail(), which produces a table-based, inline-styled
// document (Gmail / Outlook / Apple Mail safe) in the Shelf identity: paper
// background, white card, serif headings, "library green" buttons.
//
// The footer contains a <!--shelf:footer--> marker; appendUnsubscribeLink()
// (emailUnsubscribe.ts) swaps it for the unsubscribe / settings links.
//
// Everything here is plain string building with no runtime dependencies, so it
// also runs in the browser (the admin email-template editor imports it).
//
// Helpers whose words or direction depend on the language take a trailing `lang`
// ("en", "he"…). Emails get them with it filled in from emailKit() in emailLanguage.ts.
import { isRtl, translator } from "./emailText.ts";

export const COLORS = {
  paper: "#F6F1E7",
  card: "#FFFFFF",
  border: "#E8DFCF",
  ink: "#1F1A14",
  muted: "#6B6257",
  green: "#1F4D3A",
  brass: "#E3A33B",
  tint: "#E6EFE8",
  sage: "#8FB09B",
};

export const FONT_SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
export const FONT_SERIF = "Georgia,'Times New Roman',Times,serif";

export const FOOTER_MARKER = "<!--shelf:footer-->";

const C = COLORS;

// Where a line starts and ends: Hebrew and Arabic emails run right to left.
const sides = (lang) => (isRtl(lang) ? { start: "right", end: "left" } : { start: "left", end: "right" });

function envAppUrl() {
  try {
    // deno-lint-ignore no-explicit-any
    const D = (globalThis as any).Deno;
    return (D && D.env && D.env.get("APP_URL")) || "https://shelf.is";
  } catch {
    return "https://shelf.is";
  }
}

// Escapes text for safe use in HTML text and attribute values.
export function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Escapes a URL for an href/src attribute (keeps it otherwise untouched).
export function escUrl(url) {
  if (url === null || url === undefined) return "";
  return String(url).replace(/&(?!amp;)/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "%3C").replace(/>/g, "%3E");
}

// ---------------------------------------------------------------------------
// Small building blocks. All return HTML strings. Arguments named *Html are
// inserted as-is; everything else is escaped.
// ---------------------------------------------------------------------------

// A body paragraph. `html` is inserted as-is (escape dynamic values with esc()).
export function paragraph(html, opts: { muted?: boolean; small?: boolean; align?: string; margin?: string } = {}) {
  const size = opts.small ? "14px" : "16px";
  const color = opts.muted ? C.muted : C.ink;
  const align = opts.align ? `text-align:${opts.align};` : "";
  return `<p style="margin:${opts.margin || "0 0 16px"};font-family:${FONT_SANS};font-size:${size};line-height:1.6;color:${color};${align}">${html}</p>`;
}
export const p = paragraph;

// What to call someone in a greeting: their first name, or nothing when their "name" is an
// email address. "Dr. Levi" stays whole.
export function firstName(name) {
  const full = String(name || "").trim();
  if (full.includes("@")) return "";
  const first = full.split(/\s+/)[0];
  return first.endsWith(".") ? full : first;
}

export function greeting(name, lang = "en") {
  const { t } = translator(lang);
  return paragraph(t("Hi {name},", { name: esc(firstName(name) || t("there")) }));
}

// Bold inline text (escaped).
export function strong(text) {
  return `<strong style="color:${C.ink};font-weight:700;">${esc(text)}</strong>`;
}

// Inline text link.
export function link(label, url) {
  return `<a href="${escUrl(url)}" target="_blank" style="color:${C.green};font-weight:600;text-decoration:underline;">${esc(label)}</a>`;
}

// Sign-off line, e.g. "Happy reading!" + "The Shelf team".
export function signoff(line = "Happy reading!", lang = "en") {
  return `<p style="margin:24px 0 0;font-family:${FONT_SANS};font-size:16px;line-height:1.6;color:${C.ink};">${esc(line)}<br><span style="color:${C.muted};">${translator(lang).t("The Shelf team")}</span></p>`;
}

// Bulletproof button. variant: "primary" (green), "secondary" (outlined), "brass".
export function button(label, url, variant: string = "primary", opts: { align?: string; margin?: string } = {}) {
  const styles = {
    primary: { bg: C.green, fg: "#FFFFFF", border: C.green },
    secondary: { bg: "#FFFFFF", fg: C.green, border: C.green },
    brass: { bg: C.brass, fg: C.ink, border: C.brass },
  }[variant] || { bg: C.green, fg: "#FFFFFF", border: C.green };
  const align = opts.align || "left";
  const tableAlign = align === "center" ? ` align="center"` : "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"${tableAlign} style="margin:${opts.margin || "8px 0"};border-collapse:separate;">
  <tr>
    <td align="center" bgcolor="${styles.bg}" style="border-radius:10px;background:${styles.bg};border:2px solid ${styles.border};mso-padding-alt:14px 28px;">
      <a href="${escUrl(url)}" target="_blank" style="display:inline-block;padding:12px 26px;font-family:${FONT_SANS};font-size:16px;line-height:1.3;font-weight:700;color:${styles.fg};text-decoration:none;border-radius:10px;">${esc(label)}</a>
    </td>
  </tr>
</table>`;
}

// A row of one or two buttons (primary + optional secondary). Stacks on narrow screens
// naturally because each button is its own inline table.
export function buttons(primary?: { label: string; url: string } | null, secondary?: { label: string; url: string } | null, align: string = "left") {
  if (!primary && !secondary) return "";
  const opts = align === "center" ? { align, margin: "0 auto 12px" } : { margin: "0 0 12px" };
  let html = `<div style="margin:28px 0 4px;">`;
  if (primary) html += button(primary.label, primary.url, "primary", opts);
  if (secondary) html += button(secondary.label, secondary.url, "secondary", opts);
  return html + `</div>`;
}

// Placeholder "book" (spine block) used when there's no cover image.
function coverPlaceholder(width, height) {
  const padTop = Math.round(height * 0.16);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${width}" style="width:${width}px;border-collapse:separate;">
  <tr><td height="${height - padTop}" bgcolor="${C.green}" style="height:${height - padTop}px;background:${C.green};border-radius:4px;vertical-align:top;padding:${padTop}px 0 0;">
    <div style="height:3px;line-height:3px;font-size:0;background:${C.brass};margin:0 ${Math.round(width * 0.18)}px;">&nbsp;</div>
    <div style="height:2px;line-height:2px;font-size:0;background:${C.brass};margin:4px ${Math.round(width * 0.18)}px 0;opacity:0.6;">&nbsp;</div>
  </td></tr>
</table>`;
}

function coverImg(src, alt, width, height) {
  return `<img src="${escUrl(src)}" alt="${esc(alt || "")}" width="${width}" height="${height}" style="display:block;width:${width}px;height:${height}px;object-fit:cover;border-radius:4px;border:1px solid ${C.border};">`;
}

function isAbsoluteUrl(u) {
  return typeof u === "string" && /^https?:\/\//i.test(u);
}

// "Book card": cover (if any) + title + author (+ optional meta lines) in a tinted box.
// metaHtml: array of HTML strings shown under the author.
export function bookCard(book: { title?: string; author?: string; cover?: string; url?: string; metaHtml?: string[]; label?: string }, lang = "en") {
  const { t, asIs } = translator(lang);
  const cover = isAbsoluteUrl(book.cover) ? coverImg(book.cover, book.title, 64, 96) : coverPlaceholder(64, 96);
  const coverCell = book.url ? `<a href="${escUrl(book.url)}" target="_blank" style="text-decoration:none;">${cover}</a>` : cover;
  const title = book.url
    ? `<a href="${escUrl(book.url)}" target="_blank" style="color:${C.ink};text-decoration:none;">${asIs(esc(book.title || t("Untitled")))}</a>`
    : asIs(esc(book.title || t("Untitled")));
  const meta = (book.metaHtml || []).filter(Boolean)
    .map((m) => `<div style="margin-top:6px;font-family:${FONT_SANS};font-size:14px;line-height:1.5;color:${C.ink};">${m}</div>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;border-collapse:separate;">
  <tr><td bgcolor="${C.tint}" style="background:${C.tint};border-radius:12px;padding:16px;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
      <td width="64" valign="top" style="width:64px;vertical-align:top;padding-${sides(lang).end}:16px;">${coverCell}</td>
      <td valign="middle" style="vertical-align:middle;">
        ${book.label ? `<div style="font-family:${FONT_SANS};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.green};margin-bottom:4px;">${esc(book.label)}</div>` : ""}
        <div style="font-family:${FONT_SERIF};font-size:18px;line-height:1.3;font-weight:700;color:${C.ink};">${title}</div>
        ${book.author ? `<div style="margin-top:2px;font-family:${FONT_SANS};font-size:14px;line-height:1.4;color:${C.muted};">${t("by {author}", { author: esc(book.author) })}</div>` : ""}
        ${meta}
      </td>
    </tr></table>
  </td></tr>
</table>`;
}

// Label / value rows (e.g. loan details). rows: [label, valueHtml][]
export function details(rows: Array<[string, string]>) {
  const tr = rows.filter((r) => r && r[1]).map(([label, valueHtml]) => `<tr>
    <td valign="top" style="padding:6px 0;font-family:${FONT_SANS};font-size:13px;line-height:1.5;color:${C.muted};white-space:nowrap;vertical-align:top;">${esc(label)}</td>
    <td width="12" style="width:12px;">&nbsp;</td>
    <td valign="top" style="padding:6px 0;font-family:${FONT_SANS};font-size:15px;line-height:1.5;color:${C.ink};font-weight:600;vertical-align:top;">${valueHtml}</td>
  </tr>`).join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">${tr}</table>`;
}

// Tinted callout box. tone: "paper" | "green" | "brass".
export function callout(html, tone: string = "paper") {
  const bg = { paper: C.paper, green: C.tint, brass: "#FBF1DD" }[tone] || C.paper;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;border-collapse:separate;">
  <tr><td bgcolor="${bg}" style="background:${bg};border-radius:12px;padding:16px 18px;font-family:${FONT_SANS};font-size:15px;line-height:1.6;color:${C.ink};">${html}</td></tr>
</table>`;
}

// A quoted personal note (e.g. the lender's message). `text` is escaped.
export function quote(text, attribution?: string, lang = "en") {
  const { asIs } = translator(lang);
  const { start } = sides(lang);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px;">
  <tr><td style="border-${start}:3px solid ${C.brass};padding:${start === "left" ? "4px 0 4px 16px" : "4px 16px 4px 0"};font-family:${FONT_SERIF};font-size:17px;line-height:1.55;font-style:italic;color:${C.ink};">
    ${asIs(`&ldquo;${esc(text)}&rdquo;`)}${attribution ? `<div style="margin-top:6px;font-family:${FONT_SANS};font-size:13px;font-style:normal;color:${C.muted};">— ${esc(attribution)}</div>` : ""}
  </td></tr>
</table>`;
}

// Small uppercase section title (for digests).
export function sectionTitle(text) {
  return `<div style="margin:32px 0 12px;padding-bottom:8px;border-bottom:1px solid ${C.border};font-family:${FONT_SANS};font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${C.green};">${esc(text)}</div>`;
}

// Secondary heading inside the body (serif).
export function subheading(html) {
  return `<h2 style="margin:24px 0 8px;font-family:${FONT_SERIF};font-size:20px;line-height:1.3;font-weight:700;color:${C.ink};">${html}</h2>`;
}

// Bulleted / numbered list. items are HTML strings.
export function list(items: string[], ordered = false, lang = "en") {
  const { start } = sides(lang);
  const tag = ordered ? "ol" : "ul";
  const lis = items.map((i) => `<li style="margin:0 0 8px;padding-${start}:4px;">${i}</li>`).join("");
  return `<${tag} style="margin:0 0 20px;padding-${start}:22px;font-family:${FONT_SANS};font-size:15px;line-height:1.6;color:${C.ink};">${lis}</${tag}>`;
}

// Stars for a 1–5 rating. The missing ones are outlines, which dark mode can't turn bright.
export function stars(rating) {
  const n = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  return `<div style="margin:4px 0 20px;font-size:28px;line-height:1;letter-spacing:4px;color:${C.brass};">${"★".repeat(n)}${"☆".repeat(5 - n)}</div>`;
}

// Thin divider.
export function divider() {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0;"><tr><td style="border-top:1px solid ${C.border};font-size:0;line-height:0;height:1px;">&nbsp;</td></tr></table>`;
}

// Grid of book covers (3 per row). books: { title, author, cover, url }[]
export function coverGrid(books: Array<{ title?: string; author?: string; cover?: string; url?: string }>, columns = 3) {
  const W = 88, H = 132;
  const pct = (100 / columns).toFixed(2);
  const cell = (b) => {
    const img = isAbsoluteUrl(b.cover) ? coverImg(b.cover, b.title, W, H) : coverPlaceholder(W, H);
    const inner = `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;"><tr><td align="center">${img}</td></tr></table>
      <div dir="auto" style="margin:8px auto 0;max-width:120px;font-family:${FONT_SANS};font-size:12px;line-height:1.35;font-weight:700;color:${C.ink};">${esc(b.title || "")}</div>
      ${b.author ? `<div style="margin:2px auto 0;max-width:120px;font-family:${FONT_SANS};font-size:11px;line-height:1.35;color:${C.muted};">${esc(b.author)}</div>` : ""}`;
    return `<td width="${pct}%" valign="top" align="center" style="width:${pct}%;padding:10px 4px;vertical-align:top;text-align:center;">${
      b.url ? `<a href="${escUrl(b.url)}" target="_blank" style="text-decoration:none;display:block;">${inner}</a>` : inner
    }</td>`;
  };
  const rows = [];
  for (let i = 0; i < books.length; i += columns) {
    const row = books.slice(i, i + columns);
    const fillers = Array(columns - row.length).fill(`<td width="${pct}%" style="width:${pct}%;"></td>`).join("");
    rows.push(`<tr>${row.map(cell).join("")}${fillers}</tr>`);
  }
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;table-layout:fixed;">${rows.join("")}</table>`;
}

// ---------------------------------------------------------------------------
// Header + full document
// ---------------------------------------------------------------------------

function spine(color, height) {
  return `<td valign="bottom" style="vertical-align:bottom;padding:0 2px 0 0;"><div style="width:6px;height:${height}px;line-height:${height}px;font-size:0;background:${color};border-radius:1px 1px 0 0;">&nbsp;</div></td>`;
}

function header(appUrl, lang) {
  // The logo keeps its left-to-right order in every language.
  return `<table role="presentation"${isRtl(lang) ? ` dir="ltr"` : ""} cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto;">
  <tr>
    <td valign="bottom" style="vertical-align:bottom;padding-right:10px;">
      <a href="${escUrl(appUrl)}" target="_blank" style="text-decoration:none;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-bottom:3px solid ${C.ink};">
        <tr>${spine(C.green, 24)}${spine(C.brass, 30)}${spine(C.sage, 20)}${spine(C.green, 27)}</tr>
      </table>
      </a>
    </td>
    <td valign="bottom" style="vertical-align:bottom;padding-bottom:1px;">
      <a href="${escUrl(appUrl)}" target="_blank" style="font-family:${FONT_SERIF};font-size:30px;line-height:30px;font-weight:700;color:${C.green};text-decoration:none;letter-spacing:-0.5px;">Shelf</a>
    </td>
  </tr>
</table>`;
}

export type RenderEmailOptions = {
  preheader?: string;     // inbox preview text (plain text)
  eyebrow?: string;       // small label above the heading (plain text)
  heading?: string;       // H1 (plain text)
  headingHtml?: string;   // H1 as HTML (overrides heading)
  bodyHtml?: string;      // main content
  cta?: { label: string; url: string } | null;
  secondaryCta?: { label: string; url: string } | null;
  ctaAlign?: "left" | "center"; // button alignment (default left)
  afterCtaHtml?: string;  // content after the buttons (e.g. a muted note)
  footerNote?: string;    // HTML line above the footer links ("You're receiving this because…")
  appUrl?: string;        // overrides APP_URL for header/footer links
  title?: string;         // <title>
  lang?: string;          // "en" by default; "he" and "ar" also lay the email out right to left
};

export function renderEmail(opts: RenderEmailOptions = {}) {
  const appUrl = opts.appUrl || envAppUrl();
  const lang = opts.lang || "en";
  const { start, end } = sides(lang);
  // Gmail drops the attributes of <html> and <body>, so the tables carry the direction too.
  const dir = isRtl(lang) ? ` dir="rtl"` : "";
  const headingInner = opts.headingHtml || esc(opts.heading || "");
  const pre = opts.preheader
    ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:${C.paper};">${esc(opts.preheader)}${"&#847;&zwnj;&nbsp;".repeat(60)}</div>`
    : "";
  const eyebrow = opts.eyebrow
    ? `<div style="margin:0 0 10px;font-family:${FONT_SANS};font-size:12px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${C.green};"><span style="display:inline-block;width:18px;height:3px;line-height:3px;font-size:0;background:${C.brass};vertical-align:middle;margin-${end}:8px;border-radius:2px;">&nbsp;</span>${esc(opts.eyebrow)}</div>`
    : "";
  const h1 = headingInner
    ? `<h1 class="sh-h1" style="margin:0 0 20px;font-family:${FONT_SERIF};font-size:28px;line-height:1.25;font-weight:700;color:${C.ink};letter-spacing:-0.3px;">${headingInner}</h1>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="${lang}"${dir} xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(opts.title || opts.heading || "Shelf")}</title>
<style>
  @media (max-width:600px) {
    .sh-outer { padding:20px 10px 28px !important; }
    .sh-pad { padding:28px 22px 26px !important; }
    .sh-h1 { font-size:24px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.paper};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
${pre}
<table role="presentation"${dir} width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.paper}" style="background:${C.paper};">
  <tr>
    <td align="center" class="sh-outer" style="padding:32px 16px 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;">
        <tr><td align="center" style="padding:0 0 20px;">${header(appUrl, lang)}</td></tr>
        <tr>
          <td bgcolor="${C.card}" style="background:${C.card};border:1px solid ${C.border};border-radius:16px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td class="sh-pad"${dir} style="padding:40px 40px 36px;font-family:${FONT_SANS};font-size:16px;line-height:1.6;color:${C.ink};text-align:${start};word-break:break-word;overflow-wrap:anywhere;">
                  ${eyebrow}${h1}
                  ${opts.bodyHtml || ""}
                  ${buttons(opts.cta, opts.secondaryCta, opts.ctaAlign)}
                  ${opts.afterCtaHtml || ""}
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td align="center" style="padding:24px 20px 0;font-family:${FONT_SANS};font-size:12px;line-height:1.6;color:${C.muted};text-align:center;">
            ${opts.footerNote ? `<p style="margin:0 0 10px;">${opts.footerNote}</p>` : ""}
            ${FOOTER_MARKER}
            <p style="margin:0;"><a href="${escUrl(appUrl)}" target="_blank" style="font-family:${FONT_SERIF};font-weight:700;color:${C.green};text-decoration:none;">Shelf</a> &nbsp;·&nbsp; ${translator(lang).t("Lend and borrow books with friends")}</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
  // Spacing pulls joined Arabic and Hindi letters apart, and Chinese has no italics.
  return ["ar", "hi", "zh"].includes(lang) ? html.replace(/(letter-spacing|font-style):[^;"]+;/g, "") : html;
}

// Footer links block used by appendUnsubscribeLink (kept here so styles live in one place).
export function footerLinksHtml({ unsubscribeUrl, settingsUrl, label = "Unsubscribe", lang = "en" }) {
  const { t } = translator(lang);
  const a = `color:${C.muted};text-decoration:underline;`;
  return `<p style="margin:0 0 10px;font-family:${FONT_SANS};font-size:12px;line-height:1.6;color:${C.muted};"><a href="${escUrl(unsubscribeUrl)}" target="_blank" style="${a}">${esc(t(label))}</a> &nbsp;·&nbsp; <a href="${escUrl(settingsUrl)}" target="_blank" style="${a}">${t("Email settings")}</a></p>`;
}

// Standalone footer (for legacy HTML that wasn't built with renderEmail, e.g. old DB templates).
export function legacyFooterHtml({ appUrl, unsubscribeUrl, settingsUrl, label = "Unsubscribe" }) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.paper}" style="background:${C.paper};">
  <tr><td align="center" style="padding:20px 20px 28px;font-family:${FONT_SANS};font-size:12px;line-height:1.6;color:${C.muted};text-align:center;">
    ${footerLinksHtml({ unsubscribeUrl, settingsUrl, label })}
    <p style="margin:0;">You received this email from <a href="${escUrl(appUrl)}" target="_blank" style="font-family:${FONT_SERIF};font-weight:700;color:${C.green};text-decoration:none;">Shelf</a>.</p>
  </td></tr>
</table>`;
}
