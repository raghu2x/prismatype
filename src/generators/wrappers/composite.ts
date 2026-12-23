import { generateTypeboxOptions } from "../../annotations/options";
import { getConfig } from "../../config";

export function makeComposite(inputModels: string[], additionalProperties?: string) {
  const config = getConfig();
  const models = inputModels.map((i) => `${config.exportedTypePrefix}${i}`).join(",");

  const options = additionalProperties
    ? `{additionalProperties: ${additionalProperties}}`
    : generateTypeboxOptions();

  // TypeBox 1.x has no `Type.Composite`; this produces the same flattened object.
  return `${config.typeboxImportVariableName}.Evaluate(${config.typeboxImportVariableName}.Intersect([${models}]), ${options})\n`;
}
