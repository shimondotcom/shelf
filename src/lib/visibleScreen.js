/**
 * How much of the page can be seen right now, for windows (.window-screen and .window-dialog in
 * index.css). On iPhones 100vh also counts what is behind Safari's bars, and the keyboard covers
 * the page without making it smaller, so neither says where a window's buttons can go.
 */
export function visibleArea({ height, offsetTop, scale }) {
  // Zoomed in, the visible part is a piece of the window: keep the window its normal size.
  const zoomed = scale > 1.01;
  return { top: zoomed ? 0 : Math.max(0, Math.round(offsetTop)), height: Math.round(height * scale) };
}

export function followVisibleScreen() {
  const view = window.visualViewport;
  if (!view) return; // index.css falls back to 100dvh
  let before = 0;
  const update = () => {
    const { top, height } = visibleArea(view);
    const { style } = document.documentElement;
    style.setProperty("--screen-top", `${top}px`);
    style.setProperty("--screen-h", `${height}px`);
    // The keyboard just opened: the box being typed in may have ended up under the edge.
    const field = document.activeElement;
    if (height < before - 100 && field?.matches("input, textarea") && field.closest(".window-screen, .window-dialog")) {
      field.scrollIntoView({ block: "nearest" });
    }
    before = height;
  };
  update();
  view.addEventListener("resize", update);
  view.addEventListener("scroll", update);
}
