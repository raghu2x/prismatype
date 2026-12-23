import type { DMMF } from "@prisma/generator-helper";
import { type Annotations, getTypeOverwrite } from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { enumNameToExportedName } from "./enum";
import { deriveNativeMaxLength } from "./nativeType";
import { isPrimitivePrismaFieldType, stringifyPrimitiveType } from "./primitiveField";

/** Whether Prisma fills in the field itself when it is left out on create. */
export function isOptionalOnCreate(field: DMMF.Field) {
  return !field.isRequired || field.hasDefaultValue || field.isList || field.isUpdatedAt === true;
}

/**
 * Maps a single Prisma field to its base TypeBox type string.
 *
 * It is the type set with `@prismatype.typeOverwrite`, or else that of the
 * scalar or enum. Returns `undefined` for relations and composite types.
 * Callers take care of lists, `null`, optional and hidden fields.
 *
 * `isInput` is set for the input models. Only those get a `maxLength` from the
 * native type of the column (see `deriveDbStringConstraints`).
 */
export function stringifyFieldType(
  field: DMMF.Field,
  annotations: Annotations,
  processedEnums: ProcessedModel[],
  isInput = false,
): string | undefined {
  const isEnum = processedEnums.some((e) => e.name === field.type);
  if (!isEnum && !isPrimitivePrismaFieldType(field.type)) return undefined;

  const overwrittenType = getTypeOverwrite(annotations);
  if (overwrittenType) return overwrittenType;

  if (isPrimitivePrismaFieldType(field.type)) {
    const maxLength =
      isInput && getConfig().deriveDbStringConstraints ? deriveNativeMaxLength(field) : undefined;

    return stringifyPrimitiveType({
      fieldType: field.type,
      options: generateTypeboxOptions({
        emitAdditionalProperties: false,
        input: annotations,
        derivedOptions: maxLength === undefined ? {} : { maxLength: `${maxLength}` },
      }),
    });
  }

  const enumName = enumNameToExportedName(field.type);
  const options = generateTypeboxOptions({
    emitAdditionalProperties: false,
    input: annotations,
  });
  // The enum is shared between fields, so field options need a copy of it.
  return options
    ? `${getConfig().typeboxImportVariableName}.Enum(${enumName}.enum, ${options})`
    : enumName;
}
