import type { SinwanElement, SinwanNode } from "sinwan/component";
import { isComputed, isSignal, resolve } from "sinwan/reactivity";
import { flattenChildren, isSinwanElement } from "./types";

type AnyProps = Record<string, unknown>;

function isClassSource(value: unknown): boolean {
  return (
    typeof value === "string" ||
    isSignal(value) ||
    isComputed(value) ||
    (typeof value === "function" && value.length === 0)
  );
}

function classText(value: unknown): string {
  if (value == null) return "";
  if (!isClassSource(value)) return "";
  const resolved = resolve(value as string | (() => string));
  return typeof resolved === "string" ? resolved : "";
}

function mergeClass(a: unknown, b: unknown): unknown {
  const aReactive = isClassSource(a) && typeof a !== "string";
  const bReactive = isClassSource(b) && typeof b !== "string";
  if (aReactive || bReactive || typeof a === "function" || typeof b === "function") {
    return () => {
      const parts = [classText(a), classText(b)].filter(
        (part) => part.length > 0,
      );
      return parts.length === 0 ? undefined : parts.join(" ");
    };
  }
  const parts = [a, b].filter((v) => typeof v === "string" && v.length > 0);
  if (parts.length === 0) return undefined;
  return parts.join(" ");
}

type RefCallback = (el: Element | null) => void;

/** Sets a ref the way Sinwan does: a callback is called, a `{ current }` object is assigned. */
function setRef(ref: unknown, el: Element | null): void {
  if (typeof ref === "function") (ref as RefCallback)(el);
  else if (ref !== null && typeof ref === "object" && "current" in ref) Reflect.set(ref, "current", el);
}

/** Both refs receive the element (the child's first). */
function composeRefs(childRef: unknown, slotRef: unknown): unknown {
  if (childRef == null) return slotRef;
  if (slotRef == null) return childRef;
  return (el: Element | null) => {
    setRef(childRef, el);
    setRef(slotRef, el);
  };
}

const UNITLESS = /^(opacity|z-index|flex|flex-grow|flex-shrink|order|font-weight|line-height|zoom|scale)$/;

function kebab(key: string): string {
  return key.startsWith("--") ? key : key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/** A style object as CSS text (numbers get `px` unless unitless, like Sinwan). */
function styleText(style: Record<string, unknown>): string {
  return Object.entries(style)
    .filter(([, value]) => value != null && value !== false && value !== "")
    .map(([key, value]) => {
      const name = kebab(key);
      const text = typeof value === "number" && value !== 0 && !UNITLESS.test(name) && !name.startsWith("--") ? `${value}px` : String(value);
      return `${name}: ${text}`;
    })
    .join("; ");
}

function isStyleObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !isSignal(value) && !isComputed(value);
}

function mergeStyleValues(a: unknown, b: unknown): unknown {
  if (a == null || a === "") return b;
  if (b == null || b === "") return a;
  if (isStyleObject(a) && isStyleObject(b)) return { ...a, ...b };
  const text = (value: unknown) => (isStyleObject(value) ? styleText(value) : String(value).trim().replace(/;+$/, ""));
  return `${text(a)}; ${text(b)}`;
}

/** Child style then slot style (the slot wins per property); reactive sources stay live. */
function mergeStyle(a: unknown, b: unknown): unknown {
  const live = (value: unknown) => isSignal(value) || isComputed(value) || (typeof value === "function" && value.length === 0);
  if (live(a) || live(b)) return () => mergeStyleValues(resolve(a as never), resolve(b as never));
  return mergeStyleValues(a, b);
}

function mergeProps(slotProps: AnyProps, childProps: AnyProps): AnyProps {
  const merged: AnyProps = { ...childProps, ...slotProps };
  const className = mergeClass(childProps.class, slotProps.class);
  if (className !== undefined) merged.class = className;
  else {
    delete merged.class;
  }
  const ref = composeRefs(childProps.ref, slotProps.ref);
  if (ref !== undefined) merged.ref = ref;
  const style = mergeStyle(childProps.style, slotProps.style);
  if (style !== undefined) merged.style = style;
  else delete merged.style;

  for (const key of Object.keys(slotProps)) {
    if (!key.startsWith("on")) continue;
    const slotHandler = slotProps[key];
    const childHandler = childProps[key];
    if (typeof slotHandler === "function" && typeof childHandler === "function") {
      merged[key] = (...args: unknown[]) => {
        (childHandler as (...a: unknown[]) => void)(...args);
        (slotHandler as (...a: unknown[]) => void)(...args);
      };
    }
  }

  return merged;
}

/**
 * Merge Slot props onto a single Sinwan element child (asChild pattern).
 */
export function Slot(props: {
  children?: unknown;
  [key: string]: unknown;
}): SinwanNode {
  const { children, ...slotProps } = props;
  const flat = flattenChildren(children as SinwanNode | undefined).filter(
    (c) => c != null && c !== false && c !== true,
  );
  if (flat.length !== 1 || !isSinwanElement(flat[0])) {
    throw new Error("Slot expects exactly one Sinwan element child");
  }
  const child = flat[0] as SinwanElement;
  return {
    tag: child.tag,
    props: mergeProps(slotProps as AnyProps, child.props as AnyProps),
    children: child.children,
  };
}
