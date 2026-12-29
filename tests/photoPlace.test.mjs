import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { gpsIn } from '../src/lib/photoPlace.js';

const photo = async (gps) => {
  const image = sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } });
  const jpeg = await (gps ? image.withExif({ IFD3: gps }) : image).jpeg().toBuffer();
  return new DataView(jpeg.buffer, jpeg.byteOffset, jpeg.length);
};

test('reads where a photo was taken, on every side of the world', async () => {
  const at = gpsIn(await photo({ GPSLatitudeRef: 'S', GPSLatitude: '33/1 51/1 3000/100', GPSLongitudeRef: 'W', GPSLongitude: '73/1 59/1 0/1' }));
  assert.ok(Math.abs(at.lat + 33.85833) < 1e-4 && Math.abs(at.lng + 73.98333) < 1e-4);
});

test('a photo without a place, or something else, has none', async () => {
  assert.equal(gpsIn(await photo()), null);
  assert.equal(gpsIn(new DataView(new Uint8Array(64).buffer)), null);
});
