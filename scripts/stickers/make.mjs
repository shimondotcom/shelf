// Makes the files for a print run of book stickers, and the sign for street bookcases.
//   node scripts/stickers/make.mjs --count 500 --batch 2026-12-street --out ../stickers
//   node scripts/stickers/make.mjs --again --batch 2026-12-street --out ../stickers   (same codes, from the .csv)
//   --home with either: "This book belongs to" stickers, for books people own
//   node scripts/stickers/make.mjs --sign --out ../stickers
// Needs Playwright's Chromium. Writes, into --out:
//   stickers-<batch>.pdf   one sticker a page, each with its own QR code, 3 mm bleed
//   stickers-<batch>.csv   the codes and addresses, for a printer that places the QR codes itself
//   stickers-<batch>.sql   adds the codes to the database: run it before printing, or scans find nothing
//   bookcase-sign.pdf      with --sign
// Keep the output out of the repository: whoever has a code can write on that sticker's page.
import { randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { BLEED, homeStickers, SIGN, sign, STICKER, stickers } from './design.mjs';

const SITE = 'https://shelf.is';
// The same letters as CODE in functions/shared/stickers.ts.
const LETTERS = '23456789BCDFGHJKMNPQRSTVWXYZ';
const newCode = () => Array.from({ length: 7 }, () => LETTERS[randomInt(LETTERS.length)]).join('');

const { values: args } = parseArgs({ options: { count: { type: 'string' }, batch: { type: 'string' }, out: { type: 'string' }, sign: { type: 'boolean' }, home: { type: 'boolean' }, again: { type: 'boolean' } } });
if (!args.out || (!args.sign && !((args.count > 0 || args.again) && /^[\w-]+$/.test(args.batch || '')))) throw new Error('Use --count (or --again), --batch and --out, or --sign and --out.');
mkdirSync(args.out, { recursive: true });

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
async function pdf(html, { w, h }, file) {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: join(args.out, file), width: `${w + 2 * BLEED}mm`, height: `${h + 2 * BLEED}mm`, printBackground: true, preferCSSPageSize: true });
  console.log(file);
}

if (args.sign) await pdf(sign(`${SITE}/bookcases`), SIGN, 'bookcase-sign.pdf');
else {
  const draw = args.home ? homeStickers : stickers;
  const name = `stickers-${args.batch}`;
  const url = (code) => `${SITE}/b/${code}`;
  if (args.again) {
    const codes = readFileSync(join(args.out, `${name}.csv`), 'utf8').trim().split(/\r?\n/).slice(1).map((line) => line.split(',')[1]);
    await pdf(draw(codes.map(url)), STICKER, `${name}.pdf`);
    await browser.close();
    process.exit();
  }
  // New codes on top of printed ones would make those stickers useless.
  if (existsSync(join(args.out, `${name}.csv`))) throw new Error(`${name}.csv is already there. Pick another --batch.`);
  const codes = new Set();
  while (codes.size < Number(args.count)) codes.add(newCode());
  writeFileSync(join(args.out, `${name}.csv`), `number,code,printed_text,qr_content\r\n${[...codes].map((c, i) => `${i + 1},${c},${url(c).replace('https://', '')},${url(c).toUpperCase()}`).join('\r\n')}\r\n`);
  writeFileSync(join(args.out, `${name}.sql`), `insert into public.book_stickers (code, batch, kind) values\n${[...codes].map((c) => `('${c}', '${args.batch}', '${args.home ? 'home' : 'street'}')`).join(',\n')};\n`);
  await pdf(draw([...codes].map(url)), STICKER, `${name}.pdf`);
}
await browser.close();
