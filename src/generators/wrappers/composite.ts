import { generateTypeboxOptions } from "../../annotations/options";
import { getConfig } from "../../config";

export function makeComposite(inputModels: string[], additionalProperties?: string) {
  const config = getConfig();
  const models = inputModels.map((i) => `${config.exportedTypePrefix}${i}`).join(",");

  const options = additionalProperties
    ? `{additionalProperties: ${additionalProperties}}`
    : generateTypeboxOptions();

  // typebox >= 1.0 has no Type.Composite, Evaluate(Intersect) produces the same flattened object
  return `${config.typeboxImportVariableName}.Evaluate(${config.typeboxImportVariableName}.Intersect([${models}]), ${options})\n`;
}
