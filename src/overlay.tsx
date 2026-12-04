import {
  cc,
  getRawProps,
  inject,
  onMounted,
  onUnmounted,
  provide,
  type InjectionKey,
  type SinwanComponent,
  type SinwanNode,
} from "sinwan/component";
import { computed, effect, signal, untrack, type Computed, type Signal } from "sinwan/reactivity";
import { Slot } from "./slot";
import { isControlledProp } from "./internal/controlled";
import { treeId } from "./internal/ids";
import { enterModal } from "./internal/modal";

import {
  Presence,
  UiPortal,
  useAnchorPosition,
  trapFocus,
  type Align,
  type Placement,
} from "./core";
import { isDismissExemptPointerTarget, useDismissLayer } from "./dismiss";
import type { HeadingProps, ParagraphProps } from "./types";

export type OpenApi = {
  open: Signal<boolean> | Computed<boolean>;
  setOpen: (value: boolean) => void;
  triggerEl: ReturnType<typeof signal<HTMLElement | null>>;
  requestClose: (delayMs?: number) => void;
  cancelClose: () => void;
  isHoverOpenBlocked: () => boolean;
  setPointerOverTrigger: (over: boolean) => void;
};

type OpenProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const REOPEN_LOCK_MS = 280;

/**
 * `reopenLockMs`: after a close, opening is ignored for that long (the click
 * that closed a popover must not reopen it through its trigger). Tooltips use
 * 0: hovering back must reopen at once.
 */
function createOpenState(props: OpenProps, component: string, reopenLockMs = REOPEN_LOCK_MS): OpenApi {
  const openLocal = signal(props.defaultOpen ?? false);
  const open = isControlledProp(props, "open", component)
    ? computed(() => Boolean(props.open))
    : openLocal;
  const set = (next: boolean) => {
    if (!("open" in props)) openLocal.value = next;
  };
  let closeTimer: number | undefined;
  let pointerOverTrigger = false;
  let hoverOpenBlocked = false;
  let reopenLockUntil = 0;

  function cancelClose() {
    if (closeTimer !== undefined) {
      window.clearTimeout(closeTimer);
      closeTimer = undefined;
    }
  }

  function setOpen(value: boolean) {
    cancelClose();
    if (value) {
      if (Date.now() < reopenLockUntil) return;
    } else {
      if (pointerOverTrigger) hoverOpenBlocked = true;
      reopenLockUntil = Date.now() + reopenLockMs;
    }
    set(value);
    props.onOpenChange?.(value);
  }

  function requestClose(delayMs = 0) {
    cancelClose();
    closeTimer = window.setTimeout(() => {
      closeTimer = undefined;
      setOpen(false);
    }, delayMs);
  }

  function isHoverOpenBlocked() {
    return hoverOpenBlocked;
  }

  function setPointerOverTrigger(over: boolean) {
    pointerOverTrigger = over;
    if (!over) hoverOpenBlocked = false;
  }

  onUnmounted(cancelClose);

  return {
    open,
    setOpen,
    triggerEl: signal<HTMLElement | null>(null),
    requestClose,
    cancelClose,
    isHoverOpenBlocked,
    setPointerOverTrigger,
  };
}

// ─── Dialog ─────────────────────────────────────────────────

/** A dialog's open state, and whether it is modal. */
export type DialogApi = OpenApi & { modal: boolean };

export const DialogKey: InjectionKey<DialogApi> = Symbol("sinwan-ui.dialog");

export type DialogRootProps = {
  children?: SinwanNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Modal (default): while open, the page does not scroll and screen readers
   * stay in the dialog (the rest of the page is `aria-hidden`). Read at setup.
   */
  modal?: boolean;
};

/** Which title and description name the open dialog (`aria-labelledby` / `aria-describedby`). */
export type DialogLabels = {
  title: Signal<string | null>;
  description: Signal<string | null>;
  baseId: string;
};

export const DialogLabelsKey: InjectionKey<DialogLabels> = Symbol("sinwan-ui.dialog-labels");

export const DialogRoot = cc<DialogRootProps>((props) => {
  const api = createOpenState(props, "DialogRoot");
  provide(DialogKey, { ...api, modal: props.modal ?? true });
  provide(DialogLabelsKey, { title: signal<string | null>(null), description: signal<string | null>(null), baseId: treeId("dialog") });
  return <>{props.children}</>;
});

