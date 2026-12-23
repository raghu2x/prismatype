import { describe, expect, test } from "bun:test";
import { deriveNativeMaxLength } from "../../src/generators/nativeType";
import { field } from "../fixtures/dmmf";

describe("deriveNativeMaxLength", () => {
  test("derives maxLength from @db.VarChar(n)", () => {
    const f = field({ nativeType: ["VarChar", ["255"]] });
    expect(deriveNativeMaxLength(f)).toBe(255);
  });

  test("derives maxLength from @db.Char(n) (as maxLength only, no minLength)", () => {
    const f = field({ nativeType: ["Char", ["10"]] });
    expect(deriveNativeMaxLength(f)).toBe(10);
  });

  test("matches provider variants case-insensitively", () => {
    expect(deriveNativeMaxLength(field({ nativeType: ["NVarChar", ["40"]] }))).toBe(40);
    expect(deriveNativeMaxLength(field({ nativeType: ["nchar", ["8"]] }))).toBe(8);
    expect(deriveNativeMaxLength(field({ nativeType: ["VarChar2", ["12"]] }))).toBe(12);
  });

  test("returns undefined when there is no native type", () => {
    expect(deriveNativeMaxLength(field())).toBeUndefined();
    expect(deriveNativeMaxLength(field({ nativeType: null }))).toBeUndefined();
  });

  test("returns undefined for length-less native types", () => {
    expect(deriveNativeMaxLength(field({ nativeType: ["Text", []] }))).toBeUndefined();
    expect(deriveNativeMaxLength(field({ nativeType: ["Uuid", []] }))).toBeUndefined();
  });

  test("returns undefined for a non-string native type", () => {
    // e.g. @db.Decimal(10, 2) is not a length-bearing string type
    expect(deriveNativeMaxLength(field({ nativeType: ["Decimal", ["10", "2"]] }))).toBeUndefined();
  });

  test("returns undefined when the length argument is missing or non-numeric", () => {
    expect(deriveNativeMaxLength(field({ nativeType: ["VarChar", []] }))).toBeUndefined();
    expect(deriveNativeMaxLength(field({ nativeType: ["VarChar", ["abc"]] }))).toBeUndefined();
    expect(deriveNativeMaxLength(field({ nativeType: ["VarChar", ["0"]] }))).toBeUndefined();
  });
});
