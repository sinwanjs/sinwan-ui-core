import { onUnmounted } from "sinwan/component";
import { effect, untrack } from "sinwan/reactivity";

/**
 * Portaled layers (Select, nested menus, Dialog) and native `<select>`
 * option lists are not DOM descendants of the layer that opened them.
 * Document pointerdown dismiss must treat those targets as inside the
 * floating UI. Do not match layout slots such as `card-content`.
 */
const DISMISS_EXEMPT_SELECTOR = [
  "[data-slot$='-menu-content']",
  "[data-slot='menubar-content']",
  "[data-slot$='-sub-content']",
  "[data-slot='select-content']",
  "[data-slot='popover-content']",
  "[data-slot='dialog-content']",
  "[data-slot='alert-dialog-content']",
  "[data-slot='sheet-content']",
  "[data-slot='drawer-content']",
  "[data-slot$='-overlay']",
  "select",
  "option",
  "optgroup",
].join(",");

export function isDismissExemptPointerTarget(
  target: EventTarget | null,
): boolean {
  if (target == null) return false;
  let el: Element | null = null;
  if (target instanceof Element) {
    el = target;
  } else if (target instanceof Node) {
    el = target.parentElement;
  }
  if (el == null) return false;
  return el.closest(DISMISS_EXEMPT_SELECTOR) != null;
}

// ─── Layer stack ────────────────────────────────────────────

/** Open layers, oldest first. Only the last one handles Escape. */
const layerStack: object[] = [];

/**
 * Adds an open layer on top of the stack; returns the function that removes
 * it. For code outside components (use `useDismissLayer` in components).
 */
export function pushDismissLayer(token: object): () => void {
  layerStack.push(token);
  return () => {
    const index = layerStack.lastIndexOf(token);
    if (index !== -1) layerStack.splice(index, 1);
  };
}

/** Whether `token` is the most recently opened layer still open. */
export function isTopDismissLayer(token: object): boolean {
  return layerStack[layerStack.length - 1] === token;
}

export type DismissLayer = {
  /** This layer is open and no layer opened after it is still open. */
  isTop(): boolean;
};

/**
 * Registers a layer (dialog, popover, menu, select, tooltip) on the stack
 * while `open()` is true, so one Escape closes only the topmost layer: check
 * `layer.isTop()` in the layer's Escape handler. Call in a component body.
 */
export function useDismissLayer(open: () => boolean): DismissLayer {
  const token = {};
  let remove: (() => void) | undefined;
  effect(() => {
    const isOpen = open();
    untrack(() => {
      if (isOpen && !remove) remove = pushDismissLayer(token);
      if (!isOpen && remove) {
        remove();
        remove = undefined;
      }
    });
  });
  onUnmounted(() => {
    remove?.();
    remove = undefined;
  });
  return { isTop: () => remove !== undefined && isTopDismissLayer(token) };
}