/** Gives a dialog part its id and makes it the dialog's name or description while mounted. */
function useDialogLabel(part: "title" | "description", id: unknown): string | undefined {
  const labels = inject(DialogLabelsKey, null);
  const own = typeof id === "string" && id !== "" ? id : labels ? `${labels.baseId}-${part}` : undefined;
  if (labels && own) {
    labels[part].value = own;
    onUnmounted(() => {
      if (labels[part].value === own) labels[part].value = null;
    });
  }
  return own;
}

/** The dialog's heading. Inside a `DialogRoot` it names the dialog (`aria-labelledby`). */
export const DialogTitle: SinwanComponent<HeadingProps> = cc<HeadingProps>((props) => {
  const { children, id, ...rest } = getRawProps(props);
  const own = useDialogLabel("title", id);
  return (
    <h2 data-slot="dialog-title" {...rest} id={own}>
      {children}
    </h2>
  );
});

/** The dialog's description. Inside a `DialogRoot` it describes the dialog (`aria-describedby`). */
export const DialogDescription: SinwanComponent<ParagraphProps> = cc<ParagraphProps>((props) => {
  const { children, id, ...rest } = getRawProps(props);
  const own = useDialogLabel("description", id);
  return (
    <p data-slot="dialog-description" {...rest} id={own}>
      {children}
    </p>
  );
});

export const DialogTrigger = cc<{
  children?: SinwanNode;
  class?: string;
  asChild?: boolean;
}>(({ children, class: className, asChild }) => {
  const api = inject(DialogKey)!;
  const onClick = () => {
    api.setOpen(true);
  };
  const ref = (el: HTMLElement | null) => {
    api.triggerEl.value = el;
  };
  function expanded() {
    return api.open.value;
  }
  if (asChild) {
    return (
      <Slot
        class={className}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        onclick={onClick}
        ref={ref}
      >
        {children}
      </Slot>
    );
  }
  return (
    <button
      type="button"
      class={className}
      data-slot="dialog-trigger"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onclick={onClick}
      ref={ref}
    >
      {children}
    </button>
  );
});

export const DialogClose = cc<{
  children?: SinwanNode;
  class?: string;
  asChild?: boolean;
}>(({ children, class: className, asChild }) => {
  const api = inject(DialogKey)!;
  const onClick = () => {
    api.setOpen(false);
  };
  if (asChild) {
    return (
      <Slot class={className} onclick={onClick}>
        {children}
      </Slot>
    );
  }
  return (
    <button
      type="button"
      class={className}
      data-slot="dialog-close"
      onclick={onClick}
    >
      {children}
    </button>
  );
});

export const DialogOverlay = cc<{ class?: string }>(({ class: className }) => {
  const api = inject(DialogKey)!;
  function dismiss() {
    api.setOpen(false);
  }
  function overlayState() {
    return api.open.value ? "open" : "closed";
  }
  return (
    <Presence
      present={api.open.value}
    >
      <UiPortal>
        <div
          data-slot="dialog-overlay"
          data-state={overlayState}
          class={className}
          onclick={dismiss}
        />
      </UiPortal>
    </Presence>
  );
});

/**
 * Whether a closing dialog should hand focus back to what opened it: focus
 * is still inside the dialog, or was lost (`body`, nothing, or a removed
 * element). Focus the app moved elsewhere on purpose (a field to fill next)
 * stays where it is.
 */
function focusIsInsideOrLost(content: HTMLElement | null): boolean {
  const active = document.activeElement;
  if (!active || active === document.body || !active.isConnected) return true;
  return content?.contains(active) ?? false;
}

