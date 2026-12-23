import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations, isTypeOverwriteVariant } from "../annotations/annotations";
import { generateTypeboxOptions, getOwnAdditionalProperties } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { isOptionalOnCreate, stringifyFieldType } from "./fieldType";
import { wrapWithArray } from "./wrappers/array";
import { wrapWithNullable } from "./wrappers/nullable";
import { wrapWithOptional } from "./wrappers/optional";

export function processPlain(
  models: DMMF.Model[] | Readonly<DMMF.Model[]>,
  processedEnums: ProcessedModel[],
  compositeSchemas: Map<string, string> = new Map(),
): ProcessedModel[] {
  const processedPlain: ProcessedModel[] = [];
  for (const m of models) {
    const o = stringifyPlain(m, processedEnums, false, false, compositeSchemas);
    if (o) {
      processedPlain.push(toProcessedModel(m, o));
    }
  }
  return processedPlain;
}

/** Pairs a plain schema with what its composites need to know about the model. */
export function toProcessedModel(data: DMMF.Model, stringRepresentation: string): ProcessedModel {
  const additionalProperties = getOwnAdditionalProperties(extractAnnotations(data.documentation));
  return {
    name: data.name,
    stringRepresentation,
    ...(additionalProperties && { additionalProperties }),
  };
}

export function stringifyPlain(
  data: DMMF.Model,
  processedEnums: ProcessedModel[],
  isInputModelCreate = false,
  isInputModelUpdate = false,
  compositeSchemas: Map<string, string> = new Map(),
) {
  const modelAnnotations = extractAnnotations(data.documentation);

  if (
    modelAnnotations.isHidden ||
    ((isInputModelCreate || isInputModelUpdate) && modelAnnotations.isHiddenInput) ||
    (isInputModelCreate && modelAnnotations.isHiddenInputCreate) ||
    (isInputModelUpdate && modelAnnotations.isHiddenInputUpdate)
  ) {
    return undefined;
  }

  // Prisma lists the scalar fields backing a relation on the relation field.
  const foreignKeyNames = new Set(data.fields.flatMap((f) => f.relationFromFields ?? []));

  const fields = data.fields
    .map((field) => {
      const annotations = extractAnnotations(field.documentation);
      if (
        annotations.isHidden ||
        ((isInputModelCreate || isInputModelUpdate) && annotations.isHiddenInput) ||
        (isInputModelCreate && annotations.isHiddenInputCreate) ||
        (isInputModelUpdate && annotations.isHiddenInputUpdate)
      ) {
        return undefined;
      }

      // ===============================
      // INPUT MODEL FILTERS
      // ===============================
      // if we generate an input model we want to omit certain fields

      if (
        getConfig().inputModelOmit.includes("id") &&
        field.isId &&
        // Without a default, Prisma needs the id to create a record.
        (isInputModelUpdate || (isInputModelCreate && field.hasDefaultValue))
      ) {
        return undefined;
      }
      if (
        getConfig().inputModelOmit.includes("createdAt") &&
        (isInputModelCreate || isInputModelUpdate) &&
        field.name === "createdAt" &&
        field.hasDefaultValue
      ) {
        return undefined;
      }
      if (
        getConfig().inputModelOmit.includes("updatedAt") &&
        (isInputModelCreate || isInputModelUpdate) &&
        field.isUpdatedAt
      ) {
        return undefined;
      }

      if (
        getConfig().inputModelOmit.includes("foreignKeys") &&
        (isInputModelCreate || isInputModelUpdate) &&
        foreignKeyNames.has(field.name)
      ) {
        return undefined;
      }

      // ===============================
      // INPUT MODEL FILTERS END
      // ===============================

      const compositeSchema =
        field.kind === "object" ? compositeSchemas.get(field.type) : undefined;
      const compositeType =
        compositeSchema &&
        (annotations.annotations.find(isTypeOverwriteVariant)?.value ?? compositeSchema);

      // A MongoDB composite-type field inlines the composite's object; anything
      // else resolves to a scalar/enum. Both then flow through the same list /
      // nullability / optionality wrapping below.
      let stringifiedType =
        compositeType ??
        stringifyFieldType(
          field,
          annotations,
          processedEnums,
          isInputModelCreate || isInputModelUpdate,
        );

      if (stringifiedType === undefined) {
        return undefined;
      }

      if (field.isList) {
        stringifiedType = wrapWithArray(stringifiedType);
      }

      if (!field.isRequired) {
        stringifiedType = wrapWithNullable(stringifiedType);
      }

      if (isInputModelUpdate || (isInputModelCreate && isOptionalOnCreate(field))) {
        stringifiedType = wrapWithOptional(stringifiedType);
      }

      return `${field.name}: ${stringifiedType}`;
    })
    .filter((x) => x) as string[];

  return `${getConfig().typeboxImportVariableName}.Object({${[
    ...fields,
    !(isInputModelCreate || isInputModelUpdate) ? (getConfig().additionalFieldsPlain ?? []) : [],
  ].join(",")}},${generateTypeboxOptions({ input: modelAnnotations })})\n`;
}
