import type { DMMF } from "@prisma/generator-helper";

export type CompoundKey = {
  /** The key Prisma Client nests the fields under in a unique lookup. */
  name: string;
  fields: readonly string[];
};

/**
 * Lists the multi-field keys that identify a record: a compound `@@id([...])`
 * (which Prisma does not repeat in `uniqueFields`) followed by every compound
 * `@@unique([...])`.
 */
export function getCompoundKeys(model: DMMF.Model): CompoundKey[] {
  return [model.primaryKey?.fields ?? [], ...model.uniqueFields]
    .filter((fields) => fields.length > 1)
    .map((fields) => ({ name: fields.join("_"), fields }));
}
