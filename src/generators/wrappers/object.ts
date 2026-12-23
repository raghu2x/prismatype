import { getConfig } from "../../config";

/** `fields` are `name: type` strings; `options` is an options string, which may be empty. */
export function makeObject(fields: readonly string[], options: string) {
  return `${getConfig().typeboxImportVariableName}.Object({${fields.join(",")}},${options})`;
}
