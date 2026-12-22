import { beforeEach, describe, expect, test } from "bun:test";
import { Decimal } from "@prisma/client/runtime/client";
import { Type } from "typebox";
import { Value } from "typebox/value";
import { buildCompositeSchemas } from "../src/generators/compositeField";
import { stringifyInclude } from "../src/generators/include";
import { stringifyOrderBy } from "../src/generators/orderBy";
import { stringifyPlain } from "../src/generators/plain";
import { stringifyRelationsInputUpdate } from "../src/generators/relations";
import { stringifySelect } from "../src/generators/select";
import { stringifyWhere, stringifyWhereUnique } from "../src/generators/where";
import type { ProcessedModel } from "../src/model";
import { field, model } from "./fixtures/dmmf";
import { resetConfig } from "./helpers";

const noEnums: ProcessedModel[] = [];

/**
 * Evaluates a generated TypeBox source string against the real typebox
 * library, so we assert not just the string shape but that the emitted code
 * actually builds a working schema. `__nullable__` is provided since the
 * generators reference it as a helper.
 */
function evalSchema(src: string | undefined) {
  if (src === undefined) throw new Error("expected a generated schema string, got undefined");
  const nullable = <T>(schema: T) => Type.Union([Type.Null(), schema as never]);
  // The output is TypeScript (e.g. `Type.Unsafe<Date>`), so strip the types first.
  const js = new Bun.Transpiler({ loader: "ts" }).transformSync(`globalThis.schema = ${src}`);
  // oxlint-disable-next-line no-new-func -- deliberately evaluating generated output
  return new Function("Type", "__nullable__", "globalThis", `${js}; return globalThis.schema`)(
    Type,
    nullable,
    {},
  );
}

describe("e2e: generated output validates against real typebox", () => {
  beforeEach(() => resetConfig());

  test("a plain model accepts valid data and rejects invalid data", () => {
    const m = model("User", [
      field({ name: "id", type: "Int" }),
      field({ name: "name", type: "String" }),
      field({ name: "active", type: "Boolean" }),
    ]);

    const schema = evalSchema(stringifyPlain(m, noEnums));

    expect(Value.Check(schema, { id: 1, name: "Ada", active: true })).toBe(true);
    expect(Value.Check(schema, { id: "not-a-number", name: "Ada", active: true })).toBe(false);
  });

  test("additionalProperties: false is enforced in the emitted schema", () => {
    const m = model("User", [field({ name: "id", type: "Int" })]);
    const schema = evalSchema(stringifyPlain(m, noEnums));

    expect(Value.Check(schema, { id: 1 })).toBe(true);
    expect(Value.Check(schema, { id: 1, extra: "nope" })).toBe(false);
  });

  test("a description is emitted verbatim, never evaluated", () => {
    const documentation = "Shown as ${name}, `code`, C:\\new and $5";
    const m = model("User", [field({ name: "name", documentation })]);
    const schema = evalSchema(stringifyPlain(m, noEnums));

    expect(schema.properties.name.description).toBe(documentation);
  });

  test("BigInt accepts a bigint or an integer", () => {
    const m = model("Account", [
      field({ name: "views", type: "BigInt", documentation: "@prismatype.options{minimum: 5}" }),
    ]);
    const schema = evalSchema(stringifyPlain(m, noEnums));

    expect(Value.Check(schema, { views: 10n })).toBe(true);
    expect(Value.Check(schema, { views: 10 })).toBe(true);
    expect(Value.Check(schema, { views: 1n })).toBe(false);
    expect(Value.Check(schema, { views: 10.5 })).toBe(false);
    expect(Value.Check(schema, { views: "10" })).toBe(false);
  });

  test("Decimal accepts a Prisma Decimal or a number", () => {
    const m = model("Account", [field({ name: "balance", type: "Decimal" })]);
    const schema = evalSchema(stringifyPlain(m, noEnums));

    expect(Value.Check(schema, { balance: new Decimal("1.5") })).toBe(true);
    expect(Value.Check(schema, { balance: 1.5 })).toBe(true);
    for (const balance of [null, "1.5", {}, new Date()]) {
      expect(Value.Check(schema, { balance })).toBe(false);
    }
  });

  test("Bytes is a base64 string with useJsonTypes", () => {
    const m = model("File", [
      field({ name: "data", type: "Bytes", documentation: "The ${raw} content" }),
    ]);
    resetConfig({ useJsonTypes: "true" });
    const schema = evalSchema(stringifyPlain(m, noEnums));

    expect(schema.properties.data.description).toBe("The ${raw} content");
    expect(Value.Check(schema, { data: "AAH/" })).toBe(true);
    expect(Value.Check(schema, { data: "not base64!" })).toBe(false);
    expect(Value.Check(schema, { data: new Uint8Array([1]) })).toBe(false);
  });

  test('Bytes is converted to and from base64 with useJsonTypes="transformer"', () => {
    const m = model("File", [field({ name: "data", type: "Bytes" })]);
    resetConfig({ useJsonTypes: "transformer" });
    const schema = evalSchema(stringifyPlain(m, noEnums));
    const data = new Uint8Array([0, 1, 255]);

    expect(Value.Encode(schema, { data })).toEqual({ data: "AAH/" });
    expect(Value.Decode(schema, { data: "AAH/" })).toEqual({ data });
  });

  test("an optional field accepts null via the nullable helper", () => {
    const m = model("User", [
      field({ name: "id", type: "Int" }),
      field({ name: "bio", type: "String", isRequired: false }),
    ]);
    const schema = evalSchema(stringifyPlain(m, noEnums));

    expect(Value.Check(schema, { id: 1, bio: null })).toBe(true);
    expect(Value.Check(schema, { id: 1, bio: "hi" })).toBe(true);
  });

  test("an inlined MongoDB composite-type field validates nested objects", () => {
    const address = model("Address", [
      field({ name: "street", type: "String" }),
      field({ name: "city", type: "String" }),
    ]);
    const user = model("User", [
      field({ name: "id", type: "Int" }),
      field({ name: "address", type: "Address", kind: "object" }),
      field({ name: "photos", type: "Photo", kind: "object", isList: true }),
    ]);
    const photo = model("Photo", [
      field({ name: "url", type: "String" }),
      field({ name: "width", type: "Int" }),
    ]);

    const compositeSchemas = buildCompositeSchemas([address, photo], noEnums);
    const schema = evalSchema(stringifyPlain(user, noEnums, false, false, compositeSchemas));

    expect(
      Value.Check(schema, {
        id: 1,
        address: { street: "Main", city: "Metropolis" },
        photos: [{ url: "http://x", width: 100 }],
      }),
    ).toBe(true);
    // A composite field with a missing required sub-field is rejected.
    expect(
      Value.Check(schema, {
        id: 1,
        address: { street: "Main" },
        photos: [],
      }),
    ).toBe(false);
    // A non-array for a list composite field is rejected.
    expect(
      Value.Check(schema, {
        id: 1,
        address: { street: "Main", city: "Metropolis" },
        photos: { url: "http://x", width: 100 },
      }),
    ).toBe(false);
  });
});

