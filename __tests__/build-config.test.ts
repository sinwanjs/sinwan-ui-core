import { describe, expect, test } from "bun:test";

const read = (path: string) => Bun.file(new URL(path, import.meta.url)).text();

describe("compiler configuration", () => {
  test("the build compiles each file on its own, with the options the tests use", async () => {
    const build = await read("../build.ts");
    const preload = await read("../src/sinwan-preload.ts");
    const manifest = JSON.parse(await read("../package.json"));
    expect(build).toContain("sinwan({ ...SINWAN_COMPILER_OPTIONS, peerExternal: true, cache: false })");
    expect(preload).toContain("transformJSX(code, args.path, SINWAN_COMPILER_OPTIONS)");
    expect(manifest.scripts.prepublishOnly).toContain("check:jsx");
  });
});
