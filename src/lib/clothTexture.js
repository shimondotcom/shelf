import * as THREE from "three";

// A cohesive palette of muted clothbound colors — warm editorial, not neon.
const CLOTH_COLORS = [
  "#2f4a4a", // deep teal
  "#6e3a3a", // burgundy
  "#9a7b3a", // mustard
  "#434a55", // slate
  "#3a4a3a", // forest
  "#a05a3a", // terracotta
  "#3a3a5a", // indigo
  "#6a4a2a", // rust
  "#4a6a6a", // dusty teal
  "#7a4a5a", // plum
  "#5a5a3a", // olive
  "#2a4a5a", // navy
  "#8a5a3a", // sienna
  "#5a4a6a", // mauve
  "#3a5a4a", // moss
  "#7a6a3a", // wheat-bronze
  "#423a4a", // eggplant
  "#5a3a3a", // oxblood
  "#4a5a3a", // fern
];

const FOIL = "#c8a866";
const PAPER = "#efe7d6";

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = (text || "").split(/\s+/).filter(Boolean);
  let line = "";
  let yy = y;
  let count = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + " " + words[i] : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy);
      line = words[i];
      yy += lineHeight;
      count++;
      if (count >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (count < maxLines) ctx.fillText(line, x, yy);
}

// Deterministic pseudo-random per index so the same book keeps its motif.
function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawMotif(ctx, cx, cy, r, rand) {
  ctx.save();
  ctx.strokeStyle = FOIL;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 2;
  const style = Math.floor(rand() * 4);
  if (style === 0) {
    // concentric arcs
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * (0.4 + i * 0.25), Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  } else if (style === 1) {
    // diamond stack
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.7, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.7, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.5);
    ctx.lineTo(cx + r * 0.35, cy);
    ctx.lineTo(cx, cy + r * 0.5);
    ctx.lineTo(cx - r * 0.35, cy);
    ctx.closePath();
    ctx.stroke();
  } else if (style === 2) {
    // three horizontal rules, the middle longer
    for (let i = -1; i <= 1; i++) {
      const len = i === 0 ? r * 1.4 : r * 0.8;
      ctx.beginPath();
      ctx.moveTo(cx - len / 2, cy + i * (r * 0.5));
      ctx.lineTo(cx + len / 2, cy + i * (r * 0.5));
      ctx.stroke();
    }
  } else {
    // small circle + vertical line (sun-on-horizon)
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.2, r * 0.32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.2);
    ctx.lineTo(cx, cy + r * 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

export function makeBookCover(title, author, seedIndex) {
  const W = 512;
  const H = 720;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const rand = seededRand(seedIndex * 7 + 13);
  const cloth = CLOTH_COLORS[seedIndex % CLOTH_COLORS.length];

  // cloth base
  ctx.fillStyle = cloth;
  ctx.fillRect(0, 0, W, H);

  // subtle woven noise
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 2600; i++) {
    const nx = rand() * W;
    const ny = rand() * H;
    ctx.fillStyle = rand() > 0.5 ? "#ffffff" : "#000000";
    ctx.fillRect(nx, ny, 1.4, 1.4);
  }
  ctx.globalAlpha = 1;

  // cloth weave lines (faint vertical + horizontal)
  ctx.strokeStyle = "rgba(0,0,0,0.06)";
  ctx.lineWidth = 1;
  for (let y = 0; y < H; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // inner foil border frame
  ctx.strokeStyle = FOIL;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  roundRect(ctx, 36, 48, W - 72, H - 96, 6);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // foil motif near top
  drawMotif(ctx, W / 2, 190, 58, rand);

  // title in serif, centered
  ctx.fillStyle = PAPER;
  ctx.font = "600 46px 'Playfair Display', Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  wrapText(ctx, (title || "Untitled").toUpperCase(), W / 2, 430, W - 130, 54, 4);

  // author footer
  ctx.fillStyle = FOIL;
  ctx.globalAlpha = 0.85;
  ctx.font = "400 26px 'Playfair Display', Georgia, serif";
  ctx.fillText((author || "").toUpperCase(), W / 2, H - 110);
  // small foil rule above author
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 30, H - 140);
  ctx.lineTo(W / 2 + 30, H - 140);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Cream page-block color shared across books
export const PAGES_COLOR = "#e8dccb";