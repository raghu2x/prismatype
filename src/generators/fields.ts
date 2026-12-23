import type { DMMF } from "@prisma/generator-helper";
import {
  type Annotations,
  extractAnnotations,
  isHiddenIn,
  type SchemaMode,
} from "../annotations/annotations";
import { wrapWithArray } from "./wrappers/array";
import { wrapWithNullable } from "./wrappers/nullable";

/**
 * Lists `name: type` for each field that is visible in `mode`, with the type
 * that `stringify` returns. A field it returns `undefined` for is left out.
 */
export function stringifyFields(
  fields: readonly DMMF.Field[],
  mode: SchemaMode,
  stringify: (field: DMMF.Field, annotations: Annotations) => string | undefined,
): string[] {
  return fields.flatMap((field) => {
    const annotations = extractAnnotations(field.documentation);
    if (isHiddenIn(annotations, mode)) return [];

    const type = stringify(field, annotations);
    return type === undefined ? [] : [`${field.name}: ${type}`];
  });
}

/** Turns the type of a single value into that of the field: a list, or possibly `null`. */
export function wrapFieldType(
  type: string,
  field: DMMF.Field,
  isNullable = !field.isRequired,
): string {
  const listed = field.isList ? wrapWithArray(type) : type;
  return isNullable ? wrapWithNullable(listed) : listed;
}
