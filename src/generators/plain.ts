import type { DMMF } from "@prisma/generator-helper";
import {
  extractAnnotations,
  isHiddenIn,
  isTypeOverwriteVariant,
  type SchemaMode,
} from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { isOptionalOnCreate, stringifyFieldType } from "./fieldType";
import { processModels } from "./processModels";
import { wrapWithArray } from "./wrappers/array";
import { wrapWithNullable } from "./wrappers/nullable";
import { wrapWithOptional } from "./wrappers/optional";

export function processPlain(
  models: readonly DMMF.Model[],
  processedEnums: ProcessedModel[],
  mode: SchemaMode = "output",
  compositeSchemas: Map<string, string> = new Map(),
): ProcessedModel[] {
  return processModels(models, (m) => stringifyPlain(m, processedEnums, mode, compositeSchemas));
}

/** Whether `inputModelOmit` leaves the field out of an input model. */
function isOmittedFromInput(field: DMMF.Field, data: DMMF.Model, mode: "create" | "update") {
  const omit = getConfig().inputModelOmit;
  return (
    // Without a default, Prisma needs the id to create a record.
    (omit.includes("id") && field.isId && (mode === "update" || field.hasDefaultValue)) ||
    (omit.includes("createdAt") && field.name === "createdAt" && field.hasDefaultValue) ||
    (omit.includes("updatedAt") && field.isUpdatedAt === true) ||
    // Prisma lists the scalar fields backing a relation on the relation field.
    (omit.includes("foreignKeys") &&
      data.fields.some((f) => f.relationFromFields?.includes(field.name)))
  );
}

/** Builds the scalar, enum and composite fields of a model, without its relations. */
export function stringifyPlain(
  data: DMMF.Model,
  processedEnums: ProcessedModel[],
  mode: SchemaMode = "output",
  compositeSchemas: Map<string, string> = new Map(),
) {
  const modelAnnotations = extractAnnotations(data.documentation);
  if (isHiddenIn(modelAnnotations, mode)) return undefined;

  const fields = data.fields
    .map((field) => {
      const annotations = extractAnnotations(field.documentation);
      if (isHiddenIn(annotations, mode)) return undefined;
      if (mode !== "output" && isOmittedFromInput(field, data, mode)) return undefined;

      const compositeSchema =
        field.kind === "object" ? compositeSchemas.get(field.type) : undefined;
      const compositeType =
        compositeSchema &&
        (annotations.annotations.find(isTypeOverwriteVariant)?.value ?? compositeSchema);

      // A MongoDB composite-type field inlines the composite's object; anything
      // else resolves to a scalar/enum. Both then flow through the same list /
      // nullability / optionality wrapping below.
      let stringifiedType =
        compositeType ?? stringifyFieldType(field, annotations, processedEnums, mode !== "output");

      if (stringifiedType === undefined) {
        return undefined;
      }

      if (field.isList) {
        stringifiedType = wrapWithArray(stringifiedType);
      }

      if (!field.isRequired) {
        stringifiedType = wrapWithNullable(stringifiedType);
      }

      if (mode === "update" || (mode === "create" && isOptionalOnCreate(field))) {
        stringifiedType = wrapWithOptional(stringifiedType);
      }

      return `${field.name}: ${stringifiedType}`;
    })
    .filter((x) => x) as string[];

  return `${getConfig().typeboxImportVariableName}.Object({${[
    ...fields,
    ...(mode === "output" ? (getConfig().additionalFieldsPlain ?? []) : []),
  ].join(",")}},${generateTypeboxOptions({ input: modelAnnotations })})\n`;
}
