import type { DMMF } from "@prisma/generator-helper";
import { getConfig } from "./config";
import { buildCompositeSchemas } from "./generators/compositeField";
import { processEnums } from "./generators/enum";
import { processInclude } from "./generators/include";
import { processOrderBy } from "./generators/orderBy";
import { processPlain } from "./generators/plain";
import { processRelations, processRelationsInput } from "./generators/relations";
import { processSelect } from "./generators/select";
import { processWhere, processWhereUnique } from "./generators/where";
import type { Collections } from "./model";

/** Runs every generator over the parsed Prisma schema. */
export function generateSchemas({
  models,
  enums,
  types,
}: Pick<DMMF.Datamodel, "models" | "enums" | "types">): Collections {
  const processedEnums = processEnums(enums);
  // The names of the MongoDB composite types tell their fields from relations.
  const compositeTypeNames = new Set(types.map((t) => t.name));
  const plainOf = (of: readonly DMMF.Model[], mode: "output" | "create" | "update") =>
    processPlain(of, processedEnums, mode, buildCompositeSchemas(types, processedEnums, mode));

  const plain = plainOf(models, "output");
  const inputModels = getConfig().inputModel ? models : [];

  return {
    enums: processedEnums,
    plain,
    relations: processRelations(models, plain, compositeTypeNames),
    where: processWhere(models, processedEnums),
    whereUnique: processWhereUnique(models, processedEnums),
    plainInputCreate: plainOf(inputModels, "create"),
    plainInputUpdate: plainOf(inputModels, "update"),
    relationsInputCreate: processRelationsInput(inputModels, "create", compositeTypeNames),
    relationsInputUpdate: processRelationsInput(inputModels, "update", compositeTypeNames),
    select: processSelect(models),
    include: processInclude(models, compositeTypeNames),
    orderBy: processOrderBy(models),
  };
}
