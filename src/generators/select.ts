import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations } from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { processModels } from "./processModels";
import { wrapWithPartial } from "./wrappers/partial";

export function processSelect(models: readonly DMMF.Model[]): ProcessedModel[] {
  return processModels(models, (m) => stringifySelect(m));
}

export function stringifySelect(data: DMMF.Model) {
  const modelAnnotations = extractAnnotations(data.documentation);

  if (modelAnnotations.isHidden) return undefined;

  const fields = data.fields
    .map((field) => {
      const annotations = extractAnnotations(field.documentation);
      if (annotations.isHidden) return undefined;

      return `${field.name}: ${getConfig().typeboxImportVariableName}.Boolean()`;
    })
    .filter((x) => x) as string[];

  fields.push(`_count: ${getConfig().typeboxImportVariableName}.Boolean()`);

  const ret = `${getConfig().typeboxImportVariableName}.Object({${[...fields].join(
    ",",
  )}},${generateTypeboxOptions({ input: modelAnnotations })})\n`;

  return wrapWithPartial(ret, modelAnnotations);
}
