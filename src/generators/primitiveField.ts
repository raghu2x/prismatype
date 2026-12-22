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
}) {
  if (fieldType === "Int") {
    return `${getConfig().typeboxImportVariableName}.Integer(${options})`;
  }

  if (fieldType === "Float") {
    return `${getConfig().typeboxImportVariableName}.Number(${options})`;
  }

  if (fieldType === "BigInt") {
    const { typeboxImportVariableName: typebox, useJsonTypes } = getConfig();
    // bigint has no JSON representation, so JSON output keeps the number form
    if (useJsonTypes) return `${typebox}.Integer(${options})`;

    // Prisma returns a bigint and accepts a number as input
    return makeUnion([`${typebox}.BigInt()`, `${typebox}.Integer()`], options);
  }

  if (fieldType === "Decimal") {
    const { typeboxImportVariableName: typebox, useJsonTypes } = getConfig();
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
  }

  if (fieldType === "String") {
    return `${getConfig().typeboxImportVariableName}.String(${options})`;
  }

  if (["DateTime"].includes(fieldType)) {
    const config = getConfig();
    if (config.useJsonTypes === "transformer") {
      return `${TRANSFORM_DATE_NAME}(${options})`;
    }

    if (config.useJsonTypes) {
      let opts = options;
      if (opts.includes("{") && opts.includes("}")) {
        opts = opts.replace("{", "{ format: 'date-time', ");
      } else {
        opts = `{ format: 'date-time' }`;
      }
      return `${config.typeboxImportVariableName}.String(${opts})`;
    }

    // typebox >= 1.0 has no Type.Date, validate the JS Date instance via Refine
    return `${config.typeboxImportVariableName}.Refine(${config.typeboxImportVariableName}.Unsafe<Date>(${options || "{}"}), (value) => value instanceof Date)`;
  }

  if (fieldType === "Json") {
    return `${getConfig().typeboxImportVariableName}.Any(${options})`;
  }

  if (fieldType === "Boolean") {
    return `${getConfig().typeboxImportVariableName}.Boolean(${options})`;
  }

  if (fieldType === "Bytes") {
    const config = getConfig();
    if (config.useJsonTypes) {
      const base64 = `contentEncoding: 'base64', pattern: '^[A-Za-z0-9+/]*={0,2}$'`;
      const base64Options = options ? `{ ${base64}, ${options.slice(1)}` : `{ ${base64} }`;
      const base64String = `${config.typeboxImportVariableName}.String(${base64Options})`;
      if (config.useJsonTypes !== "transformer") return base64String;

      return `${config.typeboxImportVariableName}.Codec(${base64String}).Decode((value) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0))).Encode((value) => btoa(Array.from(value, (byte) => String.fromCharCode(byte)).join("")))`;
    }

    // typebox >= 1.0 has no Type.Uint8Array, validate the instance via Refine
    return `${config.typeboxImportVariableName}.Refine(${config.typeboxImportVariableName}.Unsafe<Uint8Array>(${options || "{}"}), (value) => value instanceof Uint8Array)`;
  }

  throw new Error("Invalid type for primitive generation");
}
