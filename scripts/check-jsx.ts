import { Glob } from "bun";
import { join, relative } from "node:path";
import { transformJSX } from "sinwan-compiler";
import { SINWAN_COMPILER_OPTIONS } from "./sinwan-compiler-options";

/**
 * Compiles every `src/**` `.tsx`/`.jsx` file with this package's options in
 * development mode and fails on any compiler diagnostic (SW1xx): the build
 * and the tests compile with `dev: false`, which reports none. Silence an
 * intended case with a `sinwan-ignore SWxxx` comment.
 */
const ROOT = join(import.meta.dir, "..");
const SRC = join(ROOT, "src");
const found: string[] = [];
for (const file of new Glob("**/*.{tsx,jsx}").scanSync({ cwd: SRC, absolute: true })) {
  const code = await Bun.file(file).text();
  transformJSX(code, file, {
    ...SINWAN_COMPILER_OPTIONS,
    dev: true,
    onDiagnostic: (diagnostic) => {
      found.push(`${relative(ROOT, file)}:${diagnostic.line}:${diagnostic.column} ${diagnostic.code} ${diagnostic.message}`);
    },
  });
}
if (found.length > 0) {
  console.error(`Compiler diagnostics (${found.length}):\n${found.map((line) => `  - ${line}`).join("\n")}`);
  process.exit(1);
}
console.log("JSX OK: no compiler diagnostics in src/");