export const DialogContent = cc<{
  children?: SinwanNode;
  class?: string;
  /** `alertdialog` for a dialog that interrupts to ask for a decision. */
  role?: "dialog" | "alertdialog";
  onEscapeKeyDown?: (e: KeyboardEvent) => void;
  "data-side"?: string;
  "data-size"?: string;
  "data-vaul-drawer-direction"?: string;
  "data-slot"?: string;
  [key: `data-${string}`]: string | undefined;
  [key: `aria-${string}`]: string | boolean | undefined;
}>(
  ({
    children,
    class: className,
    role = "dialog",
    onEscapeKeyDown,
    "data-side": dataSide,
    "data-size": dataSize,
    "data-vaul-drawer-direction": dataDrawerDirection,
    "data-slot": dataSlot = "dialog-content",
    ...dataAttrs
  }) => {
    const api = inject(DialogKey)!;
    const labels = inject(DialogLabelsKey, null);
    let contentEl: HTMLElement | null = null;
    let previousFocus: HTMLElement | null = null;
    // Only the topmost open layer handles Escape and Tab.
    const layer = useDismissLayer(() => api.open.value);
    // A modal dialog locks page scroll and hides the page from screen readers while open.
    const contentNode = signal<HTMLElement | null>(null);
    let releaseModal: (() => void) | undefined;
    const release = () => {
      releaseModal?.();
      releaseModal = undefined;
    };
    if (api.modal) {
      effect(() => {
        const node = api.open.value ? contentNode.value : null;
        untrack(() => {
          if (node && !releaseModal) releaseModal = enterModal(node);
          if (!node) release();
        });
      });
      onUnmounted(release);
    }

    onMounted(() => {
      function onKey(e: KeyboardEvent) {
        if (!api.open.value || !layer.isTop()) return;
        if (e.key === "Escape") {
          onEscapeKeyDown?.(e);
          if (!e.defaultPrevented) api.setOpen(false);
        }
        if (contentEl) trapFocus(e, contentEl);
      }
      function cleanup() {
        document.removeEventListener("keydown", onKey);
      }
      document.addEventListener("keydown", onKey);
      onUnmounted(cleanup);
    });

    function contentState() {
      return api.open.value ? "open" : "closed";
    }
    return (
      <Presence
        present={api.open.value}
      >
        <UiPortal>
          <div
            aria-labelledby={function labelledBy() {
              return labels?.title.value ?? undefined;
            }}
            aria-describedby={function describedBy() {
              return labels?.description.value ?? undefined;
            }}
            {...dataAttrs}
            role={role}
            aria-modal="true"
            data-slot={dataSlot}
            data-state={contentState}
            data-side={dataSide}
            data-size={dataSize}
            data-vaul-drawer-direction={dataDrawerDirection}
            class={className}
            ref={function contentRef(el: HTMLElement | null) {
              contentNode.value = el;
              if (el) {
                contentEl = el;
                previousFocus = document.activeElement as HTMLElement | null;
                el.focus?.();
                return;
              }
              const closing = contentEl;
              const restore = previousFocus;
              contentEl = null;
              previousFocus = null;
              if (restore && focusIsInsideOrLost(closing)) restore.focus?.();
            }}
            tabIndex={-1}
            onclick={function stopBubble(e: MouseEvent) {
              e.stopPropagation();
            }}
          >
            {children}
          </div>
        </UiPortal>
      </Presence>
    );
  },
);

// ─── Collapsible ────────────────────────────────────────────

export const CollapsibleKey: InjectionKey<{
  open: Signal<boolean> | Computed<boolean>;
  setOpen: (v: boolean) => void;
}> = Symbol("sinwan-ui.collapsible");

export const CollapsibleRoot = cc<{
  children?: SinwanNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  class?: string;
}>((props) => {
  const openLocal = signal(props.defaultOpen ?? false);
  const open =
    isControlledProp(props, "open", "CollapsibleRoot") ? computed(() => Boolean(props.open)) : openLocal;
  const set = (next: boolean) => {
    if (!("open" in props)) openLocal.value = next;
  };
  provide(CollapsibleKey, {
    open,
    setOpen: function setOpen(v: boolean) {
      set(v);
      props.onOpenChange?.(v);
    },
  });
  return (
    <div
      data-slot="collapsible"
      data-state={function stateAttr() {
        return open.value ? "open" : "closed";
      }}
      class={props.class}
    >
      {props.children}
    </div>
  );
});

export const CollapsibleTrigger = cc<{
  children?: SinwanNode;
  class?: string;
  asChild?: boolean;
}>(({ children, class: className, asChild }) => {
  const api = inject(CollapsibleKey)!;
  const toggle = () => {
    api.setOpen(!api.open.value);
  };
  function expanded() {
    return api.open.value;
  }
  if (asChild) {
    return (
      <Slot class={className} aria-expanded={expanded} onclick={toggle}>
        {children}
      </Slot>
    );
  }
  return (
    <button
      type="button"
      class={className}
      data-slot="collapsible-trigger"
      aria-expanded={expanded}
      onclick={toggle}
    >
      {children}
    </button>
  );
});

