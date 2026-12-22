import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { ENUMS_FILE_NAME, getConfig, MODEL_BARREL_FILE_NAME, MODELS_DIR_NAME } from "./config";

/** Files the operating system adds to folders on its own. */
const IGNORED_FILES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

const BARREL_FILE = `${MODEL_BARREL_FILE_NAME}.ts`;

function stripExtension(specifier: string) {
  return specifier.replace(/\.[cm]?[jt]s$/, "");
}

/**
 * Collects the files of an earlier generate run, as paths relative to `output`,
 * by following the references between them: the barrel lists the model files,
 * and those import the helpers. Nothing is trusted by name alone, so a
 * hand-written `model.ts` or `models/` folder is not mistaken for our output.
 */
async function findGeneratedFiles(output: string): Promise<Set<string>> {
  const generated = new Set<string>();

  const barrel = await readFile(join(output, BARREL_FILE), "utf8").catch(() => undefined);
  const exportLine = new RegExp(`^export \\* from "\\./${MODELS_DIR_NAME}/([^"/]+)";$`);
  const lines = barrel?.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (!lines?.every((line) => exportLine.test(line))) return generated;

  const { nullableName, transformDateName } = getConfig();
  for (const name of [MODEL_BARREL_FILE_NAME, ENUMS_FILE_NAME, nullableName, transformDateName]) {
    generated.add(`${name}.ts`);
  }

  await Promise.all(
    lines.map(async (line) => {
      const file = `${MODELS_DIR_NAME}/${stripExtension(line.replace(exportLine, "$1"))}.ts`;
      const content = await readFile(join(output, file), "utf8").catch(() => "");
      // Every generated model file exports an OrderBy schema.
      if (!/^export const [\w$]+OrderBy = /m.test(content)) return;

      generated.add(file);
      // The helpers may have had other names in the earlier run.
      for (const [, specifier] of content.matchAll(/^import .* from "\.\.\/([^"/]+)";$/gm)) {
        generated.add(`${stripExtension(specifier ?? "")}.ts`);
      }
    }),
  );

  return generated;
}

/** Lists what is in `output` besides generated files; folders end with a slash. */
async function findForeignEntries(output: string): Promise<string[]> {
  const entries = await readdir(output, { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    },
  );
  if (entries.length === 0) return [];

  const generated = await findGeneratedFiles(output);
  const foreign: string[] = [];
  const check = (path: string, name: string, isDirectory: boolean) => {
    if (isDirectory) foreign.push(`${path}/`);
    else if (!generated.has(path) && !IGNORED_FILES.has(name)) foreign.push(path);
  };

  for (const entry of entries) {
    if (entry.name !== MODELS_DIR_NAME || !entry.isDirectory()) {
      check(entry.name, entry.name, entry.isDirectory());
    }
  }

  if (entries.some((entry) => entry.name === MODELS_DIR_NAME && entry.isDirectory())) {
    const models = await readdir(join(output, MODELS_DIR_NAME), { withFileTypes: true });
    for (const entry of models) {
      check(`${MODELS_DIR_NAME}/${entry.name}`, entry.name, entry.isDirectory());
    }
  }

  return foreign.toSorted();
}

/**
 * Empties the output directory so files of removed models don't linger. Refuses
 * when it holds anything prismatype did not generate, because a mistyped
 * `output` could otherwise delete the user's own code.
 */
export async function prepareOutput(output: string) {
  const foreign = await findForeignEntries(output);
  if (foreign.length > 0) {
    const listed = foreign.slice(0, 5).join(", ");
    const more = foreign.length > 5 ? ` and ${foreign.length - 5} more` : "";
    throw new Error(
      `Refusing to overwrite "${output}": it contains files prismatype did not generate ` +
        `(${listed}${more}).\n` +
        "Set `output` to a folder only prismatype uses, or move or delete these files first.",
    );
  }

  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
}
