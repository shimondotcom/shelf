import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ChevronLeft, ChevronRight, X, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { makeBookCover, PAGES_COLOR } from "@/lib/clothTexture";

// Editorial layout constants
const SPACING = 0.30;            // distance between book centers along X
const BOOK_W_MIN = 0.15, BOOK_W_MAX = 0.19;
const BOOK_H_MIN = 0.22, BOOK_H_MAX = 0.28;
const BOOK_T_MIN = 0.045, BOOK_T_MAX = 0.06;
const SHELF_Y = -0.14;           // base of books / shelf board height
const INSPECT_POINT = new THREE.Vector3(0, 0.06, 0.42);

// Deterministic proportional variant per book index — 19 distinct silhouettes
function bookDims(i) {
  const variants = 19;
  const k = ((i % variants) + variants) % variants;
  const t = k / (variants - 1);
  const w = BOOK_W_MIN + (BOOK_W_MAX - BOOK_W_MIN) * t;
  const h = BOOK_H_MIN + (BOOK_H_MAX - BOOK_H_MIN) * (0.5 + 0.5 * Math.sin(k * 1.7));
  const th = BOOK_T_MIN + (BOOK_T_MAX - BOOK_T_MIN) * (0.5 + 0.5 * Math.cos(k * 2.3));
  return { w, h, th };
}

