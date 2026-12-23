import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations } from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { stringifyFields } from "./fields";
import { processModels } from "./processModels";
import { makeObject } from "./wrappers/object";
import { wrapWithPartial } from "./wrappers/partial";

export function processSelect(models: readonly DMMF.Model[]): ProcessedModel[] {
  return processModels(models, stringifySelect);
}

export function stringifySelect(data: DMMF.Model) {
  const annotations = extractAnnotations(data.documentation);
  if (annotations.isHidden) return undefined;

  const boolean = `${getConfig().typeboxImportVariableName}.Boolean()`;
  const fields = stringifyFields(data.fields, "output", () => boolean);

  return wrapWithPartial(
    makeObject([...fields, `_count: ${boolean}`], generateTypeboxOptions({ input: annotations })),
    annotations,
  );
}
