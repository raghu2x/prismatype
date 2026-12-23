import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations, isHiddenIn } from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { isCompositeTypeField } from "./compositeField";
import { getCompoundKeys } from "./compoundKey";
import { enumNameToExportedName } from "./enum";
import { isPrimitivePrismaFieldType, stringifyPrimitiveType } from "./primitiveField";
import { processModels } from "./processModels";
import { wrapWithArray } from "./wrappers/array";
import { wrapWithNullable } from "./wrappers/nullable";
import { wrapWithOptional } from "./wrappers/optional";
import { wrapWithPartial } from "./wrappers/partial";

export function processRelations(
  models: readonly DMMF.Model[],
  processedPlain: ProcessedModel[],
  compositeTypeNames: ReadonlySet<string> = new Set(),
): ProcessedModel[] {
  return processModels(models, (m) => stringifyRelations(m, processedPlain, compositeTypeNames));
}

export function stringifyRelations(
  data: DMMF.Model,
  processedPlain: ProcessedModel[],
  compositeTypeNames: ReadonlySet<string> = new Set(),
) {
  const modelAnnotations = extractAnnotations(data.documentation);
  if (modelAnnotations.isHidden) return undefined;

  const fields = data.fields
    .map((field) => {
      const annotations = extractAnnotations(field.documentation);

      if (
        annotations.isHidden ||
        field.kind !== "object" ||
        isCompositeTypeField(field, compositeTypeNames)
      ) {
        return undefined;
      }

      let stringifiedType = processedPlain.find((e) => e.name === field.type)?.stringRepresentation;

      if (!stringifiedType) {
        return undefined;
      }

      if (field.isList) {
        stringifiedType = wrapWithArray(stringifiedType);
      }

      if (!field.isRequired) {
        stringifiedType = wrapWithNullable(stringifiedType);
      }

      return `${field.name}: ${stringifiedType}`;
    })
    .filter((x) => x) as string[];

  return `${getConfig().typeboxImportVariableName}.Object({${fields.join(
    ",",
  )}},${generateTypeboxOptions({ input: modelAnnotations })})\n`;
}

/** The type of a field that is (part of) the unique key a record is connected by. */
function stringifyKeyType(field: DMMF.Field, options: string): string | undefined {
  if (field.kind === "enum") return enumNameToExportedName(field.type);
  // Prisma does not allow Json fields in unique keys.
  if (!isPrimitivePrismaFieldType(field.type) || field.type === "Json") return undefined;
  return stringifyPrimitiveType({ fieldType: field.type, options });
}

/**
 * Builds the inner object used to uniquely identify a related record in a
 * `connect`/`disconnect` shape.
 *
 * Prisma allows identifying a record either by a single scalar `@id`/`@unique`
 * field (e.g. `{ id: ... }`) or by a compound key declared with `@@id([...])`
 * or `@@unique([...])`. For compound keys Prisma nests the fields under a key
 * that joins the field names with `_` (e.g. `{ userId_teamId: { userId, teamId } }`).
 *
 * Returns `undefined` when no supported unique identifier can be found.
 */
function stringifyConnectUnique(
  fieldType: string,
  allModels: readonly DMMF.Model[],
  options: string,
): string | undefined {
  const relatedModel = allModels.find((m) => m.name === fieldType);
  if (!relatedModel) return undefined;

  const typeboxImportVariableName = getConfig().typeboxImportVariableName;

  // Prefer a single scalar `@id` field, then any single `@unique` field.
  const singleKeys = [
    ...relatedModel.fields.filter((f) => f.isId),
    ...relatedModel.fields.filter((f) => f.isUnique && !f.isId),
  ];
  for (const key of singleKeys) {
    const keyType = stringifyKeyType(key, options);
    if (keyType) {
      return `${typeboxImportVariableName}.Object({
				${key.name}: ${keyType},
			}, ${options})`;
    }
  }

  // Fall back to a compound key, which Prisma looks up through a nested object.
  const compoundKey = getCompoundKeys(relatedModel)[0];
  if (!compoundKey) return undefined;

  const inner = compoundKey.fields.map((name) => {
    const scalar = relatedModel.fields.find((f) => f.name === name);
    if (!scalar) return undefined;
    const scalarType = stringifyKeyType(scalar, options);
    if (!scalarType) return undefined;
    return `${scalar.name}: ${scalarType}`;
  });

  if (inner.some((f) => f === undefined)) return undefined;

  return `${typeboxImportVariableName}.Object({
			${compoundKey.name}: ${typeboxImportVariableName}.Object({
				${inner.join(",")}
			}, ${options}),
		}, ${options})`;
}

export function processRelationsInput(
  models: readonly DMMF.Model[],
  mode: "create" | "update",
  compositeTypeNames: ReadonlySet<string> = new Set(),
): ProcessedModel[] {
  return processModels(models, (m) => stringifyRelationsInput(m, models, mode, compositeTypeNames));
}

/** Builds the `connect` / `disconnect` shapes for the relations of a model. */
export function stringifyRelationsInput(
  data: DMMF.Model,
  allModels: readonly DMMF.Model[],
  mode: "create" | "update",
  compositeTypeNames: ReadonlySet<string> = new Set(),
) {
  const modelAnnotations = extractAnnotations(data.documentation);
  if (isHiddenIn(modelAnnotations, mode)) return undefined;

  const fields = data.fields
    .map((field) => {
      const annotations = extractAnnotations(field.documentation);
      if (
        isHiddenIn(annotations, mode) ||
        field.kind !== "object" ||
        isCompositeTypeField(field, compositeTypeNames)
      ) {
        return undefined;
      }

      const uniqueKey = stringifyConnectUnique(
        field.type,
        allModels,
        generateTypeboxOptions({ input: annotations }),
      );
      if (!uniqueKey) {
        throw new Error(
          `Unsupported ID type: ${field.type} on model ${data.name} in relation ${field.name}`,
        );
      }

      const connect = field.isList ? wrapWithArray(uniqueKey) : uniqueKey;
      const stringifiedType =
        mode === "create"
          ? stringifyCreateRelation(field, connect)
          : stringifyUpdateRelation(field, connect, annotations);
      return `${field.name}: ${stringifiedType}`;
    })
    .filter((x) => x) as string[];

  const object = `${getConfig().typeboxImportVariableName}.Object({${fields.join(
    ",",
  )}},${generateTypeboxOptions({ input: modelAnnotations })})`;
  return mode === "create" ? object : wrapWithPartial(object, modelAnnotations);
}

function stringifyCreateRelation(field: DMMF.Field, connect: string) {
  const object = `${getConfig().typeboxImportVariableName}.Object({ connect: ${connect} }, ${generateTypeboxOptions()})`;
  return !field.isRequired || field.isList ? wrapWithOptional(object) : object;
}

function stringifyUpdateRelation(
  field: DMMF.Field,
  connect: string,
  annotations: ReturnType<typeof extractAnnotations>,
) {
  const typebox = getConfig().typeboxImportVariableName;
  const options = generateTypeboxOptions({ input: annotations });

  // A required relation can only be replaced, not disconnected.
  if (field.isRequired && !field.isList) {
    return `${typebox}.Object({ connect: ${connect} }, ${options})`;
  }

  const disconnect = field.isList ? connect : `${typebox}.Boolean()`;
  return wrapWithPartial(
    `${typebox}.Object({ connect: ${connect}, disconnect: ${disconnect} }, ${options})`,
    annotations,
  );
}
