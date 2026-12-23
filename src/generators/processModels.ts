import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations } from "../annotations/annotations";
import { getOwnAdditionalProperties } from "../annotations/options";
import type { ProcessedModel } from "../model";

/**
 * Runs `stringify` over every model, leaving out those it returns `undefined`
 * for because an annotation hides them.
 */
export function processModels(
  models: readonly DMMF.Model[],
  stringify: (model: DMMF.Model) => string | undefined,
): ProcessedModel[] {
  return models.flatMap((model) => {
    const stringRepresentation = stringify(model);
    if (!stringRepresentation) return [];

    const additionalProperties = getOwnAdditionalProperties(
      extractAnnotations(model.documentation),
    );
    return [
      {
        name: model.name,
        stringRepresentation,
        ...(additionalProperties && { additionalProperties }),
      },
    ];
  });
}
