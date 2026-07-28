import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createBookMesh, SHELF_COLORS } from "./bookFactory";

const { walnut, cream } = SHELF_COLORS;

// Continuous, draggable 3D shelf. Controlled inspection state lives in the
// parent (selectedBookId). Exposes scrollBy/scrollToBook to the overlay.
const Shelf3DCanvas = forwardRef(function Shelf3DCanvas(
  { books, selectedBookId, onSelectBook },
  ref
) {
  const mountRef = useRef(null);
  const three = useRef({});

  useImperativeHandle(ref, () => ({
    scrollBy: (d) => {
      const s = three.current;
      if (s) s.scrollTarget += d;
    },
    scrollToBook: (i) => {
      const s = three.current;
      if (!s) return;
      const m = s.bookMeshes[i];
      if (m) s.scrollTarget = s.centerX - m.userData.homeX;
    },
  }));

  // React to inspection selection changes.
  useEffect(() => {
    const s = three.current;
    if (!s) return;
    if (selectedBookId) {
      s.selectedMesh =
        s.bookMeshes.find((bm) => bm.userData.book.id === selectedBookId) || null;
      if (s.selectedMesh) s.scrollTargetSnapshot = s.scrollCurrent;
    } else {
      s.selectedMesh = null;
    }
  }, [selectedBookId]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = mount.clientWidth || 800;
    const height = mount.clientHeight || 480;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(cream);
    scene.fog = new THREE.Fog(cream, 9, 22);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.65, 4.3);
    camera.lookAt(0, 0.5, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.cursor = "grab";
    renderer.domElement.style.touchAction = "none";

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.7;
    controls.maxDistance = 4;
    controls.enabled = false;

    // Warm editorial lighting.
    scene.add(new THREE.HemisphereLight(0xfff3df, 0x6b4a2b, 0.75));
    scene.add(new THREE.AmbientLight(0xffffff, 0.28));
    const key = new THREE.DirectionalLight(0xfff0d8, 1.0);
    key.position.set(2.4, 5.5, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 20;
    key.shadow.camera.left = -10;
    key.shadow.camera.right = 10;
    key.shadow.camera.top = 5;
    key.shadow.camera.bottom = -3;
    key.shadow.bias = -0.0005;
    scene.add(key);

    const shelfGroup = new THREE.Group();
    scene.add(shelfGroup);

    const woodMat = new THREE.MeshStandardMaterial({
      color: walnut,
      roughness: 0.72,
      metalness: 0.04,
    });

    const bookMeshes = [];
    let cursor = 0;
    books.forEach((book, i) => {
      const m = createBookMesh(book, i);
      const t = m.userData.dims.t;
      m.userData.homeX = cursor + t / 2;
      m.position.set(m.userData.homeX, m.userData.homeY, 0);
      shelfGroup.add(m);
      bookMeshes.push(m);
      cursor += t + 0.02;
    });
    const totalWidth = Math.max(cursor, 2);
    const centerX = totalWidth / 2;
    shelfGroup.position.x = -centerX;

    // Walnut board + back panel for a grounded editorial feel.
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(totalWidth + 1.4, 0.14, 1.7),
      woodMat
    );
    board.position.set(0, -0.07, 0);
    board.receiveShadow = true;
    board.castShadow = true;
    scene.add(board);

    const back = new THREE.Mesh(
      new THREE.BoxGeometry(totalWidth + 1.4, 2.6, 0.1),
      woodMat
    );
    back.position.set(0, 1.2, -0.78);
    back.receiveShadow = true;
    scene.add(back);

    const s = {
      scene, camera, renderer, controls, shelfGroup, bookMeshes,
      totalWidth, centerX,
      scrollCurrent: 0, scrollTarget: 0,
      velocity: 0, selectedMesh: null, inspect: 0, scrollTargetSnapshot: 0,
    };
    three.current = s;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    let dragging = false;
    let downX = 0, downScroll = 0, lastX = 0, lastT = 0, moved = 0;

    const onPointerDown = (e) => {
      if (s.selectedMesh) return;
      dragging = true;
      downX = e.clientX;
      downScroll = s.scrollTarget;
      lastX = e.clientX;
      lastT = performance.now();
      moved = 0;
      s.velocity = 0;
      renderer.domElement.style.cursor = "grabbing";
    };
    const onPointerMove = (e) => {
      if (!dragging) return;
      const dx = e.clientX - downX;
      moved = Math.max(moved, Math.abs(e.clientX - lastX));
      s.scrollTarget = downScroll - dx * 0.006;
      const now = performance.now();
      const dt = now - lastT;
      if (dt > 0) s.velocity = ((e.clientX - lastX) / dt) * 0.006;
      lastX = e.clientX;
      lastT = now;
    };
    const onPointerUp = (e) => {
      if (!dragging) return;
      dragging = false;
      renderer.domElement.style.cursor = "grab";
      // Treat as a click only if barely moved.
      if (moved < 5 && !s.selectedMesh) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(bookMeshes, false);
        if (hits[0]) onSelectBook?.(hits[0].object.userData.book);
      }
    };
    const onWheel = (e) => {
      if (s.selectedMesh) return;
      s.scrollTarget += e.deltaY * 0.005;
    };
    const onKey = (e) => {
      if (s.selectedMesh) return;
      if (e.key === "ArrowRight") s.scrollTarget += 0.45;
      else if (e.key === "ArrowLeft") s.scrollTarget -= 0.45;
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("keydown", onKey);

    const ro = new ResizeObserver(() => {
      const w = mount.clientWidth, h = mount.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(mount);

    const lerp = THREE.MathUtils.lerp;
    let raf;
    const animate = () => {
      raf = requestAnimationFrame(animate);

      const inInspect = !!s.selectedMesh;
      s.inspect = lerp(s.inspect, inInspect ? 1 : 0, 0.12);

      // Browse scroll with light momentum + soft rubber-band clamp at the ends
      // (continuous fluid feel, no duplicated books beyond the real shelf).
      if (!dragging && !s.selectedMesh) {
        s.scrollTarget += s.velocity;
        s.velocity *= 0.92;
        if (Math.abs(s.velocity) < 0.0002) s.velocity = 0;
      }
      const vFOV = THREE.MathUtils.degToRad(camera.fov);
      const halfH = Math.tan(vFOV / 2) * camera.position.z;
      const halfView = halfH * camera.aspect;
      const margin = Math.max(halfView * 0.85, 1.4);
      const bound = Math.max(0, totalWidth / 2 - margin);
      if (s.scrollTarget > bound) s.scrollTarget = bound + (s.scrollTarget - bound) * 0.15;
      if (s.scrollTarget < -bound) s.scrollTarget = -bound + (s.scrollTarget + bound) * 0.15;
      if (!dragging) {
        if (s.scrollTarget > bound) s.scrollTarget = bound;
        if (s.scrollTarget < -bound) s.scrollTarget = -bound;
      }
      s.scrollCurrent = lerp(s.scrollCurrent, s.scrollTarget, 0.12);
      shelfGroup.position.x = -centerX + s.scrollCurrent;

      // Inspection: pop the selected book forward, reorient to show its cover,
      // hand camera control to OrbitControls for orbit / zoom inspection.
      if (s.selectedMesh) {
        const m = s.selectedMesh;
        const p = s.inspect;
        const targetLocalX = centerX - s.scrollTargetSnapshot;
        m.position.x = lerp(m.userData.homeX, targetLocalX, p);
        m.position.z = lerp(0, 1.7, p);
        m.position.y = lerp(m.userData.homeY, m.userData.homeY + 0.02, p);
        m.rotation.y = lerp(-Math.PI / 2, 0, p);
        if (p > 0.9) {
          controls.target.set(0, m.userData.homeY, 1.65);
          controls.enabled = true;
        }
      }

      // Camera glide in/out of browse pose (only while the user isn't orbiting).
      if (!controls.enabled) {
        camera.position.x = lerp(camera.position.x, 0, 0.08);
        camera.position.y = lerp(camera.position.y, inInspect ? 0.55 : 0.65, 0.08);
        camera.position.z = lerp(camera.position.z, inInspect ? 3.7 : 4.3, 0.08);
        camera.lookAt(0, 0.5, 0);
      }
      // If exiting inspection, disable controls once tucked away.
      if (!inInspect) controls.enabled = false;

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      three.current = {};
    };
  }, [books]);

  return <div ref={mountRef} className="w-full h-full" />;
});

export default Shelf3DCanvas;