// Where a photo was taken: { lat, lng }, or null. Phones write it inside the JPEG (EXIF), but many
// leave it out when a photo is picked for a website, and WhatsApp always does.
export async function photoSpot(file) {
  try {
    return gpsIn(new DataView(await file.slice(0, 256 * 1024).arrayBuffer()));
  } catch {
    return null; // cut short, or not as it should be
  }
}

export function gpsIn(view) {
  if (view.getUint16(0) !== 0xffd8) return null;
  for (let at = 2; at + 4 < view.byteLength;) {
    const marker = view.getUint16(at);
    if (marker === 0xffda || marker >> 8 !== 0xff) return null;
    if (marker === 0xffe1 && view.getUint32(at + 4) === 0x45786966) return fromTiff(view, at + 10); // "Exif"
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}

function fromTiff(view, start) {
  const little = view.getUint16(start) === 0x4949;
  const short = (at) => view.getUint16(start + at, little);
  const long = (at) => view.getUint32(start + at, little);
  // Where each entry of a directory is, by its tag.
  const entries = (at) => new Map(Array.from({ length: short(at) }, (_, i) => [short(at + 2 + i * 12), at + 2 + i * 12]));
  const pointer = entries(long(4)).get(0x8825);
  if (!pointer) return null;
  const gps = entries(long(pointer + 8));
  if (![1, 2, 3, 4].every((tag) => gps.has(tag))) return null;
  const degrees = (tag, negative) => {
    const values = long(gps.get(tag) + 8);
    const [d, m, s] = [0, 1, 2].map((i) => long(values + i * 8) / long(values + i * 8 + 4));
    const sign = String.fromCharCode(view.getUint8(start + gps.get(tag - 1) + 8)) === negative ? -1 : 1;
    return sign * (d + m / 60 + (s || 0) / 3600);
  };
  const [lat, lng] = [degrees(2, "S"), degrees(4, "W")];
  return Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? { lat, lng } : null;
}

// Where this phone or computer is now, or null when it can't or mustn't say.
export const whereAmI = () => new Promise((resolve) => {
  if (!navigator.geolocation) { resolve(null); return; }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }), () => resolve(null),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
  );
});
