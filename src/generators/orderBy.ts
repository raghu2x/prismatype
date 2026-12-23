import type { DMMF } from "@prisma/generator-helper";
import { extractAnnotations } from "../annotations/annotations";
import { generateTypeboxOptions } from "../annotations/options";
import type { ProcessedModel } from "../model";
import { stringifyFields } from "./fields";
import { isPrimitivePrismaFieldType } from "./primitiveField";
import { processModels } from "./processModels";
import { makeEnum } from "./wrappers/enum";
import { makeObject } from "./wrappers/object";
import { wrapWithPartial } from "./wrappers/partial";

export function processOrderBy(models: readonly DMMF.Model[]): ProcessedModel[] {
  return processModels(models, stringifyOrderBy);
}

/** Only scalar and enum fields are included; ordering by a relation is not supported. */
export function stringifyOrderBy(data: DMMF.Model) {
  const annotations = extractAnnotations(data.documentation);
  if (annotations.isHidden) return undefined;

  const direction = makeEnum(["asc", "desc"]);
  const fields = stringifyFields(data.fields, "output", (field) =>
    isPrimitivePrismaFieldType(field.type) || field.kind === "enum" ? direction : undefined,
  );

  return wrapWithPartial(
    makeObject(fields, generateTypeboxOptions({ input: annotations })),
    annotations,
  );
}
