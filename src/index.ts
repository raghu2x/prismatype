import { generatorHandler } from "@prisma/generator-helper";
import { setConfig } from "./config";
import { generateSchemas } from "./generate";
import { write } from "./writer";

generatorHandler({
  onManifest() {
    return {
      defaultOutput: "./prismatype",
      prettyName: "prismatype",
    };
  },
  async onGenerate(options) {
    // Prisma resolves `output` itself and passes it separately from the other options.
    setConfig({ ...options.generator.config, output: options.generator.output?.value });
    await write(generateSchemas(options.dmmf.datamodel));
  },
});
