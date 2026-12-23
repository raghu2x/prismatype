import { getConfig } from "../../config";

export function makeEnum(values: string[], options = "") {
  const variants = values.map((v) => `'${v}'`).join(",");
  return `${getConfig().typeboxImportVariableName}.Enum([${variants}], ${options})\n`;
}
