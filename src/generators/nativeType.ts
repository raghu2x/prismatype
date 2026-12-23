import type { DMMF } from "@prisma/generator-helper";

/**
 * Native database column types that carry a length argument prismatype can turn
 * into a TypeBox `maxLength` string constraint. Matched case-insensitively so
 * the different provider spellings (`VarChar`, `NVarChar`, `Char`, `NChar`,
 * `VarChar2`, ...) all resolve. Length-less text types (`Text`, `LongText`,
 * `Bytes`, ...) are intentionally absent: they have no bound to derive.
 */
const LENGTH_BEARING_NATIVE_TYPES = new Set([
  "char",
  "nchar",
  "varchar",
  "nvarchar",
  "varchar2",
  "nvarchar2",
]);

/**
 * Derives the `maxLength` of a string field from its native database type, or
 * `undefined` when that has no length.
 *
 * Fixed-length `Char(n)` is treated like `VarChar(n)`: only a `maxLength` is
 * derived, never a `minLength`, so unpadded input is still accepted.
 */
export function deriveNativeMaxLength(field: DMMF.Field): number | undefined {
  const nativeType = field.nativeType;
  if (!nativeType) {
    return undefined;
  }

  const [name, args] = nativeType;
  if (!LENGTH_BEARING_NATIVE_TYPES.has(name.toLowerCase())) {
    return undefined;
  }

  const rawLength = args?.[0];
  if (rawLength === undefined) {
    return undefined;
  }

  const length = Number.parseInt(rawLength, 10);
  if (!Number.isInteger(length) || length <= 0) {
    return undefined;
  }

  return length;
}