describe("e2e: Where", () => {
  const user = model("User", [
    field({ name: "id", type: "Int", isId: true }),
    field({ name: "email" }),
  ]);

  for (const logicalOperators of [true, false]) {
    test(`rejects unknown keys (logicalOperators: ${logicalOperators})`, () => {
      resetConfig({ logicalOperators });
      const schema = evalSchema(stringifyWhere(user, noEnums));
      expect(Value.Check(schema, {})).toBe(true);
      expect(Value.Check(schema, { email: "a@b.c" })).toBe(true);
      expect(Value.Check(schema, { emial: "a@b.c" })).toBe(false);
    });

    test(`allows unknown keys with additionalProperties (logicalOperators: ${logicalOperators})`, () => {
      resetConfig({ logicalOperators, additionalProperties: true });
      const schema = evalSchema(stringifyWhere(user, noEnums));
      expect(Value.Check(schema, { emial: "a@b.c" })).toBe(true);
    });
  }

  test("rejects unknown keys nested in AND / OR / NOT", () => {
    resetConfig();
    const schema = evalSchema(stringifyWhere(user, noEnums));
    expect(Value.Check(schema, { AND: [{ id: 1 }], OR: [{ email: "x" }], NOT: { id: 2 } })).toBe(
      true,
    );
    expect(Value.Check(schema, { OR: [{ emial: "x" }] })).toBe(false);
    expect(Value.Check(schema, { NOT: { emial: "x" } })).toBe(false);
  });
});

describe("e2e: null in where schemas", () => {
  const user = model("User", [
    field({ name: "id", type: "Int", isId: true }),
    field({ name: "name" }),
    field({ name: "bio", isRequired: false }),
    field({ name: "email", isRequired: false, isUnique: true }),
  ]);

  beforeEach(() => resetConfig());

  test("Where accepts null for optional fields only", () => {
    const schema = evalSchema(stringifyWhere(user, noEnums));
    expect(Value.Check(schema, { bio: null })).toBe(true);
    expect(Value.Check(schema, { email: null })).toBe(true);
    expect(Value.Check(schema, { name: null })).toBe(false);
  });

  test("WhereUnique does not accept null for a unique field", () => {
    const schema = evalSchema(stringifyWhereUnique(user, noEnums));
    expect(Value.Check(schema, { id: 1, bio: null })).toBe(true);
    expect(Value.Check(schema, { id: 1, email: null })).toBe(false);
    expect(Value.Check(schema, { email: null })).toBe(false);
  });
});

