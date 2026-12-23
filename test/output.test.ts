import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { GENERATED_HEADER } from "../src/config";
import { prepareOutput } from "../src/output";
import { field, model } from "./fixtures/dmmf";
import { runPipeline, runPipelineOn } from "./fixtures/pipeline";
import { resetConfig } from "./helpers";

describe("prepareOutput", () => {
  let root: string;
  let dir: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "prismatype-output-"));
    dir = join(root, "out");
    resetConfig({ output: dir });
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  test("creates a missing folder and accepts an empty one", async () => {
    await prepareOutput(dir);
    await prepareOutput(dir);
    expect(await readdir(dir)).toEqual([]);
  });

  test("empties the output of an earlier run", async () => {
    await runPipeline();
    await writeFile(join(dir, ".DS_Store"), "");
    await prepareOutput(dir);
    expect(await readdir(dir)).toEqual([]);
  });

  test("recognises earlier output without models or with other settings", async () => {
    await runPipelineOn([], []);
    await prepareOutput(dir);

    resetConfig({
      output: dir,
      importFileExtension: ".js",
      exportedTypePrefix: "Db",
    });
    await runPipeline();
    resetConfig({ output: dir });
    await prepareOutput(dir);
    expect(await readdir(dir)).toEqual([]);
  });

  /** Rewrites the output the way version 1 produced it: without a header. */
  async function removeHeaders() {
    for (const entry of await readdir(dir, { recursive: true })) {
      if (!entry.endsWith(".ts")) continue;
      const content = await readFile(join(dir, entry), "utf8");
      await writeFile(join(dir, entry), content.replace(`${GENERATED_HEADER}\n\n`, ""));
    }
  }

  test("recognises version 1 output, also with a renamed helper", async () => {
    await runPipeline();
    await removeHeaders();
    await prepareOutput(dir);
    expect(await readdir(dir)).toEqual([]);

    await runPipeline();
    await removeHeaders();
    await rename(join(dir, "__nullable__.ts"), join(dir, "maybe.ts"));
    for (const file of await readdir(join(dir, "models"))) {
      const path = join(dir, "models", file);
      await writeFile(path, (await readFile(path, "utf8")).replaceAll("__nullable__", "maybe"));
    }

    await prepareOutput(dir);
    expect(await readdir(dir)).toEqual([]);
  });

  test("recognises what an interrupted run left behind", async () => {
    await runPipeline();
    await rm(join(dir, "model.ts"));
    await writeFile(join(dir, "models/User.ts"), "");
    await prepareOutput(dir);
    expect(await readdir(dir)).toEqual([]);
  });

  test("keeps the earlier output when generating fails", async () => {
    await runPipeline();
    const broken = model("Post", [
      field({ name: "id", type: "Int", documentation: "@prismatype.options(x)" }),
    ]);
    await expect(runPipelineOn([broken], [])).rejects.toThrow("Invalid syntax");
    expect(existsSync(join(dir, "models/User.ts"))).toBe(true);
  });

  test("replaces the earlier output, dropping removed models", async () => {
    await runPipeline();
    await runPipelineOn([model("Tag", [field({ name: "id", type: "Int", isId: true })])], []);
    expect(await readdir(join(dir, "models"))).toEqual(["Tag.ts"]);
  });

  test("refuses to delete anything else", async () => {
    for (const path of ["notes.md", "models/helper.ts", "lib/db.ts", "models/deep/x.ts"]) {
      await runPipeline();
      const file = join(dir, path);
      await mkdir(join(file, ".."), { recursive: true });
      await writeFile(file, "mine");

      await expect(prepareOutput(dir)).rejects.toThrow("Refusing to overwrite");
      expect(existsSync(file)).toBe(true);
      expect(existsSync(join(dir, "model.ts"))).toBe(true);
      await rm(dir, { recursive: true });
    }
  });

  test("does not mistake hand-written code with the same file names for output", async () => {
    await mkdir(join(dir, "models"), { recursive: true });
    await writeFile(join(dir, "model.ts"), 'export * from "./models/User";\n');
    await writeFile(join(dir, "models/User.ts"), "export class User {}\n");

    await expect(prepareOutput(dir)).rejects.toThrow("models/User.ts");
    expect(existsSync(join(dir, "models/User.ts"))).toBe(true);
  });
});
