import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations, getTypeOverwrite, type SchemaMode } from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import type { ProcessedModel } from "../model";
import { stringifyFields, wrapFieldType } from "./fields";
import { isOptionalOnCreate, stringifyFieldType } from "./fieldType";
import { makeObject } from "./wrappers/object";
import { wrapWithOptional } from "./wrappers/optional";

/**
 * MongoDB composite types (`type` blocks) arrive in `datamodel.types`, shaped
 * like models without an id or relations. They get no schema of their own: this
 * module builds the object that is inlined into each field using them.
 */

/** True when a field references a composite type rather than a model relation. */
export function isCompositeTypeField(
  field: DMMF.Field,
  compositeTypeNames: ReadonlySet<string>,
): boolean {
  return field.kind === "object" && compositeTypeNames.has(field.type);
}

/** True when a field references another model, as opposed to a composite type. */
export function isRelationField(
  field: DMMF.Field,
  compositeTypeNames: ReadonlySet<string>,
): boolean {
  return field.kind === "object" && !compositeTypeNames.has(field.type);
}

/**
 * Builds a `name -> inlined Type.Object(...)` map for every composite type.
 *
 * Composite types can contain each other, so each is built once the ones it uses
 * are. Those that refer to each other in a cycle can't be inlined and are left
 * out, as is a field that refers to its own type.
 *
 * The input models need schemas of their own (see `mode`), because annotations
 * can hide fields from them and fields that Prisma fills in become optional.
 */
export function buildCompositeSchemas(
  types: readonly DMMF.Model[],
  processedEnums: ProcessedModel[],
  mode: SchemaMode = "output",
): Map<string, string> {
  const compositeTypeNames = new Set(types.map((t) => t.name));
  const schemas = new Map<string, string>();

  // Each pass builds the types that are ready. A pass without progress means
  // that only cycles are left.
  let remaining = [...types];
  while (remaining.length > 0) {
    const stillUnresolved: DMMF.Model[] = [];
    let progressed = false;

    for (const type of remaining) {
      const dependsOnUnresolved = type.fields.some(
        (f) =>
          isCompositeTypeField(f, compositeTypeNames) &&
          f.type !== type.name &&
          !schemas.has(f.type),
      );

      if (dependsOnUnresolved) {
        stillUnresolved.push(type);
        continue;
      }

      schemas.set(
        type.name,
        stringifyCompositeType(type, processedEnums, compositeTypeNames, schemas, mode),
      );
      progressed = true;
    }

    if (!progressed) break;
    remaining = stillUnresolved;
  }

  return schemas;
}

/** Builds the `Type.Object({...})` string for a single composite type. */
function stringifyCompositeType(
  data: DMMF.Model,
  processedEnums: ProcessedModel[],
  compositeTypeNames: ReadonlySet<string>,
  resolvedSchemas: Map<string, string>,
  mode: SchemaMode,
): string {
  const fields = stringifyFields(data.fields, mode, (field, annotations) => {
    const type = isCompositeTypeField(field, compositeTypeNames)
      ? (getTypeOverwrite(annotations) ?? resolvedSchemas.get(field.type))
      : stringifyFieldType(field, annotations, processedEnums, mode !== "output");
    if (type === undefined) return undefined;

    const fieldType = wrapFieldType(type, field);
    // Prisma sets a composite as a whole, so on update it needs what create needs.
    return mode !== "output" && isOptionalOnCreate(field) ? wrapWithOptional(fieldType) : fieldType;
  });

  return makeObject(
    fields,
    generateTypeboxOptions({ input: extractAnnotations(data.documentation) }),
  );
}
