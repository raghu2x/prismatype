import { type Static, Type } from "typebox";
import { Value } from "typebox/value";

/**
 * Fixed filename (without extension) that all generated enums are emitted into
 * and imported from by model files. Enums live at the output root, alongside
 * `model.ts` and the helper modules; model files sit in the `models/`
 * subdirectory and import enums via `../enums`.
 */
export const ENUMS_FILE_NAME = "enums";

/**
 * Subdirectory (relative to the output root) that per-model files are written
 * into. The root-level `model.ts` re-exports every file in here.
 */
export const MODELS_DIR_NAME = "models";

/**
 * Filename (without extension) of the root-level barrel that re-exports every
 * generated model file. It does not re-export the shared enums or helper files.
 */
export const MODEL_BARREL_FILE_NAME = "model";

/** Name of the generated helper that wraps nullable fields, and of its file. */
export const NULLABLE_NAME = "__nullable__";

/** Name of the generated `DateTime` codec, and of its file. */
export const TRANSFORM_DATE_NAME = "__transformDate__";

const configSchema = Type.Object(
  {
    /**
     * Where to output the generated files. Prisma always supplies it, falling
     * back to the `defaultOutput` of the generator manifest.
     */
    output: Type.String(),
    /**
     * The name of the variable to import the Type from typebox
     */
    typeboxImportVariableName: Type.String({ default: "Type" }),
    /**
     * The name of the dependency to import the Type from. Defaults to the
     * unscoped "typebox" package (TypeBox >= 1.0). Change this to import from a
     * re-export (e.g. "elysia") that exposes the same TypeBox 1.x API.
     */
    typeboxImportDependencyName: Type.String({ default: "typebox" }),
    /**
     * Whether to allow additional properties in the generated schemes
     */
    additionalProperties: Type.Boolean({ default: false }),
    /**
     * Should the input schemes be generated
     */
    inputModel: Type.Boolean({ default: false }),
    /**
     * Which kinds of fields to leave out of the input models: the `@id` field,
     * a `createdAt` field with a default, `@updatedAt` fields, and the foreign
     * keys listed in `@relation(fields: [...])`
     */
    inputModelOmit: Type.Array(Type.Enum(["id", "createdAt", "updatedAt", "foreignKeys"]), {
      default: ["id", "createdAt", "updatedAt", "foreignKeys"],
    }),
    /**
     * Whether where schemas accept the nested `AND`, `OR` and `NOT` operators.
     * Disabling it reduces the size of the generated code.
     */
    logicalOperators: Type.Boolean({ default: true }),
    /**
		 * Additional fields to add to the generated schemes (must be valid strings in the context of usage)
	 * @example 
	 * ```prisma
	 * generator prismatype {
			provider   = "node ./dist/cli.js"
			 inputModel = true
			 output     = "./generated/schema"
			 additionalFieldsPlain = ["additional: Type.Optional(Type.String())"]
		 }
	 ```
		 */
    additionalFieldsPlain: Type.Optional(Type.Array(Type.String())),
    /**
     * When enabled, this option ensures that only primitive types are generated as JSON types.
     * This ensures compatibility with tooling that only supports the serilization to JSON primitive types.
     *
     * This can be false (off), true (will result in formatted string type) or "transformer" which will use Tybepox transformers
     * to output native JS Date types but transforms those to strings on processing
     *
     * E.g. Date will be of Type String when enabled.
     */
    useJsonTypes: Type.Union([Type.Boolean(), Type.Literal("transformer")], {
      default: false,
    }),
    /**
     * What file extension, if any, to add to src file imports. Set to ".js" to support nodenext module resolution
     */
    importFileExtension: Type.String({ default: "" }),
    /**
     * The prefix to add to exported types
     */
    exportedTypePrefix: Type.String({ default: "" }),
    /**
     * When enabled, length-bearing native column types (`@db.VarChar(n)`,
     * `@db.Char(n)` and their provider variants) contribute a `maxLength: n`
     * constraint to the generated string schema. Only the input models
     * (InputCreate and InputUpdate) receive the derived constraint; the plain
     * output model and where schemas are left unconstrained.
     *
     * An explicit `@prismatype.options{maxLength: ...}` on the field always
     * overrides the derived value, and fields with a `@prismatype.typeOverwrite`
     * are skipped entirely.
     *
     * Off by default to keep regeneration non-breaking; opt in for a major bump.
     */
    deriveDbStringConstraints: Type.Boolean({ default: false }),
  },
  { additionalProperties: false },
);

// oxlint-disable-next-line typescript/no-explicit-any -- we want to set the default value
let config: Static<typeof configSchema> = {} as unknown as any;

/** Options of version 1, with what to do instead. */
const REPLACED_OPTIONS: Record<string, string> = {
  ignoreIdOnInputModel: 'inputModelOmit (leave out "id" to keep the field)',
  ignoreCreatedAtOnInputModel: 'inputModelOmit (leave out "createdAt" to keep the field)',
  ignoreUpdatedAtOnInputModel: 'inputModelOmit (leave out "updatedAt" to keep the field)',
  ignoreForeignOnInputModel: 'inputModelOmit (leave out "foreignKeys" to keep the fields)',
  allowRecursion: "logicalOperators",
  nullableName: "removed, delete this line",
  transformDateName: "removed, delete this line",
};

/** A misspelled option would otherwise be ignored without anyone noticing. */
function assertKnownOptions(input: object) {
  const known = Object.keys(configSchema.properties);
  const unknown = Object.keys(input).filter((key) => !known.includes(key));
  if (unknown.length === 0) return;

  const replaced = unknown.filter((key) => Object.hasOwn(REPLACED_OPTIONS, key));
  if (replaced.length > 0) {
    throw new Error(
      `These prismatype options changed in version 2:\n${replaced
        .map((key) => `  ${key} -> ${REPLACED_OPTIONS[key]}`)
        .join("\n")}`,
    );
  }

  throw new Error(
    `Unknown prismatype option${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}.\n` +
      `Available options: ${known.join(", ")}.`,
  );
}

export function setConfig(input: object) {
  assertKnownOptions(input);

  try {
    Value.Default(configSchema, input);
    config = Value.Decode(configSchema, Value.Convert(configSchema, input));
    Object.freeze(config);
  } catch (error) {
    console.error(Value.Errors(configSchema, input)[0]);
    throw error;
  }
}
export function getConfig() {
  return config;
}
