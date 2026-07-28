import * as THREE from "three";

// 19 muted clothbound palettes — warm editorial tones paired with a foil accent.
export const CLOTH_PALETTE = [
  { cloth: "#7C3A2B", foil: "#C9A35C" },
  { cloth: "#3E5C4A", foil: "#C9A35C" },
  { cloth: "#2F4858", foil: "#B8A06A" },
  { cloth: "#5B3A4E", foil: "#C9A86A" },
  { cloth: "#6B5B3E", foil: "#D4B46A" },
  { cloth: "#4A3B5C", foil: "#C9A35C" },
  { cloth: "#7A4A33", foil: "#D4B06A" },
  { cloth: "#345047", foil: "#BFA66A" },
  { cloth: "#5C2E2E", foil: "#C9A35C" },
  { cloth: "#645034", foil: "#D4B46A" },
  { cloth: "#2E4458", foil: "#B8A06A" },
  { cloth: "#4D3B5C", foil: "#C9A86A" },
  { cloth: "#7A5A3A", foil: "#D4B46A" },
  { cloth: "#3A4E3A", foil: "#BFA66A" },
  { cloth: "#5C3E4A", foil: "#C9A86A" },
  { cloth: "#34495E", foil: "#B8A06A" },
  { cloth: "#6B4226", foil: "#C9A35C" },
  { cloth: "#3C5A5A", foil: "#BFA66A" },
  { cloth: "#52402E", foil: "#D4B46A" },
];

const CREAM = "#F5EDD9";
const INK = "#F2E8D5";

let _canvases = 0;
function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  _canvases++;
  return c;
}

function fillCloth(ctx, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  // vertical fiber
  for (let x = 0; x < w; x += 2) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
    ctx.fillRect(x, 0, 1, h);
  }
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`;
    ctx.fillRect(0, y, w, 1);
  }
}

const MOTIFS = ["diamond", "circles", "bars", "medallion", "chevron", "crosshatch", "arc", "dots"];

function motifFor(book) {
  let h = 0;
  for (const ch of book.title || "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return MOTIFS[h % MOTIFS.length];
}

function drawMotif(ctx, cx, cy, r, foil, type) {
  ctx.save();
  ctx.strokeStyle = foil;
  ctx.fillStyle = foil;
  ctx.lineWidth = Math.max(2, r * 0.14);
  switch (type) {
    case "diamond":
      ctx.beginPath();
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy);
      ctx.closePath(); ctx.stroke(); break;
    case "circles":
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.stroke(); break;
    case "bars":
      ctx.fillRect(cx - r, cy - r * 0.12, r * 2, r * 0.24);
      ctx.fillRect(cx - r * 0.4, cy - r * 0.7, r * 0.8, r * 0.14);
      ctx.fillRect(cx - r * 0.4, cy + r * 0.56, r * 0.8, r * 0.14); break;
    case "medallion":
      for (let a = 0; a < 12; a++) {
        const ang = (a * Math.PI) / 6;
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2); ctx.stroke(); break;
    case "chevron":
      ctx.beginPath(); ctx.moveTo(cx - r, cy - r * 0.3); ctx.lineTo(cx, cy + r * 0.3); ctx.lineTo(cx + r, cy - r * 0.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - r, cy + r * 0.1); ctx.lineTo(cx, cy + r * 0.7); ctx.lineTo(cx + r, cy + r * 0.1); ctx.stroke(); break;
    case "crosshatch":
      for (let i = -r; i <= r; i += r * 0.22) {
        ctx.beginPath(); ctx.moveTo(cx + i, cy - r); ctx.lineTo(cx + i, cy + r); ctx.stroke();
      }; break;
    case "arc":
      ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.6, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke(); break;
    default:
      for (let i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.arc(cx + (i - 2) * r * 0.2, cy, r * 0.12, 0, Math.PI * 2); ctx.fill();
      }
  }
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = (text || "").split(/\s+/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((ln, i) => ctx.fillText(ln, x, startY + i * lineHeight));
}

// Spine: thin tall canvas. Cloth, foil bands, motif, title (vertical), author.
export function makeSpineTexture(book, palette) {
  const W = 256, H = 1024;
  const c = makeCanvas(W, H);
  const ctx = c.getContext("2d");
  fillCloth(ctx, W, H, palette.cloth);
  ctx.fillStyle = palette.foil;
  ctx.fillRect(0, 70, W, 8);
  ctx.fillRect(0, H - 78, W, 8);
  drawMotif(ctx, W / 2, 140, 28, palette.foil, motifFor(book));

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.shadowColor = palette.foil;
  ctx.shadowBlur = 6;
  ctx.font = `600 48px 'Playfair Display', Georgia, serif`;
  wrapText(ctx, (book.title || "Untitled").toUpperCase(), 0, 0, H * 0.78, 54);
  ctx.restore();

  ctx.save();
  ctx.translate(W / 2, H - 150);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = "rgba(242,232,213,0.65)";
  ctx.textAlign = "center";
  ctx.font = `400 24px 'Playfair Display', Georgia, serif`;
  ctx.fillText((book.author || "").toUpperCase(), 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Front cover: real cover image if available, else cloth + foil frame + title.
export function makeCoverTexture(palette, book) {
  if (book.cover_image) {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    const tex = loader.load(book.cover_image);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  const W = 512, H = 720;
  const c = makeCanvas(W, H);
  const ctx = c.getContext("2d");
  fillCloth(ctx, W, H, palette.cloth);
  ctx.strokeStyle = palette.foil; ctx.lineWidth = 4;
  ctx.strokeRect(30, 30, W - 60, H - 60);
  drawMotif(ctx, W / 2, H * 0.32, 44, palette.foil, motifFor(book));
  ctx.fillStyle = INK; ctx.textAlign = "center";
  ctx.font = `600 38px 'Playfair Display', Georgia, serif`;
  wrapText(ctx, book.title || "Untitled", W / 2, H * 0.6, W * 0.82, 46);
  ctx.fillStyle = "rgba(242,232,213,0.7)";
  ctx.font = `400 22px 'Playfair Display', Georgia, serif`;
  ctx.fillText(book.author || "", W / 2, H * 0.76);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Build one hardcover volume. Local dims: x = cover width, y = height, z = thickness.
// Rotated so the +X face (spine) faces +Z (viewer) for shelf display.
export function createBookMesh(book, index) {
  const palette = CLOTH_PALETTE[index % CLOTH_PALETTE.length];
  // Distinct proportions across the collection.
  const h = 1.5 + (index % 3) * 0.13;
  const w = 1.0;
  const t = 0.26 + (index % 4) * 0.03;

  const geo = new THREE.BoxGeometry(w, h, t);
  const spineTex = makeSpineTexture(book, palette);
  const coverTex = makeCoverTexture(palette, book);

  const pagesMat = () => new THREE.MeshStandardMaterial({ color: CREAM, roughness: 0.95 });
  const mats = [
    new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.72 }), // +X spine
    pagesMat(), // -X fore-edge
    pagesMat(), // +Y top
    pagesMat(), // -Y bottom
    new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.6 }), // +Z front cover
    new THREE.MeshStandardMaterial({ color: palette.cloth, roughness: 0.78 }), // -Z back cover
  ];

  const mesh = new THREE.Mesh(geo, mats);
  mesh.rotation.y = -Math.PI / 2; // spine → +Z viewer
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { book, index, dims: { w, h, t }, homeX: 0, homeY: h / 2 };
  return mesh;
}

export const SHELF_COLORS = { walnut: 0x3b2a1e, cream: 0xfdfbf6 };