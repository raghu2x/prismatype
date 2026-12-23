# Changelog

All notable changes to PrismaType are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-23

See [Upgrading to v2](docs/guide/upgrading-to-v2.md) for how to update an existing project.

### Changed

- **Breaking:** `@prismatype.hide` no longer has any effect on enums, and `prisma generate`
  prints a warning when it is used on one. Hiding an enum also removed every field that used
  it, so the schemas rejected records returned by Prisma, and generation failed when
  `inputModel` was enabled. Those enums and fields now appear in the output; to keep a field
  out, put `/// @prismatype.hide` on the field itself.
- **Breaking:** an unknown option in the generator block now stops `prisma generate` with an
  error naming it. Misspelled options used to be ignored silently.
- **Breaking:** `prisma generate` refuses to run when the `output` folder contains files it
  did not generate, and leaves the folder untouched. It used to delete the whole folder, so a
  mistyped `output` could remove your own code.
- **Breaking:** `typebox` (1.1 or newer) is now a peer dependency, so the generator and your
  app share one copy. Add it to your own dependencies if it isn't there yet.
- **Breaking:** the supported Node.js version is now declared in `package.json` as 22.12 or
  newer.
- **Breaking:** `inputModelOmit` replaces `ignoreIdOnInputModel`, `ignoreCreatedAtOnInputModel`,
  `ignoreUpdatedAtOnInputModel` and `ignoreForeignOnInputModel`. It lists what to omit, by
  default `["id", "createdAt", "updatedAt", "foreignKeys"]`. The old names stop
  `prisma generate` with a message naming the replacement, and `prismatype migrate` converts
  them when coming from prismabox.
- **Breaking:** `allowRecursion` is now called `logicalOperators`, because it controls whether
  where schemas accept `AND`, `OR` and `NOT`. The old name stops `prisma generate` with a
  message naming the new one, and `prismatype migrate` converts it.
- **Breaking:** input models omit the actual foreign keys, as declared by
  `@relation(fields: [...])`, instead of every field whose name ends in `id`, `foreign` or
  `foreignKey`. Fields such as `paid`, `valid` and `externalId` are no longer dropped, so
  required ones become required in `InputCreate`.
- **Breaking:** `Where`, `Select`, `Include`, `OrderBy` and the relation update inputs reject
  unknown keys, including inside `AND` / `OR` / `NOT`, unless `additionalProperties` is
  enabled. Typos such as `{ emial: "..." }` used to pass validation.
- **Breaking:** `Include` no longer lists enum fields; Prisma only allows relations there.
- **Breaking:** `BigInt` and `Decimal` fields accept the values Prisma Client returns (`bigint`
  and `Decimal`) in addition to numbers, which widens their static types. With `useJsonTypes`
  set, they are still emitted as a plain integer and number.
- **Breaking:** `useJsonTypes` now applies to `Bytes`: `true` emits a base64 string and
  `"transformer"` a codec between base64 and `Uint8Array`. Previously `Bytes` always required a
  `Uint8Array`, which JSON data cannot contain.
- The package is now marked as an ES module (`"type": "module"`). The CLI already was one; this
  no longer relies on Node.js detecting it.
- **Breaking:** the `nullableName` and `transformDateName` options are gone. They only renamed
  internal helpers that `model.ts` does not export.
- **Breaking:** `deriveDbStringConstraints` is now on by default, so input models reject strings
  longer than their `@db.VarChar(n)` or `@db.Char(n)` column. Set it to `false` for the old
  behaviour.
- **Breaking:** a misspelled `@prismatype.` annotation, or one that is not at the start of its
  own `///` line, now stops `prisma generate` with an error. It used to become part of the
  description, so a field meant to be hidden stayed visible.
- **Breaking:** `InputCreate` includes the `@id` field when it has no default, such as
  `code String @id`. Prisma requires it, but the schema used to reject it.

### Fixed

- `WhereUnique` schemas no longer reject every input. The unique keys, remaining fields
  and logical operators were spread over intersected objects that each disallowed the
  others' properties; they now share one object.
- `prisma generate` no longer fails for a relation to a model that has a `@unique` field but
  no `@id`; such records are connected by the unique field.
- Hiding a field that is part of a compound `@@unique` no longer generates invalid
  TypeScript; the compound key is left out of `WhereUnique`.
- Doc comments containing `${...}` or backslashes are now emitted literally as the
  `description` instead of being evaluated when the generated file is imported.
- `WhereUnique` now includes the key of a compound `@@id([...])`.
- Custom names of compound keys (`@@unique([...], name: "...")` and `@@id([...], name: "...")`)
  are now used in `WhereUnique` and `connect` / `disconnect`.
