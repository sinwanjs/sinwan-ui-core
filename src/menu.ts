import { effect, untrack } from "sinwan/reactivity";

/**
 * Keyboard behaviour shared by menus (dropdown, context menu, menubar and
 * their submenus): focus moves into the menu when it opens and back to the
 * trigger when it closes; Arrow keys, Home/End and a typed letter move
 * between items; Tab closes the menu.
 */

/** The roles a menu item can have. */
export const MENU_ITEM_SELECTOR =
  '[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"]';

function isDisabledItem(item: HTMLElement): boolean {
  if (item.hasAttribute("disabled")) return true;
  if (item.getAttribute("aria-disabled") === "true") return true;
  const flag = item.getAttribute("data-disabled");
  return flag !== null && flag !== "false";
}

/**
 * The enabled, visible items of `menu` itself (items of a nested
 * `role="menu"` belong to that menu), in DOM order.
 */
export function getMenuItems(menu: HTMLElement): HTMLElement[] {
  return Array.from(menu.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR)).filter(
    (item) =>
      item.closest('[role="menu"]') === menu &&
      !isDisabledItem(item) &&
      item.closest("[hidden]") === null,
  );
}

/** Focuses the first or last item of `menu`; false when it has none. */
export function focusMenuItem(menu: HTMLElement, which: "first" | "last"): boolean {
  const items = getMenuItems(menu);
  const item = which === "first" ? items[0] : items[items.length - 1];
  if (!item) return false;
  item.focus({ preventScroll: true });
  return true;
}

/** A click activated from the keyboard (Enter / Space on a button) has `detail` 0. */
export function isKeyboardClick(event: MouseEvent): boolean {
  return event.detail === 0;
}

export type MenuKeyDownOptions = {
  /** Called on Tab (the key is not prevented, so focus moves on). Close the menu here. */
  onTab?: () => void;
};

function itemText(item: HTMLElement): string {
  return (item.textContent ?? "").trim().toLowerCase();
}

/**
 * Handles a keydown inside `menu`: ArrowDown / ArrowUp (wrapping), Home,
 * End, a printable character (the next item starting with it), Tab
 * (`onTab`). Returns true when it moved focus (the event is then
 * prevented). Keys from a nested menu are left to that menu.
 */
export function handleMenuKeyDown(
  event: KeyboardEvent,
  menu: HTMLElement,
  options: MenuKeyDownOptions = {},
): boolean {
  const from =
    event.target instanceof Element ? event.target : document.activeElement;
  if (!from || from.closest('[role="menu"]') !== menu) return false;
  if (event.key === "Tab") {
    options.onTab?.();
    return false;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const items = getMenuItems(menu);
  if (items.length === 0) return false;
  const index = items.findIndex((item) => item === from);
  let next: HTMLElement | undefined;
  switch (event.key) {
    case "ArrowDown":
      next = items[index < 0 ? 0 : (index + 1) % items.length];
      break;
    case "ArrowUp":
      next = items[index <= 0 ? items.length - 1 : index - 1];
      break;
    case "Home":
      next = items[0];
      break;
    case "End":
      next = items[items.length - 1];
      break;
    default: {
      if (event.key.length !== 1 || event.key === " ") return false;
      const letter = event.key.toLowerCase();
      for (let step = 1; step <= items.length; step++) {
        const candidate = items[(index + step + items.length) % items.length];
        if (candidate && itemText(candidate).startsWith(letter)) {
          next = candidate;
          break;
        }
      }
    }
  }
  if (!next) return false;
  event.preventDefault();
  next.focus({ preventScroll: true });
  return true;
}

export type MenuFocusOptions = {
  /** Whether the menu is open (read in an effect). */
  open: () => boolean;
  /** The menu element (`role="menu"`, `tabIndex={-1}`); null while unmounted. */
  content: { readonly value: HTMLElement | null };
  /** The element focus returns to when the menu closes. */
  trigger: { readonly value: HTMLElement | null };
  /** Closes the menu (used on Tab). */
  close: () => void;
  /** Also focus the first item when this returns true at open time (a submenu opened with a key). */
  openedByKeyboard?: () => boolean;
  /**
   * Return focus to the trigger when focus was lost to `<body>` too (default
   * true). Submenus pass false so a hover close never moves focus.
   */
  restoreFromBody?: boolean;
};

export type MenuFocusReturn = {
  /**
   * Call from the trigger's click (or the key that opens the menu): a
   * keyboard activation focuses the first item, a pointer one focuses the
   * menu itself so Arrow keys work without highlighting an item.
   */
  markOpenedByKeyboard: (event: MouseEvent | KeyboardEvent) => void;
  /** The menu's keydown handler (`onkeydown` on the content element). */
  onKeyDown: (event: KeyboardEvent) => void;
};

/**
 * Focus management for one menu: focus moves into it once per opening (after
 * the content mounts), and back to the trigger when it closes while focus is
 * inside it. Call from a component.
 */
export function useMenuFocus(options: MenuFocusOptions): MenuFocusReturn {
  let keyboard = false;
  let focusedThisOpen = false;
  let wasOpen = false;
  const restoreFromBody = options.restoreFromBody ?? true;

  effect(() => {
    const isOpen = options.open();
    const el = options.content.value;
    if (isOpen) {
      wasOpen = true;
      if (!el || focusedThisOpen) return;
      focusedThisOpen = true;
      const firstItem =
        keyboard || untrack(() => options.openedByKeyboard?.() ?? false);
      queueMicrotask(() => {
        if (!untrack(options.open)) return;
        if (firstItem && focusMenuItem(el, "first")) return;
        el.focus({ preventScroll: true });
      });
      return;
    }
    if (!wasOpen) return;
    wasOpen = false;
    focusedThisOpen = false;
    keyboard = false;
    const trigger = untrack(() => options.trigger.value);
    if (!trigger) return;
    const active = document.activeElement;
    const inside = el !== null && active !== null && el.contains(active);
    const lost = restoreFromBody && (active === null || active === document.body);
    if (inside || lost) trigger.focus({ preventScroll: true });
  });

  return {
    markOpenedByKeyboard: (event) => {
      keyboard = event instanceof KeyboardEvent || isKeyboardClick(event);
    },
    onKeyDown: (event) => {
      const el = options.content.value;
      if (!el) return;
      handleMenuKeyDown(event, el, { onTab: options.close });
    },
  };
}
