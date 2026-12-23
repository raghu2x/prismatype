import { getConfig, TRANSFORM_DATE_NAME } from "../config";

export function transformDateType() {
  const config = getConfig();
  return `import { ${config.typeboxImportVariableName} } from "${config.typeboxImportDependencyName}";
  export const ${TRANSFORM_DATE_NAME} = (options?: Parameters<typeof ${config.typeboxImportVariableName}.String>[0]) => ${config.typeboxImportVariableName}.Codec(${config.typeboxImportVariableName}.String({ format: 'date-time', ...options }))
   .Decode((value) => new Date(value))
   .Encode((value) => value.toISOString())\n`;
}

/** Model files import the helper from the folder above them. */
export function transformDateImportStatement() {
  return `import { ${TRANSFORM_DATE_NAME} } from "../${TRANSFORM_DATE_NAME}${getConfig().importFileExtension}"\n`;
}
