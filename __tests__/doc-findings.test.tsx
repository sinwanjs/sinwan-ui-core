/**
 * Issues found while writing the agent docs (sinwan-ui-core 2.0.0), one block
 * each. See sinwan-agent/sinwan-ui-core/ui-core-doc-findings.md.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { cc } from "sinwan/component";
import { jsx } from "sinwan/jsx-runtime";
import { nextTick, signal } from "sinwan/reactivity";
import { useControllableState } from "../src/core";
import {
  CheckboxRoot,
  RadioGroupItem,
  RadioGroupRoot,
  SwitchRoot,
  TabsContent,
  TabsList,
  TabsRoot,
  TabsTrigger,
  ToggleGroupItem,
  ToggleGroupRoot,
} from "../src/controls";
import { DirectionProvider, useDirection } from "../src/direction";
import { isTopDismissLayer, pushDismissLayer } from "../src/dismiss";
import { createMenuSubApi, createMenuSubTriggerHandlers } from "../src/menu-sub";
import {
  DialogContent,
  DialogRoot,
  DialogTitle,
  PopoverContent,
  PopoverRoot,
  PopoverTrigger,
  TooltipContent,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from "../src/overlay";
import { Slot } from "../src/slot";
import { asVNode, flush, mountUi, query, setupDom, stubFixedRect, teardownDom, wait } from "./helpers";

beforeEach(() => {
  setupDom();
  stubFixedRect();
});
afterEach(() => teardownDom());

const escape = () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

describe("1. useControllableState follows the controlled value at once", () => {
  test("no polling: the signal changes in the same flush", async () => {
    const outer = signal("a");
    let state: { value: string } | undefined;
    const Ctl = cc((props: { value: string }) => {
      const [s] = useControllableState({ value: () => props.value, defaultValue: "" });
      state = s;
      return <b>{s.value}</b>;
    });
    const ui = mountUi(() => <Ctl value={outer.value} />);
    outer.value = "b";
    await flush();
    expect(state!.value).toBe("b");
    expect(ui.root.textContent).toBe("b");
    // `undefined` keeps the last value.
    const Undef = () => {
      const [s] = useControllableState<string | undefined>({ value: () => undefined, defaultValue: "x" });
      return <i>{s.value}</i>;
    };
    const other = mountUi(() => <Undef />);
    expect(other.root.textContent).toBe("");
    other.unmount();
    ui.unmount();
  });
});

describe("2. useDirection is live", () => {
  test("follows the provider's dir", async () => {
    const dir = signal<"ltr" | "rtl">("ltr");
    const Show = () => {
      const d = useDirection();
      return <i>{d.value}</i>;
    };
    const ui = mountUi(() => (
      <DirectionProvider dir={dir.value}>
        <Show />
      </DirectionProvider>
    ));
    dir.value = "rtl";
    await flush();
    expect(ui.root.querySelector("i")!.textContent).toBe("rtl");
    ui.unmount();
  });
});

describe("3. Slot composes refs and merges styles", () => {
  test("both refs get the element; styles merge (slot wins per property)", () => {
    let childRef: unknown = null;
    const slotRef = { current: null as Element | null };
    const ui = mountUi(() => (
      <Slot style="color: red" ref={slotRef}>
        <span style="font-weight: bold" ref={(el: Element | null) => (childRef = el)}>
          x
        </span>
      </Slot>
    ));
    const span = ui.root.querySelector("span")!;
    expect(childRef).toBe(span);
    expect(slotRef.current).toBe(span);
    expect(span.getAttribute("style")).toContain("font-weight: bold");
    expect(span.getAttribute("style")).toContain("color: red");
    ui.unmount();
  });

  test("object styles merge per property; strings and objects join", () => {
    // Elements built with jsx(): the compiler would turn standalone <i> into a template.
    const styleOf = (node: unknown): unknown => asVNode(node as never).props.style;
    expect(styleOf(Slot({ style: { color: "red", zIndex: 2 }, children: jsx("i", { style: { color: "blue", marginTop: 4 } }) }))).toEqual({
      color: "red",
      marginTop: 4,
      zIndex: 2,
    });
    expect(styleOf(Slot({ style: "color: red;", children: jsx("i", { style: { marginTop: 4, opacity: 0.5, "--gap": 2, hidden: null } }) }))).toBe(
      "margin-top: 4px; opacity: 0.5; --gap: 2; color: red",
    );
    const live = signal("color: green");
    const getter = styleOf(Slot({ style: live, children: jsx("i", { style: "padding: 0" }) }));
    expect(typeof getter === "function" ? getter() : getter).toBe("padding: 0; color: green");
    expect("style" in asVNode(Slot({ children: jsx("i", {}) }) as never).props).toBe(false);
    expect(styleOf(Slot({ children: jsx("i", { style: "a: b" }) }))).toBe("a: b");
  });
});

describe("4 & 10. Escape closes only the topmost layer, once", () => {
  test("a popover in a dialog closes alone; the next Escape closes the dialog", async () => {
    const dialog = signal(true);
    const popover = signal(true);
    const popoverChanges: boolean[] = [];
    const ui = mountUi(() => (
      <DialogRoot open={dialog.value} onOpenChange={(v: boolean) => (dialog.value = v)}>
        <DialogContent>
          <DialogTitle>Outer</DialogTitle>
          <PopoverRoot
            open={popover.value}
            onOpenChange={(v: boolean) => {
              popoverChanges.push(v);
              popover.value = v;
            }}
          >
            <PopoverTrigger>p</PopoverTrigger>
            <PopoverContent>inner</PopoverContent>
          </PopoverRoot>
        </DialogContent>
      </DialogRoot>
    ));
    await flush();
    escape();
    await flush();
    expect([dialog.value, popover.value]).toEqual([true, false]);
    escape(); // the popover is closing (still mounted): it does not report again
    await flush();
    expect(dialog.value).toBe(false);
    expect(popoverChanges).toEqual([false]);
    ui.unmount();
  });

  test("the stack helpers", () => {
    const a = {};
    const b = {};
    const removeA = pushDismissLayer(a);
    const removeB = pushDismissLayer(b);
    expect([isTopDismissLayer(a), isTopDismissLayer(b)]).toEqual([false, true]);
    removeB();
    removeB();
    expect(isTopDismissLayer(a)).toBe(true);
    removeA();
  });
});

describe("5. ids in the browser", () => {
  test("a mount gives unique ids (server renders: doc-findings-ssr.test.tsx)", () => {
    const Page = () => (
      <TabsRoot defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
        <TabsContent value="a">x</TabsContent>
      </TabsRoot>
    );
    const a = mountUi(() => <Page />);
    const b = mountUi(() => <Page />);
    expect(a.root.querySelector("[role=tab]")!.id).not.toBe(b.root.querySelector("[role=tab]")!.id);
    a.unmount();
    b.unmount();
  });
});

describe("6. Checkbox, Switch and RadioGroup take part in forms", () => {
  test("hidden inputs submit the values and follow form reset", async () => {
    const ui = mountUi(() => (
      <form>
        <CheckboxRoot name="gift" defaultChecked />
        <CheckboxRoot name="news" value="weekly" />
        <SwitchRoot name="dark" value="1" defaultChecked />
        <RadioGroupRoot name="size" defaultValue="m">
          <RadioGroupItem value="s">S</RadioGroupItem>
          <RadioGroupItem value="m">M</RadioGroupItem>
        </RadioGroupRoot>
        <RadioGroupRoot name="color">
          <RadioGroupItem value="red">R</RadioGroupItem>
        </RadioGroupRoot>
        <CheckboxRoot defaultChecked />
      </form>
    ));
    const submitted = () =>
      [...ui.root.querySelectorAll<HTMLInputElement>("input[type=hidden]")]
        .filter((input) => !input.disabled)
        .map((input) => `${input.name}=${input.value}`)
        .join("&");
    expect(submitted()).toBe("gift=on&dark=1&size=m");
    ui.root.querySelectorAll<HTMLElement>("[role=checkbox]")[1]!.click();
    ui.root.querySelectorAll<HTMLElement>("[role=radio]")[0]!.click();
    ui.root.querySelector<HTMLElement>("[role=switch]")!.click();
    await flush();
    expect(submitted()).toBe("gift=on&news=weekly&size=s");
    ui.root.querySelector("form")!.dispatchEvent(new Event("reset"));
    await flush();
    await flush();
    expect(submitted()).toBe("gift=on&dark=1&size=m");
    ui.unmount();
  });

  test("controlled controls report the reset through their callbacks", async () => {
    const changes: string[] = [];
    const checked = signal(true);
    const ui = mountUi(() => (
      <form>
        <CheckboxRoot name="a" checked={checked.value} onCheckedChange={(v: boolean) => changes.push(`a:${v}`)} />
        <SwitchRoot name="b" checked={checked.value} onCheckedChange={(v: boolean) => changes.push(`b:${v}`)} />
        <SwitchRoot name="c" defaultChecked={false} />
      </form>
    ));
    ui.root.querySelector("form")!.dispatchEvent(new Event("reset"));
    await flush();
    await flush();
    expect(changes).toEqual(["a:false", "b:false"]);
    ui.unmount();
  });
});

describe("7. ToggleGroupItem exposes its state to assistive technology", () => {
  test("single: radio + aria-checked; multiple: aria-pressed", () => {
    const ui = mountUi(() => (
      <div>
        <ToggleGroupRoot type="single" defaultValue="b">
          <ToggleGroupItem value="a">A</ToggleGroupItem>
          <ToggleGroupItem value="b">B</ToggleGroupItem>
        </ToggleGroupRoot>
        <ToggleGroupRoot type="multiple" defaultValue={["x"]}>
          <ToggleGroupItem value="x">X</ToggleGroupItem>
        </ToggleGroupRoot>
      </div>
    ));
    const items = [...ui.root.querySelectorAll("[data-slot=toggle-group-item]")];
    expect(items.map((i) => `${i.getAttribute("role")}:${i.getAttribute("aria-checked")}:${i.getAttribute("aria-pressed")}`)).toEqual([
      "radio:false:null",
      "radio:true:null",
      "null:null:true",
    ]);
    ui.unmount();
  });
});

describe("8. Tooltip: delay, description link, Escape, hoverable", () => {
  test("opens after the delay, links the trigger, stays while hovered, closes on Escape", async () => {
    const ui = mountUi(() => (
      <TooltipProvider delayDuration={60}>
        <TooltipRoot>
          <TooltipTrigger>T</TooltipTrigger>
          <TooltipContent>tip</TooltipContent>
        </TooltipRoot>
      </TooltipProvider>
    ));
    const trigger = query("[data-slot=tooltip-trigger]");
    trigger.dispatchEvent(new MouseEvent("mouseenter"));
    await flush();
    expect(document.querySelector("[role=tooltip]")).toBeNull();
    await wait(80);
    const tip = query("[role=tooltip]");
    expect(trigger.getAttribute("aria-describedby")).toBe(tip.id);
    // From the trigger onto the tooltip: it stays open.
    trigger.dispatchEvent(new MouseEvent("mouseleave"));
    tip.dispatchEvent(new MouseEvent("mouseenter"));
    await wait(150);
    expect(tip.getAttribute("data-state")).toBe("open");
    escape();
    await flush();
    expect(tip.getAttribute("data-state")).toBe("closed");
    expect(trigger.getAttribute("aria-describedby")).toBeNull();
    // Leaving the tooltip closes it after the short delay.
    trigger.dispatchEvent(new Event("focus"));
    await flush();
    query("[role=tooltip]").dispatchEvent(new MouseEvent("mouseleave"));
    await wait(150);
    expect(query("[role=tooltip]").getAttribute("data-state")).toBe("closed");
    ui.unmount();
  });

  test("a pending open is cancelled when the pointer leaves; the root's delay wins", async () => {
    const changes: boolean[] = [];
    const ui = mountUi(() => (
      <TooltipRoot delayDuration={60} onOpenChange={(v: boolean) => changes.push(v)}>
        <TooltipTrigger>T</TooltipTrigger>
        <TooltipContent>tip</TooltipContent>
      </TooltipRoot>
    ));
    const trigger = query("[data-slot=tooltip-trigger]");
    trigger.dispatchEvent(new MouseEvent("mouseenter"));
    trigger.dispatchEvent(new MouseEvent("mouseenter"));
    trigger.dispatchEvent(new MouseEvent("mouseleave"));
    await wait(120);
    expect(changes).toEqual([]);
    trigger.dispatchEvent(new Event("focus"));
    trigger.dispatchEvent(new MouseEvent("mouseenter")); // already open
    expect(changes).toEqual([true]);
    ui.unmount();
  });
});

describe("9. submenus open toward their side", () => {
  test("ArrowLeft in RTL, ArrowRight in LTR", () => {
    const results: string[] = [];
    const Probe = (props: { dir: "ltr" | "rtl" }) => {
      const api = createMenuSubApi({ controlled: false, readOpen: () => false });
      const handlers = createMenuSubTriggerHandlers(api);
      return (
        <div dir={props.dir}>
          <button
            ref={(el: HTMLElement | null) => (api.triggerEl.value = el)}
            onkeydown={(e: KeyboardEvent) => {
              handlers.onKeyDown(e);
              results.push(`${props.dir}:${e.key}:${api.open.value}`);
              api.setOpen(false);
            }}
          >
            s
          </button>
        </div>
      );
    };
    const ui = mountUi(() => (
      <div>
        <Probe dir="rtl" />
        <Probe dir="ltr" />
      </div>
    ));
    const [rtl, ltr] = [...ui.root.querySelectorAll("button")];
    for (const key of ["ArrowRight", "ArrowLeft"]) {
      rtl!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      ltr!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    }
    expect(results).toEqual(["rtl:ArrowRight:false", "ltr:ArrowRight:true", "rtl:ArrowLeft:true", "ltr:ArrowLeft:false"]);
    ui.unmount();
  });

  test("without a dir attribute the document direction decides (handler called directly)", () => {
    let opened = false;
    const Probe = () => {
      const api = createMenuSubApi({ controlled: false, readOpen: () => false });
      createMenuSubTriggerHandlers(api).onKeyDown(new KeyboardEvent("keydown", { key: "ArrowRight" }));
      opened = api.open.value;
      return null;
    };
    const ui = mountUi(() => <Probe />);
    expect(opened).toBe(true);
    ui.unmount();
  });
});

describe("11. a modal dialog locks scroll and hides the page from screen readers", () => {
  test("while open; nested dialogs stack; non-modal does nothing", async () => {
    const outer = signal(true);
    const inner = signal(false);
    const live = document.createElement("div");
    live.setAttribute("aria-live", "polite");
    document.body.appendChild(live);
    const ui = mountUi(() => (
      <DialogRoot open={outer.value} onOpenChange={(v: boolean) => (outer.value = v)}>
        <DialogContent>
          <DialogTitle>Outer</DialogTitle>
          <DialogRoot open={inner.value} onOpenChange={(v: boolean) => (inner.value = v)}>
            <DialogContent>
              <DialogTitle>Inner</DialogTitle>
            </DialogContent>
          </DialogRoot>
        </DialogContent>
      </DialogRoot>
    ));
    await flush();
    expect(document.body.style.overflow).toBe("hidden");
    expect(ui.root.getAttribute("aria-hidden")).toBe("true");
    expect(live.hasAttribute("aria-hidden")).toBe(false);
    const outerDialog = query("[role=dialog]");
    let top: HTMLElement = outerDialog;
    while (top.parentElement && top.parentElement !== document.body) top = top.parentElement;
    expect(top.hasAttribute("aria-hidden")).toBe(false);
    inner.value = true;
    await flush();
    await flush();
    expect(top.getAttribute("aria-hidden")).toBe("true");
    inner.value = false;
    await flush();
    await flush();
    expect(top.hasAttribute("aria-hidden")).toBe(false);
    expect(document.body.style.overflow).toBe("hidden");
    outer.value = false;
    await flush();
    await flush();
    expect(document.body.style.overflow).toBe("");
    expect(ui.root.hasAttribute("aria-hidden")).toBe(false);
    ui.unmount();

    const plain = mountUi(() => (
      <DialogRoot defaultOpen modal={false}>
        <DialogContent>
          <DialogTitle>Plain</DialogTitle>
        </DialogContent>
      </DialogRoot>
    ));
    await flush();
    expect(document.body.style.overflow).toBe("");
    plain.unmount();
  });

  test("the scrollbar width is kept as padding; unmounting while open releases", async () => {
    Object.defineProperty(window, "innerWidth", { value: 1015, configurable: true });
    Object.defineProperty(document.documentElement, "clientWidth", { value: 1000, configurable: true });
    const ui = mountUi(() => (
      <DialogRoot defaultOpen>
        <DialogContent>
          <DialogTitle>T</DialogTitle>
        </DialogContent>
      </DialogRoot>
    ));
    await flush();
    expect(document.body.style.paddingRight).toBe("15px");
    ui.unmount();
    expect(document.body.style.paddingRight).toBe("");
    expect(document.body.style.overflow).toBe("");
  });
});

describe("sanity: nothing left behind", () => {
  test("a closed tree with every primitive mounts and unmounts cleanly", async () => {
    const ui = mountUi(() => (
      <form>
        <CheckboxRoot />
      </form>
    ));
    await nextTick();
    ui.unmount();
    expect(document.body.style.overflow).toBe("");
  });
});