describe("e2e: WhereUnique", () => {
  const membership = model(
    "Membership",
    [
      field({ name: "id", type: "Int", isId: true }),
      field({ name: "userId", type: "Int" }),
      field({ name: "teamId", type: "Int" }),
      field({ name: "role" }),
    ],
    { uniqueFields: [["userId", "teamId"]] },
  );

  for (const logicalOperators of [true, false]) {
    describe(`logicalOperators: ${logicalOperators}`, () => {
      beforeEach(() => resetConfig({ logicalOperators }));

      test("accepts any unique key, optionally narrowed by other fields", () => {
        const schema = evalSchema(stringifyWhereUnique(membership, noEnums));
        expect(Value.Check(schema, { id: 1 })).toBe(true);
        expect(Value.Check(schema, { userId_teamId: { userId: 1, teamId: 2 } })).toBe(true);
        expect(Value.Check(schema, { id: 1, role: "admin" })).toBe(true);
      });

      test("rejects missing unique keys, wrong types and unknown keys", () => {
        const schema = evalSchema(stringifyWhereUnique(membership, noEnums));
        expect(Value.Check(schema, {})).toBe(false);
        expect(Value.Check(schema, { role: "admin" })).toBe(false);
        expect(Value.Check(schema, { id: "1" })).toBe(false);
        expect(Value.Check(schema, { userId_teamId: { userId: 1 } })).toBe(false);
        expect(Value.Check(schema, { id: 1, unknown: true })).toBe(false);
      });
    });
  }

  test("accepts AND / OR / NOT when recursion is enabled", () => {
    resetConfig();
    const schema = evalSchema(stringifyWhereUnique(membership, noEnums));
    expect(Value.Check(schema, { id: 1, AND: [{ id: 1 }], NOT: { id: 2 } })).toBe(true);
    expect(Value.Check(schema, { id: 1, OR: [{ id: "x" }] })).toBe(false);
  });

  test("requires a unique key at the top level only", () => {
    resetConfig();
    const schema = evalSchema(stringifyWhereUnique(membership, noEnums));
    expect(Value.Check(schema, { id: 1, AND: [{ role: "admin" }] })).toBe(true);
    expect(Value.Check(schema, { id: 1, NOT: { OR: [{ role: "admin" }] } })).toBe(true);
    expect(Value.Check(schema, { AND: [{ id: 1 }] })).toBe(false);
    expect(Value.Check(schema, { id: 1, AND: [{ rol: "admin" }] })).toBe(false);
  });
});

describe("e2e: unknown keys", () => {
  beforeEach(() => resetConfig());

  const post = model("Post", [field({ name: "id", type: "Int", isId: true })]);
  const user = model("User", [
    field({ name: "id", type: "Int", isId: true }),
    field({ name: "posts", type: "Post", kind: "object", isList: true }),
    field({ name: "pinned", type: "Post", kind: "object", isRequired: false }),
  ]);

  test("Select, Include and OrderBy reject them", () => {
    const cases = [
      [stringifySelect(user), { id: true }],
      [stringifyInclude(user), { posts: true }],
      [stringifyOrderBy(user), { id: "asc" }],
    ] as const;
    for (const [src, valid] of cases) {
      const schema = evalSchema(src);
      expect(Value.Check(schema, {})).toBe(true);
      expect(Value.Check(schema, valid)).toBe(true);
      expect(Value.Check(schema, { ...valid, typo: true })).toBe(false);
    }
  });

  test("relation updates reject them at every level", () => {
    const schema = evalSchema(stringifyRelationsInputUpdate(user, [user, post]));
    expect(Value.Check(schema, { posts: { connect: [{ id: 1 }] } })).toBe(true);
    expect(Value.Check(schema, { pinned: { disconnect: true } })).toBe(true);
    expect(Value.Check(schema, { typo: {} })).toBe(false);
    expect(Value.Check(schema, { posts: { conect: [{ id: 1 }] } })).toBe(false);
    expect(Value.Check(schema, { pinned: { disconect: true } })).toBe(false);
  });

  test("are accepted when additionalProperties is enabled", () => {
    resetConfig({ additionalProperties: true });
    expect(Value.Check(evalSchema(stringifySelect(user)), { typo: true })).toBe(true);
  });
});
