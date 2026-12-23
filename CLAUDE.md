# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

prismatype is a Prisma generator that emits [TypeBox](https://github.com/sinclairzx81/typebox) schemas from a Prisma schema. It runs as a `prisma generate` plugin: Prisma parses the schema, hands prismatype the DMMF (Data Model Meta Format), and prismatype writes `.ts` files of TypeBox schema objects to the configured output directory.

The generated code is **stringly-typed**: generators produce TypeScript _source strings_ (e.g. `` `Type.Object({...})` ``), not TypeBox schema objects. Nothing is evaluated against the real TypeBox library at generation time; that only happens when a consumer imports the output. This is why so much logic is string concatenation.

## Commands

Runtime is **Bun**. Linting/formatting is **oxc** (`oxlint` + `oxfmt`). Their configs are `oxlint.config.ts` and `oxfmt.config.ts`, which need Node >= 22.18 to load.

- `bun run build`: typecheck then bundle `src/cli.ts` → `dist/cli.js` (ESM, minified) via `build.ts`
- `bun run dev`: build, then run `prisma generate` against `prisma/schema.prisma` (regenerates `prisma/generated/`)
- `bun run typecheck`: `tsc --noEmit`
- `bun run lint`: `oxlint --fix`
- `bun run test`: `bun test` (built-in Bun runner; tests live in `test/`)
- `bun run check`: `oxlint && oxfmt --check && bun test` (this is what CI runs; no `--fix`)
- `bun run format`: `oxfmt`

### Testing

Tests use the built-in **`bun test`** runner (Jest-compatible `describe`/`test`/`expect`), no extra deps.

- `test/helpers.ts`: `resetConfig(overrides?)` resets the global config singleton to defaults; call it in `beforeEach` since generators read config via `getConfig()`.
- `test/fixtures/pipeline.ts`: runs `generateSchemas()` and `write()` over a small or custom schema, for whole-file and snapshot tests.
- `test/fixtures/dmmf.ts`: `field()` / `model()` / `datamodelEnum()` factories for hand-built DMMF.
- Most tests assert the generated **source strings** (`toContain`/`toBe`). `test/e2e.test.ts` goes further: it `eval`s generated strings against the real `typebox` package and runs `Value.Check` on sample data, so it verifies the emitted code actually builds a working schema, not just that the string matches.

Manual verification is still useful for whole-schema output: change code, `bun run dev`, inspect `prisma/generated/schema/` (snapshot before/after since that dir is gitignored).

## Architecture

### Pipeline (`src/index.ts`)

`generatorHandler.onGenerate` is the entry point. Per generate run it:

1. calls `setConfig()` with the options of the generator block and the resolved `output` path
2. calls `generateSchemas(datamodel)` (`src/generate.ts`), which runs every `process*` generator and returns their `ProcessedModel[]` arrays as one `Collections` object (the input model entries are empty unless `inputModel` is set)
3. calls `write(collections)`, which assembles and formats every file, then lets `prepareOutput()` (`src/output.ts`) wipe the output directory (refusing if it holds files prismatype did not generate), then writes. Emptying the directory last keeps the previous output when generation fails

`src/cli.ts` is the binary: it runs the generator, or the codemod in `src/migrate/` for `prismatype migrate`.

### Two-phase generator pattern (important)

Every generator in `src/generators/` follows the same shape:

- **Phase 1, `processX(models, ...)`**: called from `generate.ts`. Builds strings and **returns** a `ProcessedModel[]` (`{ name, stringRepresentation }`). Generators are pure functions of their inputs and the config: no module-level state, re-runnable in-process. Cross-generator dependencies are passed **explicitly as parameters**: `processedEnums` flows into `plain`/`where`, and `processedPlain` flows into `relations` (which inlines related models' plain schemas).
- **Phase 2, `src/model.ts`**: `mapAllModelsForWrite(collections)` groups the entries by model name and appends the suffixes listed in `SCHEMA_SUFFIXES` (`Plain`, `Relations`, `Where`, `Select`, etc.). It also adds the schemas that combine the plain fields and relations of a model (`COMPOSITES`: `Model`, `ModelInputCreate`, `ModelInputUpdate`) and prepends the imports of each file.

So generators **don't** know about imports or file layout, they only produce named schema strings. `model.ts` owns assembly and returns `{ models, root }`: per-model files (written into the `models/` subdirectory) and root-level files (the shared `enums.ts` plus the `__nullable__` / `__transformDate__` helpers). `src/writer.ts` also emits a root-level `model.ts` barrel that re-exports every model file (not enums or helpers). Model files sit one directory deeper, so they import the enums and helpers through `../`.

Use the shared helpers instead of repeating them in a generator:

- `processModels()`: the loop over models, leaving out hidden ones.
- `stringifyFields(fields, mode, stringify)` (`fields.ts`): the loop over fields. It drops hidden ones and passes on their annotations. `mode` is `"output" | "create" | "update"`; `isHiddenIn(annotations, mode)` decides what an annotation hides.
- `stringifyFieldType()` (`fieldType.ts`): the type of one value of a scalar or enum field, honouring `typeOverwrite`. `undefined` for relations and composite types.
- `wrapFieldType()` (`fields.ts`): adds the list and `null` around that type. Making it optional is up to the caller.
- `makeObject(fields, options)` (`wrappers/object.ts`): the `Type.Object({...})` string.

### Composite types (`src/generators/compositeField.ts`)

MongoDB composite types (`type` blocks) arrive as `datamodel.types`, typed `DMMF.Model[]`. A composite field and a relation field both look like `kind: "object"`; `isCompositeTypeField()` and `isRelationField()` tell them apart by the **names** of the composite types. `buildCompositeSchemas()` turns the types into a `name → inlined Type.Object string` map (resolving nested composites, skipping cycles), one per `mode` because input models hide and require different fields. Composite types are **inlined** at every use site (no standalone export): `plain` uses the map, while `relations`, input relations and `include` receive `compositeTypeNames` and skip these fields.

### Config (`src/config.ts`)

Config is itself validated with a TypeBox `Type.Object` schema and stored in a frozen module-level singleton. Access it **only** via `getConfig()`. `setConfig` rejects unknown options (naming the replacement of version 1 options, see `REPLACED_OPTIONS`), converts the strings Prisma passes to their declared types, and reports invalid values by option name. When adding an option, also update `describeValues()` and `docs/guide/configuration.md`.

### Annotations (`src/annotations/`)

Prisma field/model doc comments (`///`) carry prismatype directives like `@prismatype.hide`, `@prismatype.options{...}`, `@prismatype.typeOverwrite=...`. `extractAnnotations()` parses them into `{ annotations, description, isHidden* }`, and throws on a misspelled annotation or one that shares its line, because a field meant to be hidden would otherwise stay visible. `generateTypeboxOptions()` (`options.ts`) turns annotations + config into the trailing `{...}` options string appended to each `Type.X(...)` call. A key the user sets always replaces ours: TypeScript rejects duplicate keys, so add defaults through `derivedOptions` or `withDefaultOptions()`.

### Primitive mapping (`src/generators/primitiveField.ts`)

Maps Prisma scalar types → TypeBox calls. Targets **TypeBox 1.x only** (1.1 or newer, the unscoped `typebox` package):

- `DateTime` / `Bytes` → `Type.Refine(Type.Unsafe<...>(...), (v) => v instanceof ...)` because 1.x removed `Type.Date`/`Type.Uint8Array`
- `DateTime` and `Bytes` also branch on `useJsonTypes` (`true` → formatted or base64 string, `"transformer"` → codec)
- `BigInt` / `Decimal` → a union of Prisma's own type and a number, or only the number with `useJsonTypes`

### Wrappers (`src/generators/wrappers/`)

Small string transformers composed onto field types: `wrapWithArray`, `wrapWithNullable` (emits the `__nullable__` helper allowing `null`; the key is still required, unlike with `Type.Optional`), `wrapWithOptional`, `makeComposite` (emits `Type.Evaluate(Type.Intersect([...]))` for 1.x), `wrapWithPartial` (repeats `additionalProperties`, which `Type.Partial` drops), `makeObject`, `makeUnion`, `makeIntersection`, `makeEnum`.

## Gotchas

- **`prisma/generated/` is gitignored.** A clean `git diff` after regenerating proves nothing about output changes. To check output diffs, snapshot before/after manually.
- **TypeBox 1.x only.** The legacy 0.x `@sinclair/typebox` API is not supported. `docs/guide/migrating-from-prismabox.md` lists the 1.x equivalents.
- **Windows / PowerShell 5.1**: `Set-Content -Encoding utf8` writes a BOM, which breaks Prisma's schema parser. Write schema files without a BOM.
- Prisma uses the stderr of a generator for its own protocol, so print messages for the user with `console.log`.
- The generated schemas are only "real" once a consumer imports them against the actual `typebox` package; generation itself never evaluates them.

## Writing style (docs, comments, READMEs)

**Do not use em dashes (`—`) in prose.** Replace them with the punctuation that best fits the sentence:

- **Sentence break / aside** → comma or semicolon. `X is plain TypeBox — use it...` becomes `X is plain TypeBox, so use it...` or `...TypeBox; use it...`.
- **`term — definition`** in a list item or link → colon. `- false — off` becomes `- false: off`; `[Usage](/usage) — validate data` becomes `[Usage](/usage): validate data`.
- **Parenthetical aside** → parentheses when the clause is truly incidental.
- **Ranges** (e.g. numbers, dates) → hyphen (`1-5`), not an em dash.

Prefer the plainest option (comma) unless a stronger break (semicolon/colon) reads better. En dashes (`–`) fall under the same rule.
