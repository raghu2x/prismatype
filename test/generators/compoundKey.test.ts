import { describe, expect, test } from "bun:test";
import { getCompoundKeys } from "../../src/generators/compoundKey";
import { model } from "../fixtures/dmmf";

describe("getCompoundKeys", () => {
  test("names keys after their fields by default and ignores single-field keys", () => {
    const m = model("Seat", [], {
      primaryKey: { name: null, fields: ["a", "b"] },
      uniqueFields: [["b", "c"], ["d"]],
      uniqueIndexes: [{ name: null as never, fields: ["b", "c"] }],
    });
    expect(getCompoundKeys(m).map((k) => k.name)).toEqual(["a_b", "b_c"]);
  });

  test("uses the custom names of @@id and @@unique", () => {
    const m = model("Seat", [], {
      primaryKey: { name: "pk", fields: ["a", "b"] },
      uniqueFields: [
        ["b", "c"],
        ["c", "d"],
      ],
      uniqueIndexes: [{ name: "position", fields: ["c", "d"] }],
    });
    expect(getCompoundKeys(m)).toEqual([
      { name: "pk", fields: ["a", "b"] },
      { name: "b_c", fields: ["b", "c"] },
      { name: "position", fields: ["c", "d"] },
    ]);
  });
});