export const CollapsibleContent = cc<{
  children?: SinwanNode;
  class?: string;
}>(({ children, class: className }) => {
  const api = inject(CollapsibleKey)!;
  function stateAttr() {
    return api.open.value ? "open" : "closed";
  }
  function bindContent(el: HTMLElement | null) {
    if (el == null) return;
    const node = el;
    function measure() {
      const inner = node.firstElementChild;
      const height =
        inner instanceof HTMLElement ? inner.scrollHeight : node.scrollHeight;
      node.style.setProperty(
        "--radix-collapsible-content-height",
        `${height}px`,
      );
    }
    measure();
    requestAnimationFrame(measure);
  }
  return (
    <Presence
      present={api.open.value}
    >
      <div
        data-slot="collapsible-content"
        data-state={stateAttr}
        class={className}
        ref={bindContent}
      >
        {children}
      </div>
    </Presence>
  );
});

// ─── Popover / floating ─────────────────────────────────────

export const PopoverKey: InjectionKey<
  OpenApi & { placement: Placement; align: Align }
> = Symbol("sinwan-ui.popover");

export const PopoverRoot = cc<{
  children?: SinwanNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  placement?: Placement;
  align?: Align;
}>((props) => {
  const api = createOpenState(props, "PopoverRoot");
  provide(PopoverKey, {
    ...api,
    placement: props.placement ?? "bottom",
    align: props.align ?? "center",
  });
  return <>{props.children}</>;
});

export const PopoverTrigger = cc<{
  children?: SinwanNode;
  class?: string;
  asChild?: boolean;
}>(({ children, class: className, asChild }) => {
  const api = inject(PopoverKey)!;
  function onClick() {
    api.setOpen(!api.open.value);
  }
  const ref = (el: HTMLElement | null) => {
    api.triggerEl.value = el;
  };
  function expanded() {
    return api.open.value;
  }
  if (asChild) {
    return (
      <Slot
        class={className}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        onclick={onClick}
        ref={ref}
      >
        {children}
      </Slot>
    );
  }
  return (
    <button
      type="button"
      class={className}
      data-slot="popover-trigger"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onclick={onClick}
      ref={ref}
    >
      {children}
    </button>
  );
});

export const PopoverContent = cc<{
  children?: SinwanNode;
  class?: string;
  side?: Placement;
  align?: Align;
  sideOffset?: number;
  onmouseenter?: (event: MouseEvent) => void;
  onmouseleave?: (event: MouseEvent) => void;
}>(
  ({
    children,
    class: className,
    side,
    align,
    sideOffset = 8,
    onmouseenter,
    onmouseleave,
  }) => {
    const api = inject(PopoverKey)!;
    const contentEl = signal<HTMLElement | null>(null);
    const layer = useDismissLayer(() => api.open.value);
    const { style, side: resolvedSide } = useAnchorPosition({
      open: api.open,
      trigger: api.triggerEl,
      content: contentEl,
      placement: side ?? api.placement,
      align: align ?? api.align,
      gap: sideOffset,
      fallbackSize: { width: 240, height: 160 },
    });

    onMounted(() => {
      function onDoc(e: MouseEvent) {
        if (!api.open.value) return;
        const t = e.target;
        if (
          (t instanceof Node && api.triggerEl.value?.contains(t)) ||
          isDismissExemptPointerTarget(t)
        ) {
          return;
        }
        api.setOpen(false);
      }
      function onKey(e: KeyboardEvent) {
        // Open (not closing) and the topmost layer: a popover in a dialog
        // closes alone, and a closing one does not report again.
        if (e.key === "Escape" && api.open.value && layer.isTop()) {
          api.setOpen(false);
        }
      }
      document.addEventListener("pointerdown", onDoc);
      document.addEventListener("keydown", onKey);
      onUnmounted(() => {
        document.removeEventListener("pointerdown", onDoc);
        document.removeEventListener("keydown", onKey);
      });
    });

    function popoverState() {
      return api.open.value ? "open" : "closed";
    }
    return (
      <Presence
        present={api.open.value}
      >
        <UiPortal>
          <div
            data-slot="popover-content"
            data-state={popoverState}
            data-side={resolvedSide.value}
            class={className}
            style={style.value}
            role="dialog"
            onmouseenter={onmouseenter}
            onmouseleave={onmouseleave}
            ref={(el: HTMLElement | null) => {
              contentEl.value = el;
            }}
          >
            {children}
          </div>
        </UiPortal>
      </Presence>
    );
  },
);

// ─── Tooltip ────────────────────────────────────────────────

/** Close delay when the pointer leaves the trigger or the tooltip (so it can be hovered). */
const TOOLTIP_CLOSE_MS = 100;

/** A tooltip's open state, its delay and the id that describes its trigger. */
export type TooltipApi = OpenApi & {
  /** Opens after the delay (pointer); `cancelOpen` drops a pending open. */
  scheduleOpen: () => void;
  cancelOpen: () => void;
  /** The content's id, for the trigger's `aria-describedby` while open. */
  contentId: string;
};

