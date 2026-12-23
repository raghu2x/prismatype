import { getConfig } from "../../config";

export function makeIntersection(members: string[]) {
  return `${getConfig().typeboxImportVariableName}.Intersect([${members.join(",")}])\n`;
}
