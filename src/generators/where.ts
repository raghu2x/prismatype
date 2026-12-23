import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations } from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { getCompoundKeys } from "./compoundKey";
import { stringifyFieldType } from "./fieldType";
import { wrapWithArray } from "./wrappers/array";
import { makeIntersection } from "./wrappers/intersect";
import { wrapWithNullable } from "./wrappers/nullable";
import { wrapWithPartial } from "./wrappers/partial";
import { makeUnion } from "./wrappers/union";

export function processWhere(
  models: DMMF.Model[] | Readonly<DMMF.Model[]>,
  processedEnums: ProcessedModel[],
): ProcessedModel[] {
  const processedWhere: ProcessedModel[] = [];
  for (const m of models) {
    const o = stringifyWhere(m, processedEnums);
    if (o) {
      processedWhere.push({ name: m.name, stringRepresentation: o });
    }
  }
  return processedWhere;
}

/**
 * Builds the filter object of a model. When `selfReference` is given, it also
 * gets the `AND` / `OR` / `NOT` operators, which refer to the filter object by
 * that name within the enclosing `Type.Cyclic`.
 */
function stringifyWhereObject(
  data: DMMF.Model,
  processedEnums: ProcessedModel[],
  selfReference?: string,
) {
  const modelAnnotations = extractAnnotations(data.documentation);
  const fields = data.fields
    .map((field) => {
      const annotations = extractAnnotations(field.documentation);
      if (annotations.isHidden) return undefined;

      let stringifiedType = stringifyFieldType(field, annotations, processedEnums);
      if (stringifiedType === undefined) return undefined;

      if (field.isList) {
        stringifiedType = wrapWithArray(stringifiedType);
      }

      // Prisma matches missing values with `null`.
      if (!field.isRequired) {
        stringifiedType = wrapWithNullable(stringifiedType);
      }

      return `${field.name}: ${stringifiedType}`;
    })
    .filter((x) => x) as string[];

  const logicalOperators = selfReference ? [AND_OR_NOT(selfReference)] : [];

  return wrapWithPartial(
    `${getConfig().typeboxImportVariableName}.Object({${[...logicalOperators, ...fields].join(
      ",",
    )}},${generateTypeboxOptions({
      excludeAdditionalProperties: true,
      input: modelAnnotations,
    })})`,
    modelAnnotations,
  );
}

export function stringifyWhere(data: DMMF.Model, processedEnums: ProcessedModel[]) {
  if (extractAnnotations(data.documentation).isHidden) return undefined;

  if (getConfig().logicalOperators) {
    return `${getConfig().typeboxImportVariableName}.Cyclic({${data.name}: ${stringifyWhereObject(
      data,
      processedEnums,
      data.name,
    )}}, "${data.name}")`;
  }

  return stringifyWhereObject(data, processedEnums);
}

export function processWhereUnique(
  models: DMMF.Model[] | Readonly<DMMF.Model[]>,
  processedEnums: ProcessedModel[],
): ProcessedModel[] {
  const processedWhereUnique: ProcessedModel[] = [];
  for (const m of models) {
    const o = stringifyWhereUnique(m, processedEnums);
    if (o) {
      processedWhereUnique.push({ name: m.name, stringRepresentation: o });
    }
  }
  return processedWhereUnique;
}

export function stringifyWhereUnique(data: DMMF.Model, processedEnums: ProcessedModel[]) {
  const modelAnnotations = extractAnnotations(data.documentation);
  if (modelAnnotations.isHidden) return undefined;

  const uniqueCompositeFields = getCompoundKeys(data)
    .map(({ name: compositeName, fields }) => {
      const fieldObjects = fields.map(
        // oxlint-disable-next-line typescript/no-non-null-assertion -- this must exist
        (f) => data.fields.find((field) => field.name === f)!,
      );

      const stringifiedFieldObjects = fieldObjects.map((f) => {
        const annotations = extractAnnotations(f.documentation);
        if (annotations.isHidden) return undefined;

        const stringifiedType = stringifyFieldType(f, annotations, processedEnums);
        if (stringifiedType === undefined) {
          throw new Error("Invalid type for unique composite generation");
        }

        return `${f.name}: ${stringifiedType}`;
      });

      // Prisma needs every member of the key, so it is unusable once one is hidden.
      if (stringifiedFieldObjects.includes(undefined)) return undefined;

      const compositeObject = `${
        getConfig().typeboxImportVariableName
      }.Object({${stringifiedFieldObjects.join(
        ",",
      )}}, ${generateTypeboxOptions({ excludeAdditionalProperties: true })})`;

      return `${compositeName}: ${compositeObject}`;
    })
    .filter((x) => x) as string[];

  const allFields = data.fields
    .map((field) => {
      const annotations = extractAnnotations(field.documentation);
      if (annotations.isHidden) return undefined;

      let stringifiedType = stringifyFieldType(field, annotations, processedEnums);
      if (stringifiedType === undefined) return undefined;

      if (field.isList) {
        stringifiedType = wrapWithArray(stringifiedType);
      }

      // Prisma matches missing values with `null`, except on unique fields here.
      if (!field.isRequired && !field.isUnique) {
        stringifiedType = wrapWithNullable(stringifiedType);
      }

      return `${field.name}: ${stringifiedType}`;
    })
    .filter((x) => x) as string[];

  const uniqueFields = data.fields
    .map((field) => {
      const annotations = extractAnnotations(field.documentation);
      if (annotations.isHidden) return undefined;
      if (!field.isUnique && !field.isId) return undefined;

      let stringifiedType = stringifyFieldType(field, annotations, processedEnums);
      if (stringifiedType === undefined) return undefined;

      if (field.isList) {
        stringifiedType = wrapWithArray(stringifiedType);
      }

      return `${field.name}: ${stringifiedType}`;
    })
    .filter((x) => x) as string[];

  const typebox = getConfig().typeboxImportVariableName;

  // Every key has to live in one object: `additionalProperties: false` only
  // sees the properties of its own object, so spreading the keys over several
  // intersected objects would make each of them reject the others' keys.
  const buildSchema = (logicalOperators: string[]) =>
    makeIntersection(
      [
        wrapWithPartial(
          `${typebox}.Object({${[...logicalOperators, ...allFields, ...uniqueCompositeFields].join(
            ",",
          )}},${generateTypeboxOptions({
            excludeAdditionalProperties: true,
            input: modelAnnotations,
          })})`,
          modelAnnotations,
        ),
        // At least one unique key is required. These objects stay open for the
        // same reason: the object above already rejects unknown keys.
        makeUnion(
          [...uniqueFields, ...uniqueCompositeFields].map((f) => `${typebox}.Object({${f}})`),
          "",
        ),
      ],
      "",
    );

  if (getConfig().logicalOperators) {
    // Nested conditions are ordinary filters: only the top level needs a unique key.
    const whereName = `${data.name}Where`;
    return `${typebox}.Cyclic({${data.name}: ${buildSchema([AND_OR_NOT(whereName)])},${whereName}: ${stringifyWhereObject(
      data,
      processedEnums,
      whereName,
    )}}, "${data.name}")`;
  }

  return buildSchema([]);
}

function AND_OR_NOT(reference: string) {
  const self = `${getConfig().typeboxImportVariableName}.Ref("${reference}")`;
  return `AND: ${getConfig().typeboxImportVariableName}.Union([${self}, ${wrapWithArray(self)}]),
	NOT: ${getConfig().typeboxImportVariableName}.Union([${self}, ${wrapWithArray(self)}]),
	OR: ${wrapWithArray(self)}`;
}