export const TooltipKey: InjectionKey<TooltipApi> = Symbol("sinwan-ui.tooltip");

/** The provider's default delay for the tooltips inside it. */
export const TooltipProviderKey: InjectionKey<{ delayDuration: number }> = Symbol("sinwan-ui.tooltip-provider");

export const TooltipProvider = cc<{
  children?: SinwanNode;
  /** Milliseconds between the pointer entering a trigger and the tooltip opening (default 0). Focus opens at once. */
  delayDuration?: number;
}>((props) => {
  provide(TooltipProviderKey, { delayDuration: props.delayDuration ?? 0 });
  return <>{props.children}</>;
});

export const TooltipRoot = cc<{
  children?: SinwanNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Overrides the provider's `delayDuration`. */
  delayDuration?: number;
}>((props) => {
  const api = createOpenState(props, "TooltipRoot", 0);
  const provider = inject(TooltipProviderKey, null);
  let openTimer: number | undefined;
  const cancelOpen = () => {
    if (openTimer !== undefined) {
      window.clearTimeout(openTimer);
      openTimer = undefined;
    }
  };
  const scheduleOpen = () => {
    api.cancelClose();
    cancelOpen();
    if (api.open.value) return;
    const delay = props.delayDuration ?? provider?.delayDuration ?? 0;
    if (delay <= 0) {
      api.setOpen(true);
      return;
    }
    openTimer = window.setTimeout(() => {
      openTimer = undefined;
      api.setOpen(true);
    }, delay);
  };
  onUnmounted(cancelOpen);
  provide(TooltipKey, { ...api, scheduleOpen, cancelOpen, contentId: treeId("tooltip") });
  return <>{props.children}</>;
});

export const TooltipTrigger = cc<{
  children?: SinwanNode;
  class?: string;
  asChild?: boolean;
}>(({ children, class: className, asChild }) => {
  const api = inject(TooltipKey)!;
  const handlers = {
    onmouseenter: () => api.scheduleOpen(),
    // Leaving starts a short close delay, so the pointer can reach the tooltip.
    onmouseleave: () => {
      api.cancelOpen();
      if (api.open.value) api.requestClose(TOOLTIP_CLOSE_MS);
    },
    onfocus: () => {
      api.cancelOpen();
      api.cancelClose();
      api.setOpen(true);
    },
    onblur: () => {
      api.cancelOpen();
      if (api.open.value) api.setOpen(false);
    },
    ref: (el: HTMLElement | null) => {
      api.triggerEl.value = el;
    },
    "aria-describedby": () => (api.open.value ? api.contentId : undefined),
  };
  if (asChild) {
    return (
      <Slot class={className} {...handlers}>
        {children}
      </Slot>
    );
  }
  return (
    <button
      type="button"
      class={className}
      data-slot="tooltip-trigger"
      {...handlers}
    >
      {children}
    </button>
  );
});

export const TooltipContent = cc<{
  children?: SinwanNode;
  class?: string;
  side?: Placement;
  sideOffset?: number;
}>(({ children, class: className, side = "top", sideOffset = 8 }) => {
  const api = inject(TooltipKey)!;
  const contentEl = signal<HTMLElement | null>(null);
  const layer = useDismissLayer(() => api.open.value);
  const { style, side: resolvedSide } = useAnchorPosition({
    open: api.open,
    trigger: api.triggerEl,
    content: contentEl,
    placement: side,
    align: "center",
    gap: sideOffset,
    fallbackSize: { width: 120, height: 32 },
  });

  onMounted(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && api.open.value && layer.isTop()) {
        api.cancelOpen();
        api.setOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    onUnmounted(() => document.removeEventListener("keydown", onKey));
  });

  function tooltipState() {
    return api.open.value ? "open" : "closed";
  }
  return (
    <Presence
      present={api.open.value}
    >
      <UiPortal>
        <div
          role="tooltip"
          id={api.contentId}
          data-slot="tooltip-content"
          data-state={tooltipState}
          data-side={resolvedSide.value}
          class={className}
          style={style.value}
          onmouseenter={() => api.cancelClose()}
          onmouseleave={() => {
            if (api.open.value) api.requestClose(TOOLTIP_CLOSE_MS);
          }}
          ref={(el: HTMLElement | null) => {
            contentEl.value = el;
          }}
        >
          {children}
        </div>
      </UiPortal>
    </Presence>
  );
});
