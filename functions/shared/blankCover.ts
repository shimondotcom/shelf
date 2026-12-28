// ISBNdb answers with a grey "Book cover not available" picture for some books it has no cover
// of, at an address like any other cover's. Shelf counts that as no cover, so people can add one.
// This is what it looks like, 12 by 18 dots, cropped the way the website shows covers.
const BLANK = [
  230,230,230,230,230,230,230,230,230,230,230,230,234,224,207,215,209,219,217,211,202,223,234,231,
  234,222,212,214,217,212,213,217,208,217,233,233,235,222,218,224,222,212,215,217,213,218,233,234,
  236,242,242,242,242,244,243,242,243,243,238,235,249,255,254,254,254,255,255,254,254,255,252,233,
  251,255,255,255,254,252,244,245,255,255,254,233,251,255,255,247,241,234,229,239,255,255,253,233,
  251,255,255,221,210,229,241,243,252,255,253,233,251,255,255,221,202,205,202,225,255,255,253,230,
  250,255,255,221,203,208,203,225,255,255,253,226,250,255,255,221,204,207,203,227,255,255,253,220,
  249,255,255,218,200,206,202,229,255,255,253,215,249,255,255,240,223,212,203,229,255,255,253,209,
  249,255,255,255,255,255,244,246,255,255,253,203,236,251,249,248,249,249,251,250,248,250,245,193,
  184,189,189,189,189,189,188,188,189,189,186,180,174,173,173,173,173,173,173,173,173,173,174,175,
];
const CLOSE = 10; // average difference: 0 for that picture, 19 and more for the 453 real covers on Shelf in December 2026

export async function looksBlank(picture: Uint8Array): Promise<boolean> {
  const { default: sharp } = await import('sharp'); // large, so only when it's needed
  const dots = await sharp(picture).removeAlpha().greyscale().resize(12, 18, { fit: 'cover' }).raw().toBuffer();
  return BLANK.reduce((sum, v, i) => sum + Math.abs(v - dots[i]), 0) / BLANK.length < CLOSE;
}

const seen = new Map<string, boolean>();

// Is this the address of that picture? When it can't be opened now, it counts as a real cover.
export async function isBlankCover(url: string | null | undefined, get = fetch): Promise<boolean> {
  if (!/^https:\/\/images\.isbndb\.com\//.test(url || '')) return false;
  if (seen.has(url!)) return seen.get(url!)!;
  try {
    const res = await get(url!, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return false;
    const blank = await looksBlank(new Uint8Array(await res.arrayBuffer()));
    if (seen.size > 2000) seen.clear();
    seen.set(url!, blank);
    return blank;
  } catch (e) {
    console.error('blank cover', (e as Error).message);
    return false;
  }
}
