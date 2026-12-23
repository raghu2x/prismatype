import { getConfig } from "../../config";

export function makeUnion(members: string[], options: string) {
  return `${getConfig().typeboxImportVariableName}.Union([${members.join(",")}], ${options})\n`;
}
