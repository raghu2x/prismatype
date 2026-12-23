import { withDefaultOptions } from "../annotations/options";
import { getConfig, TRANSFORM_DATE_NAME } from "../config";
import { makeUnion } from "./wrappers/union";

const PrimitiveFields = [
  "Int",
  "BigInt",
  "Float",
  "Decimal",
  "String",
  "DateTime",
  "Json",
  "Boolean",
  "Bytes",
] as const;

export type PrimitivePrismaFieldType = (typeof PrimitiveFields)[number];

export function isPrimitivePrismaFieldType(str: string): str is PrimitivePrismaFieldType {
  // oxlint-disable-next-line typescript/no-explicit-any -- we want to check if the string is a valid primitive field
  return PrimitiveFields.includes(str as any);
}

export function stringifyPrimitiveType({
  fieldType,
  options,
}: {
  fieldType: PrimitivePrismaFieldType;
  options: string;
}): string {
  const { typeboxImportVariableName: typebox, useJsonTypes } = getConfig();

  switch (fieldType) {
    case "Int":
      return `${typebox}.Integer(${options})`;

    case "Float":
      return `${typebox}.Number(${options})`;

    case "String":
      return `${typebox}.String(${options})`;

    case "Boolean":
      return `${typebox}.Boolean(${options})`;

    case "Json":
      return `${typebox}.Any(${options})`;

    case "BigInt":
      // JSON has no bigint, so only the number form is left.
      if (useJsonTypes) return `${typebox}.Integer(${options})`;

      // Prisma returns a bigint and accepts a number as input.
      return makeUnion([`${typebox}.BigInt()`, `${typebox}.Integer()`], options);

    case "Decimal":
      if (useJsonTypes) return `${typebox}.Number(${options})`;

      // Prisma returns a decimal.js instance and accepts a number as input. The
      // instance is matched by shape, like Prisma does, to avoid importing it.
      return makeUnion(
        [
          `${typebox}.Number()`,
          `${typebox}.Refine(${typebox}.Unsafe<{ d: number[]; e: number; s: number; toFixed(): string }>({}), (value) => typeof value === "object" && value !== null && Array.isArray(value.d) && typeof value.toFixed === "function")`,
        ],
        options,
      );

    case "DateTime":
      if (useJsonTypes === "transformer") return `${TRANSFORM_DATE_NAME}(${options})`;
      if (useJsonTypes) {
        return `${typebox}.String(${withDefaultOptions(options, { format: "'date-time'" })})`;
      }
      return stringifyInstanceType("Date", options);

    case "Bytes": {
      if (!useJsonTypes) return stringifyInstanceType("Uint8Array", options);

      const base64Options = withDefaultOptions(options, {
        contentEncoding: "'base64'",
        pattern: "'^[A-Za-z0-9+/]*={0,2}$'",
      });
      const base64String = `${typebox}.String(${base64Options})`;
      if (useJsonTypes !== "transformer") return base64String;

      return `${typebox}.Codec(${base64String}).Decode((value) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0))).Encode((value) => btoa(Array.from(value, (byte) => String.fromCharCode(byte)).join("")))`;
    }
  }
}

/** TypeBox 1.x has no `Type.Date` or `Type.Uint8Array`, so check for an instance of the class. */
function stringifyInstanceType(className: string, options: string) {
  const typebox = getConfig().typeboxImportVariableName;
  return `${typebox}.Refine(${typebox}.Unsafe<${className}>(${options || "{}"}), (value) => value instanceof ${className})`;
}
