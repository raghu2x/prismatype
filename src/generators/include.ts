import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations } from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { isCompositeTypeField } from "./compositeField";
import { processModels } from "./processModels";
import { wrapWithPartial } from "./wrappers/partial";

export function processInclude(
  models: readonly DMMF.Model[],
  compositeTypeNames: ReadonlySet<string> = new Set(),
): ProcessedModel[] {
  return processModels(models, (m) => stringifyInclude(m, compositeTypeNames));
}

export function stringifyInclude(
  data: DMMF.Model,
  compositeTypeNames: ReadonlySet<string> = new Set(),
) {
  const modelAnnotations = extractAnnotations(data.documentation);

  if (modelAnnotations.isHidden) return undefined;

  const fields = data.fields
    .map((field) => {
      const annotations = extractAnnotations(field.documentation);
      if (annotations.isHidden) return undefined;

      if (field.kind !== "object" || isCompositeTypeField(field, compositeTypeNames)) {
        return undefined;
      }

      return `${field.name}: ${getConfig().typeboxImportVariableName}.Boolean()`;
    })
    .filter((x) => x) as string[];

  fields.push(`_count: ${getConfig().typeboxImportVariableName}.Boolean()`);

  const ret = `${getConfig().typeboxImportVariableName}.Object({${[...fields].join(
    ",",
  )}},${generateTypeboxOptions({ input: modelAnnotations })})\n`;

  return wrapWithPartial(ret, modelAnnotations);
}
