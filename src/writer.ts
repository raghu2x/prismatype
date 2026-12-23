import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { GENERATED_HEADER, getConfig, MODEL_BARREL_FILE_NAME, MODELS_DIR_NAME } from "./config";
import { format } from "./format";
import { type Collections, mapAllModelsForWrite } from "./model";
import { prepareOutput } from "./output";

/**
 * Builds the root-level `model.ts` barrel that re-exports every generated model
 * file from the `models/` subdirectory. It deliberately does not re-export the
 * shared enums file or the helper modules.
 */
function generateModelBarrelFile(modelNames: string[]) {
  return modelNames
    .map(
      (name) => `export * from "./${MODELS_DIR_NAME}/${name}${getConfig().importFileExtension}";`,
    )
    .join("\n");
}

/**
 * Writes the generated files. Everything is assembled and formatted before the
 * output directory is emptied, so a failure leaves the previous output intact.
 */
export async function write(collections: Collections) {
  const { models, root } = mapAllModelsForWrite(collections);
  const output = getConfig().output;

  const files = await Promise.all(
    [
      ...Array.from(
        models,
        ([name, content]) => [`${MODELS_DIR_NAME}/${name}.ts`, content] as const,
      ),
      ...Array.from(root, ([name, content]) => [`${name}.ts`, content] as const),
      [`${MODEL_BARREL_FILE_NAME}.ts`, generateModelBarrelFile([...models.keys()])] as const,
    ].map(async ([path, content]) => ({
      path,
      content: `${GENERATED_HEADER}\n\n${await format(content)}`,
    })),
  );

  await prepareOutput(output);
  await mkdir(join(output, MODELS_DIR_NAME), { recursive: true });
  await Promise.all(files.map(({ path, content }) => writeFile(join(output, path), content)));
}
