import type { DMMF } from "@prisma/generator-helper";
import {
  extractAnnotations,
  getTypeOverwrite,
  isHiddenIn,
  type SchemaMode,
} from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { stringifyFields, wrapFieldType } from "./fields";
import { isOptionalOnCreate, stringifyFieldType } from "./fieldType";
import { processModels } from "./processModels";
import { makeObject } from "./wrappers/object";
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

  const fields = stringifyFields(data.fields, mode, (field, annotations) => {
    if (mode !== "output" && isOmittedFromInput(field, data, mode)) return undefined;

    const compositeSchema = field.kind === "object" ? compositeSchemas.get(field.type) : undefined;
    const type = compositeSchema
      ? (getTypeOverwrite(annotations) ?? compositeSchema)
      : stringifyFieldType(field, annotations, processedEnums, mode !== "output");
    if (type === undefined) return undefined;

    const fieldType = wrapFieldType(type, field);
    return mode === "update" || (mode === "create" && isOptionalOnCreate(field))
      ? wrapWithOptional(fieldType)
      : fieldType;
  });

  const additionalFields = mode === "output" ? (getConfig().additionalFieldsPlain ?? []) : [];
  return makeObject(
    [...fields, ...additionalFields],
    generateTypeboxOptions({ input: modelAnnotations }),
  );
}
