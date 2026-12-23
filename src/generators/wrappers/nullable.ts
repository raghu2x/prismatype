import { getConfig, NULLABLE_NAME } from "../../config";

export function nullableType() {
  return `import { ${
    getConfig().typeboxImportVariableName
  }, type TSchema } from "${getConfig().typeboxImportDependencyName}"
export const ${NULLABLE_NAME} = <T extends TSchema>(schema: T) => ${
    getConfig().typeboxImportVariableName
  }.Union([${getConfig().typeboxImportVariableName}.Null(), schema])\n`;
}

/** Model files import the helper from the folder above them. */
export function nullableImport() {
  return `import { ${NULLABLE_NAME} } from "../${NULLABLE_NAME}${getConfig().importFileExtension}"\n`;
}

export function wrapWithNullable(input: string) {
  return `${NULLABLE_NAME}(${input})`;
}
