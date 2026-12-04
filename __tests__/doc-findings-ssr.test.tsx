/** Finding 5 (sinwan-ui-core 2.0.0): ids from the component tree, the same on every server render. No DOM here. */
import { expect, test } from "bun:test";
import { renderToString } from "sinwan/server";
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "../src/controls";
import { DialogRoot, DialogTitle } from "../src/overlay";

test("every server render gives the same ids", async () => {
  // Other test files leave a DOM installed: render as on a server.
  const saved = new Map<string, PropertyDescriptor | undefined>();
  for (const key of ["window", "document"]) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Reflect.deleteProperty(globalThis, key);
  }
  try {
  const Page = () => (
    <TabsRoot defaultValue="a">
      <TabsList>
        <TabsTrigger value="a">A</TabsTrigger>
      </TabsList>
      <TabsContent value="a">x</TabsContent>
    </TabsRoot>
  );
  const ids = (html: string) => [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]).join(",");
  const first = ids(await renderToString(<Page />));
  expect(first).toBe(ids(await renderToString(<Page />)));
  expect(first).toContain("sinwan-ui-tabs-t");
  const dialog = await renderToString(
    <DialogRoot defaultOpen>
      <DialogTitle>T</DialogTitle>
    </DialogRoot>,
  );
  expect(dialog).toContain('id="sinwan-ui-dialog-t');
  } finally {
    for (const [key, descriptor] of saved) if (descriptor) Object.defineProperty(globalThis, key, descriptor);
  }
});
