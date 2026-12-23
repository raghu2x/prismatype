import { generateTypeboxOptions } from "../../annotations/options";
import { getConfig } from "../../config";

export function makeUnion(
  inputModels: string[],
  options = generateTypeboxOptions({ emitAdditionalProperties: true }),
) {
  return `${getConfig().typeboxImportVariableName}.Union([${inputModels.join(",")}], ${options})\n`;
}