- `prisma generate` no longer fails for a relation to a model identified by an enum,
  `DateTime`, `Decimal`, `Float`, `Boolean` or `Bytes` field.
- `@prismatype.typeOverwrite`, `@prismatype.options` and descriptions now work on enum
  fields, where they were silently ignored.
- `Where` and `WhereUnique` accept `null` for optional fields, to find records without a
  value. Unique fields in `WhereUnique` still reject it, as in Prisma.
- Conditions nested in `AND` / `OR` / `NOT` of a `WhereUnique` schema no longer need a
  unique key of their own.
- `OrderBy` now includes enum fields.
- A failed `prisma generate` no longer deletes the existing output; the folder is only emptied
  once everything has been generated.
- `prisma generate` works again after a run was interrupted. Generated files now start with a
  `// Generated by prismatype` comment, so leftovers are recognised.
- `InputCreate` no longer requires list fields, nor `@updatedAt` fields when they are included;
  Prisma fills them in.
- `prismatype migrate` adds the version of PrismaType that runs it to `package.json`, instead of
  always 1.2.1, which does not know the options it writes.
- `@prismatype.options` can now set keys PrismaType sets itself, such as `additionalProperties`
  on a model, or `format` on a `DateTime` with `useJsonTypes`. This generated code that does not
  compile.
- Enums are imported again when `exportedTypePrefix` contains a `$`.
- An enum or model named `Type` now stops `prisma generate` with an error that explains the fix,
  instead of generating code that does not compile.
- `prismatype migrate` finds path aliases again when the tsconfig contains globs such as
  `src/**/*.ts`.
- `prismatype migrate` no longer breaks a generator block that has a `}` inside an option value.
- `prismatype migrate` leaves imports alone that only share the name of the output folder, such as
  `@/lib/schema/user` with `output = "./generated/schema"`.
- An invalid option value, such as `additionalProperties = "yes"`, is reported with the name of
  the option and the values it accepts, instead of `Error: Decode`.
- MongoDB composite types follow annotations everywhere: `@prismatype.typeOverwrite` works on
  fields that use one, and input models honour `input.hide` on their fields and no longer require
  fields that have a default.
- `prisma generate` no longer crashes when a compound `@@unique` contains an `Unsupported(...)` field
  or a field of a MongoDB composite type; the key is left out of `WhereUnique`.
- `prismatype migrate` keeps the output where prismabox wrote it when the generator block has no
  `output`. It pinned `./prisma/prismabox`, which Prisma resolves from the schema's folder, so the
  files moved to `prisma/prisma/prismabox` and imports of the old folder were not updated.

## [1.2.2] - 2026-08-28

### Changed

- Updated dependencies. The generated schemas and the options are the same as in 1.2.1.

## [1.2.1] - 2026-08-12

### Fixed

- **`prismatype migrate`** now rewrites imports written through a tsconfig path
  alias that resolves to the generated output directory. Previously an alias
  pointing straight at the output root (e.g. `"@prismabox/*": ["./generated/prismabox/*"]`)
  was skipped entirely, because matching anchored on the output directory's name
  and such an alias replaces that name rather than prefixing it. Aliases are now
  read from `tsconfig.json` and used as additional anchors, so
  `@prismabox/Section` becomes `@prismabox/models/Section`. Where several anchors
  match, the longest wins, keeping the full alias prefix intact.

### Changed

- **`prismatype migrate`** no longer touches TypeBox. It previously removed
  `@sinclair/typebox` from `package.json`, added `typebox`, and rewrote
  `@sinclair/typebox` imports in source. Which TypeBox package a project depends
  on (and at which version) is the user's decision, so the codemod now confines
  itself to prismabox and prismatype; the `package.json` step only removes
  `prismabox` and adds `prismatype`. The TypeBox swap is documented as a manual
  step in [Migrating from prismabox](/guide/migrating-from-prismabox).

### Added

- **`prismatype migrate`** merges duplicate imports left behind by the migration.
  Collapsing the per-enum files into one shared `enums` module turns several enum
  imports into several imports of the same module; these are now combined into a
  single statement. Merging is limited to single-line named imports, with
  type-only imports merged separately from value imports so bindings never cross
  between them; default, namespace, and multi-line imports are left untouched.

## [1.2.0] - 2026-08-12

### Added

