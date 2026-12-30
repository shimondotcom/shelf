import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { visibleArea } from "../src/lib/visibleScreen.js";

test("a window fits what can be seen: the keyboard takes room, zooming in doesn't", () => {
  assert.deepEqual(visibleArea({ height: 641.6, offsetTop: 0, scale: 1 }), { top: 0, height: 642 });
  assert.deepEqual(visibleArea({ height: 380, offsetTop: 62.4, scale: 1 }), { top: 62, height: 380 });
  assert.deepEqual(visibleArea({ height: 320, offsetTop: 200, scale: 2 }), { top: 0, height: 640 });
});

test("no window measures itself with vh, which on iPhones is taller than the screen", () => {
  const dir = new URL("../src/components/", import.meta.url);
  for (const file of readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".jsx"))) {
    assert.doesNotMatch(readFileSync(new URL(file, dir), "utf8"), /max-h-\[[^\]]*\dvh/, `${file}: use .window-screen or DialogContent (index.css)`);
  }
});
