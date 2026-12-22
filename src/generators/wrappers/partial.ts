import { generateTypeboxOptions } from "../../annotations/options";
import { getConfig } from "../../config";

/**
 * `Type.Partial` does not carry over `additionalProperties` from the object it
 * wraps, so it is always set on the partial itself. Without it, unknown keys
 * would be accepted.
 */
export function wrapWithPartial(input: string) {
  return `${
    getConfig().typeboxImportVariableName
  }.Partial(${input}, ${generateTypeboxOptions({ excludeAdditionalProperties: true })})`;
}
