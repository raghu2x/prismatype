import { beforeEach, describe, expect, test } from "bun:test";
import { stringifyPlain } from "../../src/generators/plain";
import { processPlainInputCreate } from "../../src/generators/plainInputCreate";
import type { ProcessedModel } from "../../src/model";
import { field, model } from "../fixtures/dmmf";
import { resetConfig } from "../helpers";

const noEnums: ProcessedModel[] = [];

describe("processPlainInputCreate", () => {
  beforeEach(() => resetConfig());

  test("returns one ProcessedModel per non-hidden model", () => {
    const models = [model("A", [field({ name: "name" })]), model("B", [field({ name: "name" })])];
    const out = processPlainInputCreate(models, noEnums);
    expect(out.map((m) => m.name)).toEqual(["A", "B"]);
    expect(out[0]?.stringRepresentation).toContain("Type.Object({");
  });

  test("is pure: a second call yields an equal, fresh array", () => {
    const models = [model("A", [field({ name: "name" })])];
    const first = processPlainInputCreate(models, noEnums);
    const second = processPlainInputCreate(models, noEnums);
    expect(second).toEqual(first);
    expect(second).not.toBe(first);
  });

  test("drops a model that stringifies to undefined (fully hidden)", () => {
    const models = [
      model("Visible", [field({ name: "name" })]),
      model("Secret", [field({ name: "name" })], {
        documentation: "@prismatype.hidden",
      } as never),
    ];
    const out = processPlainInputCreate(models, noEnums);
    expect(out.map((m) => m.name)).toEqual(["Visible"]);
  });

  test("required scalar without a default stays required (not optional)", () => {
    const m = model("User", [field({ name: "email", isRequired: true, hasDefaultValue: false })]);
    const out = processPlainInputCreate([m], noEnums)[0]?.stringRepresentation ?? "";
    expect(out).toContain("email: Type.String(");
    expect(out).not.toContain("email: Type.Optional(");
  });

  test("required scalar with a default becomes optional", () => {
    const m = model("User", [field({ name: "status", isRequired: true, hasDefaultValue: true })]);
    const out = processPlainInputCreate([m], noEnums)[0]?.stringRepresentation ?? "";
    expect(out).toContain("status: Type.Optional(");
  });

  test("optional scalar without a default becomes optional and nullable", () => {
    const m = model("User", [field({ name: "bio", isRequired: false, hasDefaultValue: false })]);
    const out = processPlainInputCreate([m], noEnums)[0]?.stringRepresentation ?? "";
    expect(out).toContain("bio: Type.Optional(__nullable__(");
  });

  test("respects the @prismatype.create.input.hide field annotation", () => {
    const m = model("User", [
      field({ name: "name" }),
      field({ name: "internal", documentation: "@prismatype.create.input.hide" }),
    ]);
    const out = processPlainInputCreate([m], noEnums)[0]?.stringRepresentation ?? "";
    expect(out).toContain("name:");
    expect(out).not.toContain("internal:");
  });

  test("omits the id field by default (inputModelOmit)", () => {
    const m = model("User", [
      field({ name: "id", type: "Int", isId: true, hasDefaultValue: true }),
      field({ name: "name" }),
    ]);
    const out = processPlainInputCreate([m], noEnums)[0]?.stringRepresentation ?? "";
    expect(out).not.toContain("id:");
    expect(out).toContain("name:");
  });

  test("keeps the id field when inputModelOmit leaves it out", () => {
    resetConfig({ inputModelOmit: ["createdAt", "updatedAt", "foreignKeys"] });
    const m = model("User", [
      field({ name: "id", type: "Int", isId: true, hasDefaultValue: true }),
      field({ name: "name" }),
    ]);
    const out = processPlainInputCreate([m], noEnums)[0]?.stringRepresentation ?? "";
    expect(out).toContain("id:");
  });

  test("lists and @updatedAt fields are optional, as in Prisma", () => {
    resetConfig({ inputModel: true, inputModelOmit: [] });
    const post = model("Post", [
      field({ name: "tags", type: "String", isList: true }),
      field({ name: "updatedAt", type: "DateTime", isUpdatedAt: true }),
    ]);
    const out = stringifyPlain(post, [], true, false);
    expect(out).toContain("tags: Type.Optional(");
    expect(out).toContain("updatedAt: Type.Optional(");
  });

  test("keeps an id without a default, which Prisma needs, but only on create", () => {
    resetConfig({ inputModel: true });
    const country = model("Country", [field({ name: "code", type: "String", isId: true })]);
    expect(stringifyPlain(country, [], true, false)).toContain("code: Type.String()");
    expect(stringifyPlain(country, [], false, true)).not.toContain("code");
  });

  describe("inputModelOmit: foreignKeys", () => {
    const post = model("Post", [
      field({ name: "authorRef", type: "Int" }),
      field({
        name: "author",
        type: "User",
        kind: "object",
        relationName: "PostToUser",
        relationFromFields: ["authorRef"],
        relationToFields: ["id"],
      }),
      field({ name: "paid", type: "Boolean" }),
      field({ name: "externalId" }),
    ]);

    test("omits the fields backing a relation, whatever their name", () => {
      const out = processPlainInputCreate([post], noEnums)[0]?.stringRepresentation ?? "";
      expect(out).not.toContain("authorRef:");
    });

    test("keeps other fields whose name happens to end in id", () => {
      const out = processPlainInputCreate([post], noEnums)[0]?.stringRepresentation ?? "";
      expect(out).toContain("paid:");
      expect(out).toContain("externalId:");
    });

    test("keeps foreign keys when not listed", () => {
      resetConfig({ inputModelOmit: [] });
      const out = processPlainInputCreate([post], noEnums)[0]?.stringRepresentation ?? "";
      expect(out).toContain("authorRef:");
    });
  });

  test("excludes additionalFieldsPlain (input models are not the plain model)", () => {
    resetConfig({ additionalFieldsPlain: ["extra: Type.String()"] });
    const m = model("User", [field({ name: "name" })]);
    const out = processPlainInputCreate([m], noEnums)[0]?.stringRepresentation ?? "";
    expect(out).not.toContain("extra:");
  });
});
