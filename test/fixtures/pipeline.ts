import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import type { DMMF } from "@prisma/generator-helper";
import { generateSchemas } from "../../src/generate";
import { write } from "../../src/writer";
import { datamodelEnum, field, model } from "./dmmf";

/**
 * A small but representative schema shared by the pipeline tests: an enum, a
 * parent model with a list relation, and a child model with a back-reference
 * and an enum field. Kept in one place so the behaviour test and the snapshot
 * test exercise identical input.
 */
export const pipelineEnums = [datamodelEnum("Role", ["USER", "ADMIN"])];

export const pipelineModels = [
  model("User", [
    field({ name: "id", type: "Int", isId: true }),
    field({ name: "email", type: "String", isUnique: true }),
    field({ name: "role", type: "Role", kind: "enum" }),
    field({ name: "bio", type: "String", isRequired: false }),
    field({ name: "posts", type: "Post", kind: "object", isList: true }),
  ]),
  model("Post", [
    field({ name: "id", type: "Int", isId: true }),
    field({ name: "title", type: "String" }),
    field({ name: "authorId", type: "Int" }),
    field({ name: "author", type: "User", kind: "object" }),
  ]),
];

/**
 * Runs the generators over the given DMMF, like Prisma does, and writes the
 * result to the configured output directory. Point `config.output` at a temp
 * dir first.
 */
export async function runPipelineOn(models: DMMF.Model[], enums: DMMF.DatamodelEnum[]) {
  await write(generateSchemas({ models, enums, types: [] }));
}

/**
 * Runs the generators over the shared `pipelineModels`/`pipelineEnums` fixture.
 * Thin wrapper over `runPipelineOn` kept for the existing behaviour tests.
 */
export function runPipeline() {
  return runPipelineOn(pipelineModels, pipelineEnums);
}

/**
 * Reads a generated per-model `<name>.ts` file from the `models/`
 * subdirectory of the output directory.
 */
export function readOutput(dir: string, name: string) {
  return readFile(join(dir, "models", `${name}.ts`), "utf-8");
}

/** Reads a generated root-level `<name>.ts` file (enums, helpers, model barrel). */
export function readRootOutput(dir: string, name: string) {
  return readFile(join(dir, `${name}.ts`), "utf-8");
}

/**
 * Reads every generated file in the output directory into a name->contents
 * map, sorted by filename for stable snapshots. Recurses into the `models/`
 * subdirectory so per-model files show up as `models/<Name>.ts`. Reading the
 * whole tree (rather than a hand-picked list) guarantees no emitted file —
 * model, enum, helper or the model barrel — is silently left out of a snapshot.
 */
export async function readAllOutputs(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const entries = (await readdir(dir, { withFileTypes: true })).toSorted((a, b) =>
    a.name.localeCompare(b.name),
  );
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const subdir = join(dir, entry.name);
      const files = (await readdir(subdir)).toSorted();
      for (const file of files) {
        out[`${entry.name}/${file}`] = await readFile(join(subdir, file), "utf-8");
      }
    } else {
      out[entry.name] = await readFile(join(dir, entry.name), "utf-8");
    }
  }
  return out;
}
