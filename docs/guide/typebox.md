# TypeBox & Nullability

## TypeBox version

PrismaType targets the **TypeBox 1.x** API (1.1 or newer) from the unscoped
[`typebox`](https://www.npmjs.com/package/typebox) package. The generated code uses:

- `Type.Evaluate(Type.Intersect([...]))` for composites,
- `Type.Codec` for transforms, and
- `Type.Refine`-based schemas for `Date` / `Bytes`.

The legacy 0.x `@sinclair/typebox` API is no longer supported.

## `__nullable__` vs `Type.Optional`

PrismaType wraps nullable fields in a custom `__nullable__` helper, which allows `null` in
addition to the field's own type. The field itself has to be there, because Prisma always
returns it. This is distinct from `Type.Optional`, which allows leaving a field out but
rejects `null`.

| Value           | `__nullable__(...)` | `Type.Optional(...)` | Both     |
| --------------- | ------------------- | -------------------- | -------- |
| `{ bio: "Hi" }` | accepted            | accepted             | accepted |
| `{ bio: null }` | accepted            | rejected             | accepted |
| `{}`            | rejected            | accepted             | accepted |

The input models and the `Where` schemas use both for a nullable field.

The generated `__nullable__` helper file is written into your output directory alongside
the model files.
