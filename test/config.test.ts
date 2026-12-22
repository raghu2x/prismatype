import { describe, expect, spyOn, test } from "bun:test";
import { getConfig, setConfig } from "../src/config";

describe("config", () => {
  test("applies documented defaults", () => {
    setConfig({ output: "./out" });
    const c = getConfig();

    expect(c.output).toBe("./out");
    expect(c.typeboxImportVariableName).toBe("Type");
    expect(c.typeboxImportDependencyName).toBe("typebox");
    expect(c.additionalProperties).toBe(false);
    expect(c.inputModel).toBe(false);
    expect(c.deriveDbStringConstraints).toBe(true);
  });

  test("coerces string booleans from the generator block", () => {
    // Prisma passes every generator option through as a string.
    setConfig({ output: "./out", inputModel: "true", additionalProperties: "false" });
    const c = getConfig();

    expect(c.inputModel).toBe(true);
    expect(c.additionalProperties).toBe(false);
  });

  test('coerces the "transformer" literal for useJsonTypes', () => {
    setConfig({ output: "./out", useJsonTypes: "transformer" });
    expect(getConfig().useJsonTypes).toBe("transformer");
  });

  test("coerces string boolean for useJsonTypes union", () => {
    setConfig({ output: "./out", useJsonTypes: "true" });
    expect(getConfig().useJsonTypes).toBe(true);
  });

  test("rejects unknown options, naming each of them", () => {
    expect(() => setConfig({ output: "./out", inputModels: "true", bogus: "x" })).toThrow(
      "Unknown prismatype options: inputModels, bogus.",
    );
  });

  test("names the replacement of options from version 1", () => {
    expect(() => setConfig({ output: "./out", ignoreIdOnInputModel: "false" })).toThrow(
      "ignoreIdOnInputModel -> inputModelOmit",
    );
  });

  test("tells how to deal with removed options", () => {
    expect(() => setConfig({ output: "./out", nullableName: "x" })).toThrow(
      "nullableName -> removed, delete this line",
    );
  });

  test("inputModelOmit defaults to every kind and rejects unknown ones", () => {
    setConfig({ output: "./out" });
    expect(getConfig().inputModelOmit).toEqual(["id", "createdAt", "updatedAt", "foreignKeys"]);

    setConfig({ output: "./out", inputModelOmit: [] });
    expect(getConfig().inputModelOmit).toEqual([]);

    const error = spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(() => setConfig({ output: "./out", inputModelOmit: ["ids"] })).toThrow();
    } finally {
      error.mockRestore();
    }
  });

  test("freezes the config singleton", () => {
    setConfig({ output: "./out" });
    expect(Object.isFrozen(getConfig())).toBe(true);
  });

  test("logs and rethrows when the input cannot be decoded", () => {
    const original = console.error;
    console.error = () => {};
    try {
      // useJsonTypes is a Boolean | "transformer" union; an arbitrary string
      // cannot be converted/decoded to it, so setConfig throws.
      expect(() => setConfig({ output: "./out", useJsonTypes: "definitely-not-valid" })).toThrow();
    } finally {
      console.error = original;
    }
  });
});
