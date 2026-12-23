import { rm } from "node:fs/promises";

await rm("./dist", { force: true, recursive: true });

// Throws when the build fails.
await Bun.build({
  entrypoints: ["./src/cli.ts"],
  outdir: "./dist",
  target: "node",
  format: "esm",
  sourcemap: "external",
  minify: true,
  external: ["oxfmt", "typebox"],
});

console.info("Built successfully!");
