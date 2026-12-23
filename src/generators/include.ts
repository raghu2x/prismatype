import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations } from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import { getConfig } from "../config";
import type { ProcessedModel } from "../model";
import { isRelationField } from "./compositeField";
import { stringifyFields } from "./fields";
import { processModels } from "./processModels";
import { makeObject } from "./wrappers/object";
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
  const annotations = extractAnnotations(data.documentation);
  if (annotations.isHidden) return undefined;

  const boolean = `${getConfig().typeboxImportVariableName}.Boolean()`;
  const fields = stringifyFields(data.fields, "output", (field) =>
    isRelationField(field, compositeTypeNames) ? boolean : undefined,
  );

  return wrapWithPartial(
    makeObject([...fields, `_count: ${boolean}`], generateTypeboxOptions({ input: annotations })),
    annotations,
  );
}
