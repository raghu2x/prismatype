import { ENUMS_FILE_NAME, getConfig, NULLABLE_NAME, TRANSFORM_DATE_NAME } from "./config";
import { getUsedEnumImports } from "./generators/enum";
import { transformDateImportStatement, transformDateType } from "./generators/transformDate";
import { makeComposite } from "./generators/wrappers/composite";
import { nullableImport, nullableType } from "./generators/wrappers/nullable";

export type ProcessedModel = {
  name: string;
  stringRepresentation: string;
  /** Set when the model overrides `additionalProperties` through an annotation. */
  additionalProperties?: string;
};

/**
 * The assembled files for a generate run, split by where they live on disk:
 * per-model files go into the `models/` subdirectory, everything else
 * (the shared enums file and the `__nullable__` / `__transformDate__` helpers)
 * lives at the output root next to `model.ts`.
 */
export type AssembledFiles = {
  /** name (without extension) -> file contents, written under `models/`. */
  models: Map<string, string>;
  /** name (without extension) -> file contents, written at the output root. */
  root: Map<string, string>;
};

/**
 * The full set of processed schema strings produced by the generators for a
 * single generate run. Threaded explicitly through assembly so no generator
 * relies on module-level mutable state.
 */
export type Collections = {
  enums: ProcessedModel[];
  plain: ProcessedModel[];
  relations: ProcessedModel[];
  plainInputCreate: ProcessedModel[];
  plainInputUpdate: ProcessedModel[];
  relationsInputCreate: ProcessedModel[];
  relationsInputUpdate: ProcessedModel[];
  where: ProcessedModel[];
  whereUnique: ProcessedModel[];
  select: ProcessedModel[];
  include: ProcessedModel[];
  orderBy: ProcessedModel[];
};

function stringifyExport(name: string, schema: string) {
  return `export const ${getConfig().exportedTypePrefix}${name} = ${schema}\n`;
}

function typeboxImportStatement() {
  const { typeboxImportVariableName, typeboxImportDependencyName } = getConfig();
  return `import { ${typeboxImportVariableName} } from "${typeboxImportDependencyName}"\n`;
}

function enumImportStatement(content: string, processedEnums: ProcessedModel[]) {
  const usedEnums = getUsedEnumImports(content, processedEnums);
  if (usedEnums.length === 0) return "";
  // Model files live in the `models/` subdirectory; the enums file is at the
  // output root, so reach it with `../`.
  return `import { ${usedEnums.join(", ")} } from "../${ENUMS_FILE_NAME}${
    getConfig().importFileExtension
  }"\n`;
}

/** An export named like the TypeBox import would generate code that does not compile. */
function assertNoNameClash(exported: ProcessedModel[]) {
  const { exportedTypePrefix, typeboxImportVariableName } = getConfig();
  const clash = exported.find(
    (e) => `${exportedTypePrefix}${e.name}` === typeboxImportVariableName,
  );
  if (!clash) return;

  throw new Error(
    `The generated schema of "${clash.name}" would have the same name as the TypeBox import "${typeboxImportVariableName}".\n` +
      'Set `exportedTypePrefix`, for example to "Db", to rename the generated schemas.',
  );
}

/** The generated schemas in the order they appear in a file, with the suffix of their name. */
const SCHEMA_SUFFIXES = [
  ["plain", "Plain"],
  ["relations", "Relations"],
  ["plainInputCreate", "PlainInputCreate"],
  ["plainInputUpdate", "PlainInputUpdate"],
  ["relationsInputCreate", "RelationsInputCreate"],
  ["relationsInputUpdate", "RelationsInputUpdate"],
  ["where", "Where"],
  ["whereUnique", "WhereUnique"],
  ["select", "Select"],
  ["include", "Include"],
  ["orderBy", "OrderBy"],
] as const satisfies [keyof Collections, string][];

/** The schemas that combine the plain fields of a model with its relations. */
const COMPOSITES = [
  { suffix: "", plain: "plain", relations: "relations" },
  { suffix: "InputCreate", plain: "plainInputCreate", relations: "relationsInputCreate" },
  { suffix: "InputUpdate", plain: "plainInputUpdate", relations: "relationsInputUpdate" },
] as const;

export function mapAllModelsForWrite(collections: Collections): AssembledFiles {
  const { enums } = collections;
  assertNoNameClash([...enums, ...collections.plain]);

  /** model name -> the exports of its file */
  const exportsPerModel = new Map<string, string[]>();

  for (const [collection, suffix] of SCHEMA_SUFFIXES) {
    for (const { name, stringRepresentation } of collections[collection]) {
      const exports = exportsPerModel.get(name) ?? [];
      exports.push(stringifyExport(`${name}${suffix}`, stringRepresentation));
      exportsPerModel.set(name, exports);
    }
  }

  for (const composite of COMPOSITES) {
    for (const [name, exports] of exportsPerModel) {
      const plain = collections[composite.plain].find((e) => e.name === name);
      const relations = collections[composite.relations].find((e) => e.name === name);
      const parts = [
        ...(plain ? [`${name}Plain${composite.suffix}`] : []),
        ...(relations ? [`${name}Relations${composite.suffix}`] : []),
      ];
      const [onlyPart] = parts;
      if (onlyPart === undefined) continue;

      const schema =
        parts.length > 1
          ? makeComposite(parts, plain?.additionalProperties)
          : `${getConfig().exportedTypePrefix}${onlyPart}`;
      exports.push(stringifyExport(`${name}${composite.suffix}`, schema));
    }
  }

  // Model files live in `models/`, so their imports of the root-level helper
  // and enums files must reach up one directory with `../`.
  const models = new Map(
    Array.from(exportsPerModel, ([name, exports]) => {
      const content = exports.join("\n");
      const imports = [
        typeboxImportStatement(),
        transformDateImportStatement("../"),
        nullableImport("../"),
        enumImportStatement(content, enums),
      ];
      return [name, [...imports, content].join("\n")] as const;
    }),
  );

  const root = new Map([
    [NULLABLE_NAME, nullableType()],
    [TRANSFORM_DATE_NAME, transformDateType()],
  ]);
  if (enums.length > 0) {
    const exports = enums.map((e) => stringifyExport(e.name, e.stringRepresentation));
    root.set(ENUMS_FILE_NAME, [typeboxImportStatement(), ...exports].join("\n"));
  }

  return { models, root };
}
