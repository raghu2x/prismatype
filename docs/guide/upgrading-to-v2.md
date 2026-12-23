# Upgrading to v2

Version 2 fixes schemas that rejected valid data or let mistakes through, and tidies up the
configuration. Most projects only need the first three steps. For the complete list of
changes, see the
[changelog](https://github.com/raghu2x/prismatype/blob/main/CHANGELOG.md).

## 1. Check the requirements

- **Node.js** 22.12 or newer
- **TypeBox** 1.1 or newer, installed in your own project. It is now a peer dependency, so the
  generator and your app share one copy.

::: code-group

```bash [npm]
npm i -D prismatype@2
npm i typebox
```

```bash [pnpm]
pnpm i -D prismatype@2
pnpm i typebox
```

```bash [bun]
bun add -D prismatype@2
bun add typebox
```

:::

## 2. Update the changed options

| v1                                                                                                                | v2                                                          |
| ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `nullableName`, `transformDateName`                                                                               | Removed; delete the line                                    |
| `allowRecursion`                                                                                                  | [`logicalOperators`](/guide/configuration#logicaloperators) |
| `ignoreIdOnInputModel`, `ignoreCreatedAtOnInputModel`, `ignoreUpdatedAtOnInputModel`, `ignoreForeignOnInputModel` | [`inputModelOmit`](/guide/configuration#inputmodelomit)     |

`inputModelOmit` lists what to leave out, and omits all four kinds by default. If you had set
one of the old options to `false`, leave its value out of the list:

```prisma
// Before
generator prismatype {
  provider             = "prismatype"
  inputModel           = true
  ignoreIdOnInputModel = false
}

// After
generator prismatype {
  provider       = "prismatype"
  inputModel     = true
  inputModelOmit = ["createdAt", "updatedAt", "foreignKeys"]
}
```

Any option PrismaType doesn't know now stops `prisma generate` with an error, so a misspelled
option that was ignored before may show up here. The same goes for misspelled
[annotations](/guide/annotations), and for ones that share a line with other text.

## 3. Regenerate

Run `npx prisma generate`, then typecheck your project.

Generating stops if the [`output`](/guide/configuration#output) folder contains files
PrismaType did not create. Output from v1 is recognised and replaced; move anything else out of
the folder.

## 4. Review what your schemas accept

### Stricter than before

- **Unknown keys are rejected** in `Where`, `Select`, `Include`, `OrderBy` and relation
  updates. A typo such as `{ emial: "..." }` used to pass. Set
  [`additionalProperties`](/guide/configuration#additionalproperties) to `true` to allow them.
- **More fields in input models.** Foreign keys are now detected from
  `@relation(fields: [...])`. Fields that only looked like one, such as `paid` or
  `externalId`, are no longer dropped, and `InputCreate` requires them if Prisma does. Put
  `/// @prismatype.input.hide` on a field to keep it out.
- **Input models check string lengths.** A `@db.VarChar(120)` column now adds `maxLength: 120`.
  Set [`deriveDbStringConstraints`](/guide/configuration#derivedbstringconstraints) to `false`
  to turn this off.
- **`InputCreate` requires an `@id` without a default.** Prisma needs it to create the record.
  Put `/// @prismatype.input.hide` on the field if your server sets it.
- **`Include` has no enum fields**, as in Prisma.

### Different types

- **`BigInt` and `Decimal`** accept Prisma's `bigint` and `Decimal` as well as numbers, so
  their static types are now unions. With
  [`useJsonTypes`](/guide/configuration#usejsontypes) they stay plain numbers.
- **`Bytes` with `useJsonTypes`** is a base64 string (`true`) or a codec (`"transformer"`)
  instead of a `Uint8Array`.

### Hidden enums

`@prismatype.hide` no longer has any effect on an enum, and `prisma generate` prints a warning
if you use it on one. The enum and the fields using it are now part of the output.

::: warning
If you hid an enum to keep a field private, put `/// @prismatype.hide` on the field itself.
:::