- **`prismatype migrate`** codemod that automates the mechanical parts of migrating
  from prismabox. It renames the generator block and its `provider`, rewrites
  `@prismabox.*` annotations to `@prismatype.*`, updates imports of the generated
  output (per-enum imports collapse to the shared `enums` file, model imports move
  under `models/`, `barrel` becomes `model`, and `@sinclair/typebox` is repointed at
  `typebox`), and swaps the `package.json` dependencies. When a generator block never
  set `output`, the old prismabox default (`./prisma/prismabox`) is pinned explicitly
  so existing import paths keep working rather than silently relocating. Writing
  requires a clean git working tree (`--force` overrides, `--dry-run` previews);
  installing dependencies and regenerating are left to you. See
  [Migrating from prismabox](/guide/migrating-from-prismabox#automated-migration-codemod).
- **`deriveDbStringConstraints`** generator option (default `false`). When enabled,
  length-bearing native column types (`@db.VarChar(n)`, `@db.Char(n)` and their
  provider variants) contribute a `maxLength: n` constraint to the generated string
  schema. The constraint is applied to the input models only (`InputCreate` and
  `InputUpdate`); the plain output model and `Where` schemas are left unconstrained.
  An explicit `@prismatype.options{maxLength}` overrides the derived value, and fields
  with a `@prismatype.typeOverwrite` are skipped. This is the first use of the DMMF's
  `field.nativeType`. See [Configuration](/guide/configuration#derivedbstringconstraints).

## [1.1.0] - 2026-08-05

### Changed

- Per-model files are now emitted into a `models/` subdirectory of the `output`
  directory, and the re-export barrel is a root-level `model.ts` (replacing the
  previous `barrel.ts`) that re-exports every model file. Because model files sit
  one directory deeper, their imports of the shared `enums.ts` and helper files use
  `../`.
- The bundled CLI (`dist/cli.js`) is now built as ESM instead of CJS.

## [1.0.1] - 2026-07-29

### Recursion

- Migrated recursive `Where` and `WhereUnique` schemas from `Type.Recursive` (with a
  self-referencing callback) to `Type.Cyclic` with `Type.Ref`. Each cyclic schema is
  now keyed by its model name, and the generated `AND` / `OR` / `NOT` clauses
  reference that model via `Type.Ref` rather than an inline `Self` binding.
- This brings the emitted recursive schemas in line with the TypeBox 1.x reference
  model.

## [1.0.0] - 2026-07-29

PrismaType is a Prisma generator that emits
[TypeBox](https://github.com/sinclairzx81/typebox) schemas from your Prisma schema
as part of `prisma generate`, giving you a single source of truth for runtime
validation (`Value.Check`) and compile-time types (`Static`).

### Generator

- Runs as a `prisma generate` plugin: PrismaType consumes the DMMF and writes one
  `.ts` file per model into a `models/` subdirectory of the configured `output`
  directory.
- Each generate run also emits, at the output root, a shared `enums.ts`, a `model.ts`
  re-export of every model file, and the `__nullable__` / `__transformDate__` helpers.
- Targets **TypeBox 1.x**, using `Type.Refine` wrappers for `DateTime` and `Bytes`
  in place of the removed `Type.Date` / `Type.Uint8Array`.

### Schemas

- **Per-model**: `Plain`, `Relations`, and the composite
  `Model = Composite([ModelPlain, ModelRelations])`.
- **Query**: `Where`, `WhereUnique`, `Select`, and `Include`.
- **Input**: `InputCreate`, `InputUpdate`, and related schemas, generated when
  `inputModel` is enabled.
- **Recursion**: self-referencing `Where` / `WhereUnique` schemas via the
  `allowRecursion` option.

### Data types

- **MongoDB composite types**: `type` blocks are resolved and inlined at every use
  site, with nested-composite resolution and cycle handling.
- **`DateTime` formatting** through `useJsonTypes`, supporting a formatted-string
  mode and a `"transformer"` codec mode backed by the `__transformDate__` helper.

### Customization

- **Annotations** via Prisma doc comments (`///`): `@prismatype.hide`,
  `@prismatype.options{...}`, `@prismatype.typeOverwrite=...`, and input-specific
  variants.
- **Configuration** through the generator block, including `output`, `inputModel`,
  `allowRecursion`, `useJsonTypes`, `additionalProperties`, and a configurable
  TypeBox import variable name. All options are validated with a TypeBox schema.

[2.0.0]: https://github.com/raghu2x/prismatype/releases/tag/v2.0.0
[1.2.2]: https://github.com/raghu2x/prismatype/releases/tag/v1.2.2
[1.2.1]: https://github.com/raghu2x/prismatype/releases/tag/v1.2.1
[1.2.0]: https://github.com/raghu2x/prismatype/releases/tag/v1.2.0
[1.1.0]: https://github.com/raghu2x/prismatype/releases/tag/v1.1.0
[1.0.1]: https://github.com/raghu2x/prismatype/releases/tag/v1.0.1
[1.0.0]: https://github.com/raghu2x/prismatype/releases/tag/v1.0.0
