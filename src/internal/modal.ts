/**
 * What a modal layer does to the rest of the page while it is open: the page
 * does not scroll, and screen readers stay in the layer (`aria-hidden` on the
 * other top-level elements, as Radix does). Nested modals stack.
 */

let lockCount = 0;
let savedOverflow = "";
let savedPaddingRight = "";

function lockScroll(): () => void {
  const body = document.body;
  if (lockCount === 0) {
    savedOverflow = body.style.overflow;
    savedPaddingRight = body.style.paddingRight;
    // Keep the layout from shifting when the scrollbar disappears.
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    body.style.overflow = "hidden";
  }
  lockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount -= 1;
    if (lockCount === 0) {
      body.style.overflow = savedOverflow;
      body.style.paddingRight = savedPaddingRight;
    }
  };
}

/** Elements kept visible to assistive technology: live regions (toasts) and overlays. */
const KEEP_VISIBLE = "[aria-live], [data-slot$='-overlay'], [data-sinwan-keep-visible]";

function hideOthers(layer: HTMLElement): () => void {
  let top: HTMLElement = layer;
  while (top.parentElement && top.parentElement !== document.body) top = top.parentElement;
  const hidden: Element[] = [];
  for (const sibling of Array.from(document.body.children)) {
    if (sibling === top || sibling.hasAttribute("aria-hidden")) continue;
    if (sibling.matches(KEEP_VISIBLE) || sibling.querySelector(KEEP_VISIBLE)) continue;
    if (sibling.tagName === "SCRIPT" || sibling.tagName === "STYLE") continue;
    sibling.setAttribute("aria-hidden", "true");
    hidden.push(sibling);
  }
  return () => {
    for (const element of hidden) element.removeAttribute("aria-hidden");
  };
}

/** Locks scroll and hides the rest of the page from assistive technology; returns the release. */
export function enterModal(layer: HTMLElement): () => void {
  const unlock = lockScroll();
  const unhide = hideOthers(layer);
  return () => {
    unhide();
    unlock();
  };
}
