import { onUnmounted, type SinwanNode } from "sinwan/component";
import { computed, effect, signal, untrack, type Computed, type Signal } from "sinwan/reactivity";
import { Presence, UiPortal } from "./core";
import { readDocumentRtl, useAnchorPosition } from "./floating";
import { isKeyboardClick, useMenuFocus } from "./menu";

export type MenuSubApi = {
  open: Signal<boolean> | Computed<boolean>;
  setOpen: (value: boolean) => void;
  triggerEl: Signal<HTMLElement | null>;
  cancelClose: () => void;
  requestClose: (delayMs?: number) => void;
  /** Set by the trigger handlers: the sub was opened with a key, so its first item gets focus. */
  openedByKeyboard: boolean;
};

export type MenuSubOptions = {
  controlled: boolean;
  defaultOpen?: boolean;
  readOpen: () => boolean;
  onOpenChange?: (open: boolean) => void;
  /** Open state of the menu or submenu that contains this submenu; the sub closes when it turns false. */
  parentOpen?: () => boolean;
};

export type MenuSubTriggerHandlers = {
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  /** Pass the click event: a keyboard activation (Enter / Space) focuses the sub's first item. */
  onClick: (event?: MouseEvent) => void;
  onKeyDown: (event: KeyboardEvent) => void;
};

export function createMenuSubApi(options: MenuSubOptions): MenuSubApi {
  const openLocal = signal(options.defaultOpen ?? false);
  const open = options.controlled ? computed(options.readOpen) : openLocal;
  const set = (next: boolean) => {
    if (!options.controlled) openLocal.value = next;
  };
  const triggerEl = signal<HTMLElement | null>(null);
  let closeTimer: number | undefined;
  function cancelClose() {
    if (closeTimer !== undefined) {
      window.clearTimeout(closeTimer);
      closeTimer = undefined;
    }
  }
  function setOpen(value: boolean) {
    cancelClose();
    set(value);
    options.onOpenChange?.(value);
  }
  function requestClose(delayMs = 100) {
    cancelClose();
    closeTimer = window.setTimeout(() => {
      closeTimer = undefined;
      setOpen(false);
    }, delayMs);
  }
  const parentOpen = options.parentOpen;
  if (parentOpen) {
    effect(() => {
      if (parentOpen()) return;
      untrack(() => {
        if (open.value) setOpen(false);
      });
    });
  }
  onUnmounted(cancelClose);
  return {
    open,
    setOpen,
    triggerEl,
    cancelClose,
    requestClose,
    openedByKeyboard: false,
  };
}

/** Right to left at `el`: its nearest `dir` attribute, else the document's direction. */
function isRtlAt(el: Element | null | undefined): boolean {
  const scope = el?.closest("[dir]");
  if (scope) return scope.getAttribute("dir") === "rtl";
  return readDocumentRtl();
}

/**
 * Hover, click and the arrow key toward the sub (ArrowRight, ArrowLeft in
 * right-to-left layouts) open the sub (never toggle it closed); leaving starts
 * the hover close delay.
 */
export function createMenuSubTriggerHandlers(api: MenuSubApi): MenuSubTriggerHandlers {
  function openSub(byKeyboard: boolean) {
    api.cancelClose();
    if (api.open.value) return;
    api.openedByKeyboard = byKeyboard;
    api.setOpen(true);
  }
  return {
    onMouseEnter: () => openSub(false),
    onMouseLeave: () => api.requestClose(),
    onClick: (event) => openSub(event ? isKeyboardClick(event) : false),
    onKeyDown: (event) => {
      const target = event.currentTarget instanceof Element ? event.currentTarget : api.triggerEl.value;
      if (event.key !== (isRtlAt(target) ? "ArrowLeft" : "ArrowRight")) return;
      event.preventDefault();
      openSub(true);
    },
  };
}

export function isInsideMenuSubContent(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest("[data-slot$='-sub-content']") != null
  );
}

export type MenuSubContentLayerProps = {
  api: MenuSubApi;
  slot: string;
  class?: string;
  children?: SinwanNode;
};

export function MenuSubContentLayer(props: MenuSubContentLayerProps) {
  const contentEl = signal<HTMLElement | null>(null);
  const { style, side } = useAnchorPosition({
    open: props.api.open,
    trigger: props.api.triggerEl,
    content: contentEl,
    placement: "right",
    align: "start",
    gap: 4,
    fallbackSize: { width: 128, height: 120 },
  });
  function subState() {
    return props.api.open.value ? "open" : "closed";
  }
  const focus = useMenuFocus({
    open: () => props.api.open.value,
    content: contentEl,
    trigger: props.api.triggerEl,
    close: () => props.api.setOpen(false),
    openedByKeyboard: () => props.api.openedByKeyboard,
    restoreFromBody: false,
  });
  // The key back toward the parent menu (ArrowLeft, ArrowRight in RTL) and
  // Escape close only this sub; focus returns to its trigger.
  function onKeyDown(event: KeyboardEvent) {
    const el = contentEl.value;
    if (!el) return;
    const back = isRtlAt(el) ? "ArrowRight" : "ArrowLeft";
    if (event.key === back || event.key === "Escape") {
      const from = event.target instanceof Element ? event.target : null;
      if (from && from.closest('[role="menu"]') !== el) return;
      event.preventDefault();
      event.stopPropagation();
      props.api.setOpen(false);
      return;
    }
    focus.onKeyDown(event);
  }
  return (
    <Presence
      present={props.api.open.value}
    >
      <UiPortal>
        <div
          data-slot={props.slot}
          role="menu"
          tabIndex={-1}
          data-state={subState}
          data-side={side.value}
          class={props.class}
          style={style.value}
          onmouseenter={() => props.api.cancelClose()}
          onmouseleave={() => props.api.requestClose()}
          onkeydown={onKeyDown}
          ref={(el: HTMLElement | null) => {
            contentEl.value = el;
          }}
        >
          {props.children}
        </div>
      </UiPortal>
    </Presence>
  );
}
