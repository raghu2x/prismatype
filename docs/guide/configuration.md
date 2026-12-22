# Configuration

All options are set inside the `generator prismatype { ... }` block in your
`schema.prisma`. Values are strings, booleans, or arrays as noted below; Prisma passes
them to PrismaType, which coerces them to their declared types. An option that isn't listed
here stops `prisma generate` with an error, so typos don't go unnoticed.

```prisma
generator prismatype {
  provider = "prismatype"
  output   = "./prismatype"
  inputModel = true
}
```

## Common options

### `output`

- **Type:** `string`
- **Default:** `./prismatype`

Directory the generated files are written to.

::: danger
This directory is **wiped and recreated on every generate**. Point it at a folder that
PrismaType fully owns. If it contains anything PrismaType did not generate, `prisma generate`
stops with an error and leaves the folder untouched.
:::

### `typeboxImportVariableName`

- **Type:** `string`
- **Default:** `"Type"`

The variable name used to reference TypeBox in the generated schemas (the standard
`typebox` package exports `Type`). Set to something else, e.g. `"t"`, if your import uses a
different name.

### `typeboxImportDependencyName`

- **Type:** `string`
- **Default:** `"typebox"`

The package the TypeBox import comes from. Defaults to the unscoped `typebox` package
(TypeBox >= 1.0). Point this at a package that re-exports the TypeBox 1.x API (e.g.
`"elysia"`) if you don't want to import from `typebox` directly. See
[Using the Schemas](/guide/usage#use-with-frameworks).

### `additionalProperties`

- **Type:** `boolean`
- **Default:** `false`

Whether the generated object schemas allow properties beyond those declared. When `false`,
schemas set `additionalProperties: false`.

### `inputModel`

- **Type:** `boolean`
- **Default:** `false`

Enables generation of create/update input models. See
[Input models](/guide/generated-schemas#input-models) for the conventions these rely on.

## Input model options

### `inputModelOmit` <Badge type="tip" text="+v2.0.0" />

- **Type:** `("id" | "createdAt" | "updatedAt" | "foreignKeys")[]`
- **Default:** `["id", "createdAt", "updatedAt", "foreignKeys"]`

Which kinds of fields to leave out of the input models. Only takes effect when
[`inputModel`](#inputmodel) is enabled.

- `"id"`: the `@id` field.
- `"createdAt"`: a `createdAt DateTime @default(now())` field.
- `"updatedAt"`: an `updatedAt DateTime @updatedAt` field.
- `"foreignKeys"`: the fields listed in a relation's `@relation(fields: [...])`, since
  relations are handled through connect/disconnect instead.

Listing your own values replaces the default. For example, to accept an `id` on create but
keep omitting the rest:

```prisma
generator prismatype {
  provider       = "prismatype"
  inputModel     = true
  inputModelOmit = ["createdAt", "updatedAt", "foreignKeys"]
}
```

## Advanced options

### `useJsonTypes`

- **Type:** `false | true | "transformer"`
- **Default:** `false`

Controls how non-JSON-native types (like `DateTime`) are emitted so output is compatible
with tooling that only supports JSON primitives:

- `false`: off; native types are used. `BigInt` accepts a `bigint` or an integer, and
  `Decimal` accepts a Prisma `Decimal` or a number.
- `true`: such types are emitted as a formatted `string` (e.g. `Date` becomes a
  `string`).
- `"transformer"`: uses TypeBox codecs (`__transformDate__`) to accept native JS `Date`
  values but transform them to strings on processing.

`Bytes` follows the same option: a `Uint8Array` by default, a base64 `string` with `true`,
and a codec between the two with `"transformer"`.

With `true` or `"transformer"`, `BigInt` and `Decimal` are emitted as a plain integer and
number.

### `logicalOperators` <Badge type="tip" text="+v2.0.0" />

- **Type:** `boolean`
- **Default:** `true`

Whether the `Where` and `WhereUnique` schemas accept nested `AND`, `OR` and `NOT` conditions.
Disabling it reduces generated code size.

### `additionalFieldsPlain`

- **Type:** `string[]`
- **Default:** _none_

Extra fields to inject into the plain generated schemas. Each entry must be a valid field
string in the context where it is used.

```prisma
generator prismatype {
  provider   = "prismatype"
  inputModel = true
  output     = "./generated/schema"
  additionalFieldsPlain = ["additional: Type.Optional(Type.String())"]
}
```

### `nullableName`

- **Type:** `string`
- **Default:** `"__nullable__"`

Name of the generated helper used to wrap nullable fields. See
[TypeBox & Nullability](/guide/typebox).

### `transformDateName`

- **Type:** `string`
- **Default:** `"__transformDate__"`

Name of the generated date-transform codec used when
[`useJsonTypes`](#usejsontypes) is `"transformer"`.

### `importFileExtension`

- **Type:** `string`
- **Default:** `""`

File extension added to imports between generated files. Set to `".js"` to support
`nodenext` module resolution.

### `exportedTypePrefix`

- **Type:** `string`
- **Default:** `""`

Prefix added to every exported schema name.

### `deriveDbStringConstraints` <Badge type="tip" text="+v1.2.0" />

- **Type:** `boolean`
- **Default:** `false`

When enabled, length-bearing native column types contribute a `maxLength`
constraint to the generated string schema. `@db.VarChar(n)` and `@db.Char(n)`
(and their provider variants, e.g. `NVarChar`, `NChar`) both derive
`maxLength: n`; length-less types like `@db.Text` derive nothing.

The constraint is applied to the **input models only**, `InputCreate` and
`InputUpdate`, where user-supplied data is validated. The plain output model and
the `Where` schemas are left unconstrained.

An explicit [`@prismatype.options{maxLength: ...}`](/guide/annotations) on a
field always overrides the derived value, and fields with a
[`@prismatype.typeOverwrite`](/guide/annotations) are skipped entirely.

```prisma
model Item {
  id   Int    @id @default(autoincrement())
  name String @db.VarChar(120)
}
```

```ts
// InputCreate
name: Type.String({ maxLength: 120 });
// InputUpdate
name: Type.Optional(Type.String({ maxLength: 120 }));
// Plain (unconstrained)
name: Type.String();
```

::: warning
Off by default so regenerating never tightens validation unexpectedly. Enabling
it can make previously accepted over-length input fail `Value.Check` on the
input models.
:::
