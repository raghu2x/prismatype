import type { DMMF } from "@prisma/generator-helper";

export type CompoundKey = {
  /** The key Prisma Client nests the fields under in a unique lookup. */
  name: string;
  fields: readonly string[];
};

function toKey(fields: readonly string[], name: string | null | undefined): CompoundKey {
  return { name: name ?? fields.join("_"), fields };
}

/**
 * Lists the multi-field keys that identify a record: a compound `@@id([...])`
 * (which Prisma does not repeat in `uniqueFields`) followed by every compound
 * `@@unique([...])`. Each is named after its `name:` argument, or else after its
 * fields joined with `_`.
 */
export function getCompoundKeys(model: DMMF.Model): CompoundKey[] {
  // `uniqueFields` holds only the fields; the names are in `uniqueIndexes`.
  const uniqueName = (fields: readonly string[]) =>
    model.uniqueIndexes.find((index) => index.fields.join() === fields.join())?.name;

  return [
    toKey(model.primaryKey?.fields ?? [], model.primaryKey?.name),
    ...model.uniqueFields.map((fields) => toKey(fields, uniqueName(fields))),
  ].filter((key) => key.fields.length > 1);
}
