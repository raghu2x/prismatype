import type { DMMF } from "@prisma/generator-helper";
import type { ProcessedModel } from "../model";
import { processModels } from "./processModels";
import { stringifyPlain } from "./plain";

export function processPlainInputCreate(
  models: readonly DMMF.Model[],
  processedEnums: ProcessedModel[],
  compositeSchemas: Map<string, string> = new Map(),
): ProcessedModel[] {
  return processModels(models, (m) =>
    stringifyPlain(m, processedEnums, true, false, compositeSchemas),
  );
}
