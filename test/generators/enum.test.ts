import { beforeEach, describe, expect, spyOn, test } from "bun:test";
import {
  enumNameToExportedName,
  getUsedEnumImports,
  processEnums,
  stringifyEnum,
} from "../../src/generators/enum";
import type { ProcessedModel } from "../../src/model";
import { datamodelEnum } from "../fixtures/dmmf";
import { resetConfig } from "../helpers";

describe("stringifyEnum", () => {
  beforeEach(() => resetConfig());

  test("emits a Type.Enum of the quoted values", () => {
    const out = stringifyEnum(datamodelEnum("Role", ["USER", "ADMIN"]));
    expect(out).toBe("Type.Enum(['USER','ADMIN'], )\n");
  });
});

describe("enumNameToExportedName", () => {
  beforeEach(() => resetConfig());

  test("returns the bare name by default", () => {
    expect(enumNameToExportedName("Role")).toBe("Role");
  });

  test("applies the exported type prefix", () => {
    resetConfig({ exportedTypePrefix: "Db" });
    expect(enumNameToExportedName("Role")).toBe("DbRole");
  });
});

describe("getUsedEnumImports", () => {
  beforeEach(() => resetConfig());

  const enums: ProcessedModel[] = [
    { name: "Role", stringRepresentation: "" },
    { name: "Status", stringRepresentation: "" },
  ];

  test("returns only enums referenced in the content", () => {
    expect(getUsedEnumImports("something Role something", enums)).toEqual(["Role"]);
  });

  test("uses word boundaries (does not match a substring)", () => {
    // "Roles" should not match the "Role" enum name.
    expect(getUsedEnumImports("Roles", enums)).toEqual([]);
  });

  test("returns empty when nothing is referenced", () => {
    expect(getUsedEnumImports("no enums here", enums)).toEqual([]);
  });
});

describe("processEnums", () => {
  beforeEach(() => resetConfig());

  test("returns one entry per enum", () => {
    const out = processEnums([datamodelEnum("Role", ["A"]), datamodelEnum("Status", ["B"])]);
    expect(out.map((e) => e.name)).toEqual(["Role", "Status"]);
  });

  test("ignores @prismatype.hide on an enum and warns about it", () => {
    const log = spyOn(console, "log").mockImplementation(() => {});
    try {
      const hidden = { ...datamodelEnum("Role", ["A"]), documentation: "@prismatype.hide" };
      const out = processEnums([hidden, datamodelEnum("Status", ["B"])]);

      expect(out.map((e) => e.name)).toEqual(["Role", "Status"]);
      expect(log).toHaveBeenCalledTimes(1);
      expect(log.mock.calls[0]?.[0]).toContain('no effect on enum "Role"');
    } finally {
      log.mockRestore();
    }
  });
});

test("getUsedEnumImports finds names with a $ in the prefix", () => {
  resetConfig({ exportedTypePrefix: "$" });
  const enums = [
    { name: "Role", stringRepresentation: "" },
    { name: "Status", stringRepresentation: "" },
  ];
  expect(getUsedEnumImports("Type.Object({ role: $Role })", enums)).toEqual(["$Role"]);
});
