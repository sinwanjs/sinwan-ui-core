/**
 * Regressions for the sinwan-ui-registry doc findings that belong in
 * sinwan-ui-core: trigger ARIA with `asChild` (F7) and keyboard menus (F11).
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { signal } from "sinwan/reactivity";
import {
  CollapsibleContent,
  CollapsibleRoot,
  CollapsibleTrigger,
  DialogContent,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  PopoverContent,
  PopoverRoot,
  PopoverTrigger,
} from "../src/overlay";
import {
  focusMenuItem,
  getMenuItems,
  handleMenuKeyDown,
  isKeyboardClick,
  useMenuFocus,
} from "../src/menu";
import { createMenuSubApi, createMenuSubTriggerHandlers, MenuSubContentLayer } from "../src/menu-sub";
import { usePartId } from "../src/core";
import { mountUi, setupDom, teardownDom } from "./helpers";

beforeEach(() => setupDom());
afterEach(() => teardownDom());

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("F7 — trigger ARIA", () => {
  test("CollapsibleTrigger asChild keeps aria-expanded (the child keeps its own data-slot)", async () => {
    const view = mountUi(() => (
      <CollapsibleRoot>
        <CollapsibleTrigger asChild>
          <button type="button" id="t" data-slot="button">Toggle</button>
        </CollapsibleTrigger>
        <CollapsibleContent>Body</CollapsibleContent>
      </CollapsibleRoot>
    ));
    const trigger = view.query("#t");
    expect(trigger?.getAttribute("aria-expanded")).toBe("false");
    expect(trigger?.getAttribute("data-slot")).toBe("button");
    view.click("#t");
    await tick();
    expect(trigger?.getAttribute("aria-expanded")).toBe("true");
    view.unmount();
  });

  test("PopoverTrigger has aria-haspopup and keeps aria-expanded with asChild", async () => {
    const view = mountUi(() => (
      <div>
        <PopoverRoot>
          <PopoverTrigger asChild>
            <button type="button" id="p">Open</button>
          </PopoverTrigger>
          <PopoverContent>Panel</PopoverContent>
        </PopoverRoot>
        <PopoverRoot>
          <PopoverTrigger>Plain</PopoverTrigger>
          <PopoverContent>Panel 2</PopoverContent>
        </PopoverRoot>
      </div>
    ));
    const trigger = view.query("#p");
    const plain = view.query('[data-slot="popover-trigger"]:not(#p)');
    expect(trigger?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(plain?.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger?.getAttribute("aria-expanded")).toBe("false");
    view.click("#p");
    await tick();
    expect(trigger?.getAttribute("aria-expanded")).toBe("true");
    view.unmount();
  });

  test("DialogTrigger announces the dialog it opens, with or without asChild", async () => {
    const open = signal(false);
    const view = mountUi(() => (
      <div>
        <DialogRoot open={open.value} onOpenChange={(next) => (open.value = next)}>
          <DialogTrigger>Plain</DialogTrigger>
          <DialogContent>
            <DialogTitle>Title</DialogTitle>
          </DialogContent>
        </DialogRoot>
        <DialogRoot>
          <DialogTrigger asChild>
            <button type="button" id="d">Child</button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Other</DialogTitle>
          </DialogContent>
        </DialogRoot>
      </div>
    ));
    const plain = view.query('[data-slot="dialog-trigger"]:not(#d)');
    const child = view.query("#d");
    for (const trigger of [plain, child]) {
      expect(trigger?.getAttribute("aria-haspopup")).toBe("dialog");
      expect(trigger?.getAttribute("aria-expanded")).toBe("false");
    }
    open.value = true;
    await tick();
    expect(plain?.getAttribute("aria-expanded")).toBe("true");
    open.value = false;
    await tick();
    view.unmount();
  });
});

function menuFixture(): HTMLElement {
  const menu = document.createElement("div");
  menu.setAttribute("role", "menu");
  menu.innerHTML = `
    <button role="menuitem">Apple</button>
    <button role="menuitem" disabled>Banana</button>
    <button role="menuitemcheckbox">Cherry</button>
    <button role="menuitem" data-disabled="">Date</button>
    <button role="menuitemradio">Avocado</button>
    <div role="menu"><button role="menuitem">Nested</button></div>`;
  document.body.appendChild(menu);
  return menu;
}

function key(target: Element, name: string): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

describe("F11 — menu keyboard helpers", () => {
  test("getMenuItems lists the menu's own enabled items", () => {
    const menu = menuFixture();
    expect(getMenuItems(menu).map((item) => item.textContent)).toEqual(["Apple", "Cherry", "Avocado"]);
  });

  test("arrows wrap, Home/End jump, a letter jumps to the next match, Tab reports", () => {
    const menu = menuFixture();
    let tabbed = 0;
    menu.addEventListener("keydown", (event) => handleMenuKeyDown(event, menu, { onTab: () => tabbed++ }));
    expect(focusMenuItem(menu, "first")).toBe(true);
    const active = () => document.activeElement?.textContent;
    expect(active()).toBe("Apple");
    expect(key(document.activeElement!, "ArrowDown").defaultPrevented).toBe(true);
    expect(active()).toBe("Cherry");
    key(document.activeElement!, "ArrowUp");
    key(document.activeElement!, "ArrowUp");
    expect(active()).toBe("Avocado");
    key(document.activeElement!, "ArrowDown");
    expect(active()).toBe("Apple");
    key(document.activeElement!, "End");
    expect(active()).toBe("Avocado");
    key(document.activeElement!, "Home");
    expect(active()).toBe("Apple");
    key(document.activeElement!, "a");
    expect(active()).toBe("Avocado");
    key(document.activeElement!, "c");
    expect(active()).toBe("Cherry");
    expect(key(document.activeElement!, "Tab").defaultPrevented).toBe(false);
    expect(tabbed).toBe(1);
    const nested = menu.querySelector<HTMLElement>(":scope > div[role=menu] > button")!;
    nested.focus();
    expect(handleMenuKeyDown(new KeyboardEvent("keydown", { key: "ArrowDown" }), menu)).toBe(false);
    expect(focusMenuItem(document.createElement("div"), "last")).toBe(false);
  });

  test("isKeyboardClick tells keyboard activation (detail 0) from a pointer click", () => {
    expect(isKeyboardClick(new MouseEvent("click", { detail: 0 }))).toBe(true);
    expect(isKeyboardClick(new MouseEvent("click", { detail: 1 }))).toBe(false);
  });

  test("useMenuFocus moves focus in on open and back to the trigger on close", async () => {
    const open = signal(false);
    const content = signal<HTMLElement | null>(null);
    const trigger = signal<HTMLElement | null>(null);
    let focus: ReturnType<typeof useMenuFocus> | null = null;
    const view = mountUi(() => {
      focus = useMenuFocus({
        open: () => open.value,
        content,
        trigger,
        close: () => (open.value = false),
      });
      return (
        <div>
          <button type="button" id="trigger" ref={(el: HTMLElement | null) => (trigger.value = el)}>
            Menu
          </button>
          <div
            role="menu"
            tabIndex={-1}
            id="menu"
            ref={(el: HTMLElement | null) => (content.value = el)}
            onkeydown={(event: KeyboardEvent) => focus?.onKeyDown(event)}
          >
            <button role="menuitem">One</button>
            <button role="menuitem">Two</button>
          </div>
        </div>
      );
    });
    view.query("#trigger")!.focus();
    focus!.markOpenedByKeyboard(new MouseEvent("click", { detail: 1 }));
    open.value = true;
    await tick();
    expect(document.activeElement?.id).toBe("menu");
    key(document.activeElement!, "ArrowDown");
    expect(document.activeElement?.textContent).toBe("One");
    open.value = false;
    await tick();
    expect(document.activeElement?.id).toBe("trigger");

    focus!.markOpenedByKeyboard(new MouseEvent("click", { detail: 0 }));
    open.value = true;
    await tick();
    expect(document.activeElement?.textContent).toBe("One");
    key(document.activeElement!, "Tab");
    await tick();
    expect(open.value).toBe(false);
    view.unmount();
  });
});

describe("F11 — keyboard submenus", () => {
  test("ArrowRight opens the sub and focuses its first item; ArrowLeft goes back", async () => {
    let api: ReturnType<typeof createMenuSubApi> | null = null;
    const view = mountUi(() => {
      api = createMenuSubApi({ controlled: false, readOpen: () => false });
      const handlers = createMenuSubTriggerHandlers(api);
      return (
        <div role="menu">
          <button
            role="menuitem"
            id="sub-trigger"
            ref={(el: HTMLElement | null) => (api!.triggerEl.value = el)}
            onkeydown={handlers.onKeyDown}
          >
            More
          </button>
          <MenuSubContentLayer api={api} slot="test-sub-content">
            <button role="menuitem">Sub one</button>
            <button role="menuitem">Sub two</button>
          </MenuSubContentLayer>
        </div>
      );
    });
    const trigger = view.query("#sub-trigger")!;
    trigger.focus();
    key(trigger, "ArrowRight");
    await tick();
    const sub = document.querySelector('[data-slot="test-sub-content"]');
    expect(sub?.getAttribute("role")).toBe("menu");
    expect(document.activeElement?.textContent).toBe("Sub one");
    key(document.activeElement!, "ArrowDown");
    expect(document.activeElement?.textContent).toBe("Sub two");
    key(document.activeElement!, "ArrowLeft");
    await tick();
    expect(api!.open.value).toBe(false);
    expect(document.activeElement?.id).toBe("sub-trigger");

    key(trigger, "ArrowRight");
    await tick();
    const escape = key(document.activeElement!, "Escape");
    await tick();
    expect(escape.defaultPrevented).toBe(true);
    expect(api!.open.value).toBe(false);
    expect(document.activeElement?.id).toBe("sub-trigger");
    view.unmount();
  });

  test("Enter / Space on the trigger (a click with detail 0) focuses the first item; Tab closes the sub", async () => {
    let api: ReturnType<typeof createMenuSubApi> | null = null;
    const view = mountUi(() => {
      api = createMenuSubApi({ controlled: false, readOpen: () => false });
      const handlers = createMenuSubTriggerHandlers(api);
      return (
        <div role="menu">
          <button
            role="menuitem"
            id="sub-trigger"
            ref={(el: HTMLElement | null) => (api!.triggerEl.value = el)}
            onclick={(event: MouseEvent) => handlers.onClick(event)}
          >
            More
          </button>
          <MenuSubContentLayer api={api} slot="test-sub-content">
            <button role="menuitem">Sub one</button>
          </MenuSubContentLayer>
        </div>
      );
    });
    view.query("#sub-trigger")!.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    await tick();
    expect(document.activeElement?.textContent).toBe("Sub one");
    key(document.activeElement!, "Tab");
    await tick();
    expect(api!.open.value).toBe(false);
    view.unmount();
  });
});

describe("usePartId", () => {
  test("gives an id per prefix (one call per prefix in a component)", () => {
    const ids: string[] = [];
    const view = mountUi(() => {
      ids.push(usePartId("listbox"));
      ids.push(usePartId("option"));
      return <span />;
    });
    expect(ids[0]?.startsWith("sinwan-ui-listbox-")).toBe(true);
    expect(ids[1]?.startsWith("sinwan-ui-option-")).toBe(true);
    view.unmount();
  });
});
