import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations } from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { getCompoundKeys } from "./compoundKey";
import { processModels } from "./processModels";
import { stringifyFields, wrapFieldType } from "./fields";
import { stringifyFieldType } from "./fieldType";
import { wrapWithArray } from "./wrappers/array";
import { makeIntersection } from "./wrappers/intersect";
import { makeObject } from "./wrappers/object";
import { wrapWithPartial } from "./wrappers/partial";
import { makeUnion } from "./wrappers/union";

export function processWhere(
  models: readonly DMMF.Model[],
  processedEnums: ProcessedModel[],
): ProcessedModel[] {
  return processModels(models, (m) => stringifyWhere(m, processedEnums));
}

/** Lists `name: type` for each field that can be filtered on. */
function stringifyFilterFields(
  fields: readonly DMMF.Field[],
  processedEnums: ProcessedModel[],
  isNullable: (field: DMMF.Field) => boolean,
): string[] {
  return stringifyFields(fields, "output", (field, annotations) => {
    const type = stringifyFieldType(field, annotations, processedEnums);
    return type && wrapFieldType(type, field, isNullable(field));
  });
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
  // Prisma matches missing values with `null`.
  const fields = stringifyFilterFields(data.fields, processedEnums, (f) => !f.isRequired);
  const logicalOperators = selfReference ? [AND_OR_NOT(selfReference)] : [];

  return wrapWithPartial(
    makeObject(
      [...logicalOperators, ...fields],
      generateTypeboxOptions({ emitAdditionalProperties: true, input: modelAnnotations }),
    ),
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
  models: readonly DMMF.Model[],
  processedEnums: ProcessedModel[],
): ProcessedModel[] {
  return processModels(models, (m) => stringifyWhereUnique(m, processedEnums));
}

export function stringifyWhereUnique(data: DMMF.Model, processedEnums: ProcessedModel[]) {
  const modelAnnotations = extractAnnotations(data.documentation);
  if (modelAnnotations.isHidden) return undefined;

  const compoundKeys = getCompoundKeys(data).flatMap(({ name, fields }) => {
    const members = stringifyFields(
      fields.flatMap((member) => data.fields.filter((field) => field.name === member)),
      "output",
      (field, annotations) => stringifyFieldType(field, annotations, processedEnums),
    );
    // Prisma needs every member of the key, so it is unusable once one is missing: hidden, or not
    // described by Prisma (an `Unsupported` field, or one inside a composite type).
    if (members.length < fields.length) return [];

    const options = generateTypeboxOptions({ emitAdditionalProperties: true });
    return [`${name}: ${makeObject(members, options)}`];
  });

  const allFields = stringifyFilterFields(
    data.fields,
    processedEnums,
    // Prisma matches missing values with `null`, except on unique fields here.
    (f) => !f.isRequired && !f.isUnique,
  );
  const uniqueFields = stringifyFilterFields(
    data.fields.filter((f) => f.isUnique || f.isId),
    processedEnums,
    () => false,
  );

  const typebox = getConfig().typeboxImportVariableName;

  // Every key has to live in one object: `additionalProperties: false` only
  // sees the properties of its own object, so spreading the keys over several
  // intersected objects would make each of them reject the others' keys.
  const buildSchema = (logicalOperators: string[]) =>
    makeIntersection(
      [
        wrapWithPartial(
          makeObject(
            [...logicalOperators, ...allFields, ...compoundKeys],
            generateTypeboxOptions({ emitAdditionalProperties: true, input: modelAnnotations }),
          ),
          modelAnnotations,
        ),
        // At least one unique key is required. These objects stay open for the
        // same reason: the object above already rejects unknown keys.
        makeUnion(
          [...uniqueFields, ...compoundKeys].map((key) => makeObject([key], "")),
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
