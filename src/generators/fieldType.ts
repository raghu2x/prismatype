import type { DMMF } from "@prisma/generator-helper";
import {
  type extractAnnotations,
  isOptionsVariant,
  isTypeOverwriteVariant,
} from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { enumNameToExportedName } from "./enum";
import { deriveNativeTypeOptions } from "./nativeType";
import {
  isPrimitivePrismaFieldType,
  type PrimitivePrismaFieldType,
  stringifyPrimitiveType,
} from "./primitiveField";

/**
 * Maps a single Prisma field to its base TypeBox type string.
 *
 * This is the shared core reused by the plain, where and where-unique
 * generators. It resolves, in order:
 *   1. a `@prismatype.typeOverwrite=` annotation (used verbatim),
 *   2. a primitive scalar via `stringifyPrimitiveType`,
 *   3. an enum reference via its exported name.
 *
 * Returns `undefined` for relation fields (anything that is neither a
 * primitive nor a known enum). Callers own list wrapping, nullability,
 * optionality and hidden-field filtering.
 *
 * `isInput` marks calls originating from the input models (InputCreate /
 * InputUpdate). Only those calls derive DB-native constraints (e.g. a
 * `maxLength` from `@db.VarChar(n)`) when `deriveDbStringConstraints` is on.
 */
export function stringifyFieldType(
  field: DMMF.Field,
  annotations: ReturnType<typeof extractAnnotations>,
  processedEnums: ProcessedModel[],
  isInput = false,
): string | undefined {
  const isEnum = processedEnums.some((e) => e.name === field.type);
  if (!isEnum && !isPrimitivePrismaFieldType(field.type)) return undefined;

  const overwrittenType = annotations.annotations.find(isTypeOverwriteVariant)?.value;
  if (overwrittenType) return overwrittenType;

  if (isPrimitivePrismaFieldType(field.type)) {
    // Derive DB-native constraints only for input models, only when enabled,
    // and never for overwritten types (handled by the early return above).
    const derivedOptions: string[] = [];
    if (isInput && getConfig().deriveDbStringConstraints) {
      const nativeOption = deriveNativeTypeOptions(field);
      // A key set by the user wins. Emitting both is a TypeScript error.
      const isOverridden = annotations.annotations.some(
        (a) => isOptionsVariant(a) && /\bmaxLength\b/.test(a.value),
      );
      if (nativeOption && !isOverridden) {
        derivedOptions.push(nativeOption);
      }
    }

    return stringifyPrimitiveType({
      fieldType: field.type as PrimitivePrismaFieldType,
      options: generateTypeboxOptions({
        excludeAdditionalProperties: false,
        input: annotations,
        derivedOptions,
      }),
    });
  }

  const enumName = enumNameToExportedName(field.type);
  const options = generateTypeboxOptions({
    excludeAdditionalProperties: false,
    input: annotations,
  });
  // The enum is shared between fields, so field options need a copy of it.
  return options
    ? `${getConfig().typeboxImportVariableName}.Enum(${enumName}.enum, ${options})`
    : enumName;
}
