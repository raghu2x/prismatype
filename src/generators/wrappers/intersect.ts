import { generateTypeboxOptions } from "../../annotations/options";
import { getConfig } from "../../config";

export function makeIntersection(
  inputModels: string[],
  options = generateTypeboxOptions({ emitAdditionalProperties: true }),
) {
  return `${getConfig().typeboxImportVariableName}.Intersect([${inputModels.join(
    ",",
  )}], ${options})\n`;
}
