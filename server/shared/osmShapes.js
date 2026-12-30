const NAMES = /^(name|alt_name|old_name|official_name|short_name)(:(en|he|ar|es|fr|de|pt|hi|zh))?$/;
const namesOf = (tags) => [...new Set(Object.entries(tags || {}).filter(([k]) => NAMES.test(k)).flatMap(([, v]) => String(v).split(";")).map((v) => v.trim()).filter(Boolean))];
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
function outline(e) {
  const line = (g) => g.map((p) => [p.lon, p.lat]);
  if (e.type === "way") return same(line(e.geometry)[0], line(e.geometry).at(-1)) ? line(e.geometry) : null;
  const left = e.members.filter((m) => m.type === "way" && m.role !== "inner" && m.geometry).map((m) => line(m.geometry));
  const rings = [];
  while (left.length) {
    const ring = left.shift();
    while (!same(ring[0], ring.at(-1))) {
      const i = left.findIndex((p) => same(p[0], ring.at(-1)) || same(p.at(-1), ring.at(-1)));
      if (i < 0) break;
      const [next] = left.splice(i, 1);
      ring.push(...(same(next[0], ring.at(-1)) ? next : next.reverse()).slice(1));
    }
    if (same(ring[0], ring.at(-1))) rings.push(ring);
  }
  return rings.sort((a, b) => area(b) - area(a))[0] || null;
}
const meters = ([lng, lat], o) => [(lng - o[0]) * 111320 * Math.cos(o[1] * Math.PI / 180), (lat - o[1]) * 110574];
function area(ring) {
  const p = ring.map((c) => meters(c, ring[0]));
  return Math.abs(p.slice(1).reduce((n, [x, y], i) => n + p[i][0] * y - x * p[i][1], 0)) / 2;
}
function simpler(line, off = 12) {
  if (line.length < 3) return line;
  const b = meters(line.at(-1), line[0]);
  const length = Math.hypot(...b);
  let far = 0;
  let at = 0;
  line.slice(1, -1).forEach((c, i) => {
    const p = meters(c, line[0]);
    const d = length ? Math.abs(p[0] * b[1] - p[1] * b[0]) / length : Math.hypot(...p);
    if (d > far) [far, at] = [d, i + 1];
  });
  return far > off ? [...simpler(line.slice(0, at + 1), off).slice(0, -1), ...simpler(line.slice(at), off)] : [line[0], line.at(-1)];
}
function shapeOf(e, most) {
  const ring = outline(e);
  if (!ring || area(ring) > most || area(ring) < 2e4) return null;
  const line = simpler(ring).map((c) => c.map((n) => Number(n.toFixed(5))));
  return line.length > 3 ? line : null;
}
export {
  namesOf,
  shapeOf
};
