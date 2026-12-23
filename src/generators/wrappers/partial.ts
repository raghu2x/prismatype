import type { extractAnnotations } from "../../annotations/annotations";
import { getOwnAdditionalProperties } from "../../annotations/options";
import { getConfig } from "../../config";

/**
 * `Type.Partial` does not carry over `additionalProperties` from the object it
 * wraps, so it is always set on the partial itself. Without it, unknown keys
 * would be accepted. `annotations` are those of the wrapped object.
 */
export function wrapWithPartial(
  input: string,
  annotations?: ReturnType<typeof extractAnnotations>,
) {
  const own = annotations && getOwnAdditionalProperties(annotations);
  return `${
    getConfig().typeboxImportVariableName
  }.Partial(${input}, {additionalProperties: ${own ?? getConfig().additionalProperties}})`;
}