export default function Shelf3D({ books = [], onSelect }) {
  const mountRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState("browse"); // 'browse' | 'inspect'
  const [focused, setFocused] = useState(null); // book object currently inspected
  const [centerIndex, setCenterIndex] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  // Refs that the loop closures need to read/write without re-binding
  const modeRef = useRef("browse");
  const inspectTargetRef = useRef(0);     // inspect progress 0..1
  const scrollCurrentRef = useRef(0);
  const scrollTargetRef = useRef(0);
  const inspectBookRef = useRef(null);    // the THREE group being inspected
  const inspectInitialRef = useRef({ x: 0, y: 0 }); // its shelf slot
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!books.length) return;
    const mount = mountRef.current;
    const width = mount.clientWidth;
    const height = mount.clientHeight;

    // ---- Scene ----
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#f4efe6");
    scene.fog = new THREE.Fog("#f4efe6", 1.4, 3.2);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.01, 100);
    const BROWSE_CAM = new THREE.Vector3(0, 0.17, 0.72);
    camera.position.copy(BROWSE_CAM);
    camera.lookAt(0, 0.02, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    // ---- Lighting: warm editorial ----
    scene.add(new THREE.HemisphereLight("#fff3df", "#cdbfa6", 0.85));
    const key = new THREE.DirectionalLight("#ffe9c4", 1.15);
    key.position.set(0.4, 0.9, 0.8);
    scene.add(key);
    const fill = new THREE.DirectionalLight("#dfe6ef", 0.35);
    fill.position.set(-0.6, 0.3, 0.6);
    scene.add(fill);
    scene.add(new THREE.AmbientLight("#ffffff", 0.18));

    // ---- Walnut shelving ----
    const walnut = new THREE.MeshStandardMaterial({
      color: "#5b3a28",
      roughness: 0.75,
      metalness: 0.04,
    });
    const walnutDark = new THREE.MeshStandardMaterial({
      color: "#472e1f",
      roughness: 0.7,
      metalness: 0.04,
    });
    const shelfGroup = new THREE.Group();
    scene.add(shelfGroup);
    // back board
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(books.length * SPACING + 1.2, 0.62, 0.02),
      walnutDark
    );
    back.position.set((books.length - 1) * SPACING / 2, -0.02, -0.12);
    shelfGroup.add(back);
    // shelf board (under books)
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(books.length * SPACING + 1.2, 0.025, 0.26),
      walnut
    );
    board.position.set((books.length - 1) * SPACING / 2, SHELF_Y - 0.014, 0.0);
    shelfGroup.add(board);
    // shelf front lip
    const lip = new THREE.Mesh(
      new THREE.BoxGeometry(books.length * SPACING + 1.2, 0.012, 0.02),
      walnutDark
    );
    lip.position.set((books.length - 1) * SPACING / 2, SHELF_Y - 0.002, 0.13);
    shelfGroup.add(lip);

    // ---- Books ----
    const bookMeshes = [];
    const pageMat = new THREE.MeshStandardMaterial({
      color: PAGES_COLOR,
      roughness: 0.95,
      metalness: 0,
    });
    const clothMats = {}; // cache by color

    books.forEach((book, i) => {
      const { w, h, th } = bookDims(i);
      const x = i * SPACING;
      const group = new THREE.Group();
      group.userData = { book, index: i };

      // Cover texture (use real cover image if present, else procedural cloth)
      let frontTex;
      if (book.cover_image) {
        frontTex = new THREE.TextureLoader().load(book.cover_image);
        frontTex.colorSpace = THREE.SRGBColorSpace;
        frontTex.anisotropy = 4;
      } else {
        frontTex = makeBookCover(book.title, book.author, i);
      }

      // Box materials: order = px, nx, py, ny, pz, nz
      const clothColor = book.cover_image ? "#8a7a60" : null;
      const sideMat = clothColor
        ? (clothMats[clothColor] ??= new THREE.MeshStandardMaterial({
            color: clothColor, roughness: 0.85, metalness: 0.03,
          }))
        : pageMat; // fallback
      const coverMat = new THREE.MeshStandardMaterial({
        map: frontTex,
        roughness: 0.78,
        metalness: 0.05,
      });
      const backMat = new THREE.MeshStandardMaterial({
        color: clothColor || "#8a7a60",
        roughness: 0.85,
        metalness: 0.03,
      });

      const box = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, th),
        // px(pages/spine), nx, py(top pages), ny(bottom), pz(front cover), nz(back)
        [pageMat, pageMat, pageMat, pageMat, coverMat, backMat]
      );
      box.position.set(0, SHELF_Y + h / 2, 0);
      group.add(box);

      group.position.set(x, 0, 0);
      shelfGroup.add(group);
      bookMeshes.push(group);
    });

    // ---- OrbitControls (inspect only) ----
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enabled = false;
    controls.target.set(INSPECT_POINT.x, INSPECT_POINT.y, INSPECT_POINT.z);
    controls.minDistance = 0.18;
    controls.maxDistance = 0.7;

    // ---- Interaction state ----
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const maxScroll = Math.max(0, (books.length - 1) * SPACING);
    let dragging = false;
    let dragStartX = 0;
    let dragStartTarget = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let movedDuringDrag = false;
    let inspectLeaving = false;

    const clampScroll = (v) => Math.min(maxScroll, Math.max(0, v));

    function setScrollTarget(v) {
      scrollTargetRef.current = clampScroll(v);
      scrollTargetRef.current = snapRaw(scrollTargetRef.current);
      updateButtons();
      setCenterIndex(Math.round(scrollTargetRef.current / SPACING));
    }
    function snapRaw(v) {
      return Math.round(v / SPACING) * SPACING;
    }
    function updateButtons() {
      const idx = Math.round(scrollTargetRef.current / SPACING);
      setCanPrev(idx > 0);
      setCanNext(idx < books.length - 1);
    }

    function enterInspect(group) {
      inspectBookRef.current = group;
      inspectInitialRef.current = { x: group.position.x, y: group.position.y };
      modeRef.current = "inspect";
      inspectLeaving = false;
      inspectTargetRef.current = 0;
      controls.enabled = false;
      setMode("inspect");
      setFocused(group.userData.book);
      // place controls camera at a close, level starting position
      camera.position.set(0, 0.05, 0.62);
      controls.target.set(INSPECT_POINT.x, INSPECT_POINT.y, INSPECT_POINT.z);
    }
    function exitInspect() {
      if (!inspectBookRef.current) return;
      inspectLeaving = true;
      controls.enabled = false;
    }

    // Exposed to the overlay buttons via refs/closures
    frameCallbacks.prev = () => setScrollTarget(scrollTargetRef.current - SPACING);
    frameCallbacks.next = () => setScrollTarget(scrollTargetRef.current + SPACING);
    frameCallbacks.exit = exitInspect;
    frameCallbacks.scrollTo = (i) => setScrollTarget(i * SPACING);

    updateButtons();
    setReady(true);

    // ---- Pointer / wheel / key listeners ----
    const el = renderer.domElement;

    function onPointerDown(e) {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      movedDuringDrag = false;
      if (modeRef.current === "inspect") return;
      dragging = true;
      dragStartX = e.clientX;
      dragStartTarget = scrollTargetRef.current;
      el.setPointerCapture(e.pointerId);
    }
    function onPointerMove(e) {
      const dx = e.clientX - pointerDownX;
      const dy = e.clientY - pointerDownY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) movedDuringDrag = true;
      if (!dragging || modeRef.current === "inspect") return;
      const world = (e.clientX - dragStartX) * 0.0035;
      // drag right (positive screen dx) scrolls shelf right => decrease target
      scrollTargetRef.current = clampScroll(dragStartTarget - world);
      updateButtons();
    }
    function onPointerUp(e) {
      if (dragging && !movedDuringDrag && modeRef.current === "browse") {
        // treat as click → raycast
        const rect = el.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(bookMeshes, true);
        if (hits.length) {
          let g = hits[0].object;
          while (g && !g.userData.book) g = g.parent;
          if (g) enterInspect(g);
        }
      }
      dragging = false;
      // snap to nearest book
      if (modeRef.current === "browse") {
        setScrollTarget(scrollTargetRef.current);
      }
    }
    function onWheel(e) {
      if (modeRef.current === "inspect") return;
      e.preventDefault();
      const dir = e.deltaY > 0 ? 1 : -1;
      setScrollTarget(scrollTargetRef.current + dir * SPACING);
    }
    function onKeyDown(e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); frameCallbacks.prev(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); frameCallbacks.next(); }
      else if (e.key === "Escape" && modeRef.current === "inspect") { exitInspect(); }
    }

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointermove", onPointerMove);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("pointercancel", onPointerUp);
    el.addEventListener("wheel", onWheel, { passive: false });
    el.setAttribute("tabindex", "0");
    el.addEventListener("keydown", onKeyDown);

    // ---- Resize ----
    const ro = new ResizeObserver(() => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(mount);

    // ---- Animation loop ----
    let raf;
    const lerp = (a, b, t) => a + (b - a) * t;
    function animate() {
      raf = requestAnimationFrame(animate);

      // Browse scroll easing
      if (modeRef.current === "browse" || inspectLeaving) {
        scrollCurrentRef.current = lerp(
          scrollCurrentRef.current,
          scrollTargetRef.current,
          0.12
        );
        setCenterIndex(Math.round(scrollTargetRef.current / SPACING));
      }

      // Pose shelves during browse
      shelfGroup.position.x = -scrollCurrentRef.current;

      // Inspect progress
      const targetInspect = (modeRef.current === "inspect" && !inspectLeaving) ? 1 : 0;
      inspectTargetRef.current = lerp(inspectTargetRef.current, targetInspect, 0.1);
      const p = inspectTargetRef.current;

      if (inspectBookRef.current) {
        const g = inspectBookRef.current;
        const initX = inspectInitialRef.current.x;
        // fade-scale other books
        bookMeshes.forEach((bm) => {
          const isFocus = bm === g;
          const s = isFocus ? 1 : lerp(0.9, 0.86, p);
          bm.scale.setScalar(s);
        });
        // The book is a child of shelfGroup (which offsets by -scroll),
        // so we work in shelfGroup-local space. At p=0 the book sits in its
        // slot (initX); at p=1 it rests at the world INSPECT_POINT, whose
        // local coordinate is -shelfGroup.position.x (= scroll).
        const localTargetX = -shelfGroup.position.x; // == scrollCurrentRef
        const lx = lerp(initX, localTargetX, p);
        const ly = lerp(0, INSPECT_POINT.y, p);
        const lz = lerp(0, INSPECT_POINT.z, p);
        g.position.set(lx, ly, lz);
        g.rotation.y = 0;
        g.rotation.x = lerp(0, -0.12, p);
      } else {
        bookMeshes.forEach((bm) => bm.scale.setScalar(lerp(bm.scale.x, 1, 0.1)));
      }

      // Camera transition
      if (modeRef.current === "inspect" && !inspectLeaving) {
        const camStart = new THREE.Vector3(0, 0.17, 0.72);
        const camInspect = new THREE.Vector3(0, 0.05, 0.5);
        camera.position.lerp(camInspect, 0.08);
        controls.enabled = p > 0.7;
        controls.target.lerp(INSPECT_POINT, 0.1);
        controls.update();
      } else {
        camera.position.lerp(BROWSE_CAM, 0.1);
        camera.lookAt(0, 0.02, 0);
        controls.enabled = false;
      }

      // Finish leaving inspect
      if (inspectLeaving && p < 0.02) {
        if (inspectBookRef.current) {
          // return book to its shelf slot pose
          inspectBookRef.current.position.set(inspectInitialRef.current.x, 0, 0);
          inspectBookRef.current.rotation.set(0, 0, 0);
        }
        inspectBookRef.current = null;
        inspectLeaving = false;
        modeRef.current = "browse";
        setMode("browse");
        setFocused(null);
      }

      renderer.render(scene, camera);
    }

    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerUp);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("keydown", onKeyDown);
      controls.dispose();
      renderer.dispose();
      bookMeshes.forEach((g) => {
        g.traverse((m) => {
          if (m.geometry) m.geometry.dispose();
          if (m.material) {
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            mats.forEach((mt) => { if (mt.map) mt.map.dispose(); mt.dispose(); });
          }
        });
      });
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, [books]);

  // Overlay action wiring
  useEffect(() => {
    frameCallbacks.focus = () => setFocused(frameCallbacks._currentFocus);
  }, []);

  const handlePrev = () => frameCallbacks.prev?.();
  const handleNext = () => frameCallbacks.next?.();
  const handleExit = () => frameCallbacks.exit?.();
  const scrollTo = (i) => frameCallbacks.scrollTo?.(i);

  if (!books.length) {
    return (
      <div className="text-center py-16 border border-dashed border-border rounded-xl">
        <div className="text-4xl mb-3">📖</div>
        <p className="text-muted-foreground">No books on this shelf yet.</p>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* 3D viewport */}
      <div
        ref={mountRef}
        className="relative w-full rounded-2xl overflow-hidden border border-border bg-[#f4efe6]"
        style={{ height: "62vh", minHeight: 380 }}
      >
        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" />
          </div>
        )}

        {/* Top-left hint */}
        {ready && mode === "browse" && (
          <div className="absolute top-3 left-4 text-xs text-muted-foreground/80 select-none pointer-events-none">
            Drag, scroll, or use ← → to browse · click a book to inspect
          </div>
        )}

        {/* Browse nav buttons */}
        {ready && mode === "browse" && (
          <>
            <button
              onClick={handlePrev}
              disabled={!canPrev}
              className="absolute top-1/2 -translate-y-1/2 left-2 w-10 h-10 rounded-full bg-card/90 border border-border flex items-center justify-center disabled:opacity-30 hover:bg-accent transition-colors"
              aria-label="Previous book"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={handleNext}
              disabled={!canNext}
              className="absolute top-1/2 -translate-y-1/2 right-2 w-10 h-10 rounded-full bg-card/90 border border-border flex items-center justify-center disabled:opacity-30 hover:bg-accent transition-colors"
              aria-label="Next book"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Position markers */}
            {books.length <= 24 && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
                {books.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => scrollTo(i)}
                    aria-label={`Go to book ${i + 1}`}
                    className={`transition-all rounded-full ${
                      i === centerIndex
                        ? "w-2.5 h-2.5 bg-primary"
                        : "w-1.5 h-1.5 bg-primary/30 hover:bg-primary/60"
                    }`}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* Inspect overlay */}
        {mode === "inspect" && focused && (
          <div className="absolute left-0 right-0 bottom-0 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 bg-gradient-to-t from-[#f4efe6] via-[#f4efe6]/85 to-transparent">
            <div className="max-w-md">
              <h3 className="font-fraunces text-2xl font-medium leading-tight">
                {focused.title}
              </h3>
              {focused.author && (
                <p className="text-sm text-muted-foreground mt-0.5">{focused.author}</p>
              )}
              {focused.description && (
                <p className="text-sm text-muted-foreground mt-2 line-clamp-3">
                  {focused.description}
                </p>
              )}
              {focused.status && (
                <p className="text-xs mt-2">
                  {focused.status === "available" ? (
                    <span className="text-green-700">Available to borrow</span>
                  ) : (
                    <span className="text-amber-700">Currently checked out</span>
                  )}
                </p>
              )}
            </div>
            <div className="flex gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 bg-card/90"
                onClick={() => onSelectRef.current?.(focused)}
              >
                <BookOpen className="w-3.5 h-3.5" /> View details
              </Button>
              <Button variant="secondary" size="sm" className="gap-1" onClick={handleExit}>
                <X className="w-3.5 h-3.5" /> Close
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Mutable holder for loop-bound actions so the overlay's React handlers can call them.
const frameCallbacks = {};