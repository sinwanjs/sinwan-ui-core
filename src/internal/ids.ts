import { getCurrentInstance } from "sinwan/component";

let mountCount = 0;

/**
 * An id for linking parts (`aria-controls`, `aria-labelledby`), from the
 * component's position in the tree when it has one (server renders and
 * `hydrate`: the same on both sides, so hydration keeps the links), else
 * unique in the page (`mount`). Call in a component body.
 */
export function treeId(prefix: string): string {
  const path = getCurrentInstance()?.idPath;
  if (path !== undefined) return `sinwan-ui-${prefix}-t${path.replace(/\./g, "_")}`;
  mountCount += 1;
  return `sinwan-ui-${prefix}-${mountCount}`;
}
