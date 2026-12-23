# Troubleshooting

Common issues and their fixes.

## Validation passes but types don't match (two TypeBox instances)

If `Value.Check` behaves oddly, or TypeScript complains that a generated schema isn't
assignable to what your framework expects, you likely have **two copies of TypeBox** in
your dependency tree: the generated files import from one, your app from another.

Set [`typeboxImportDependencyName`](/guide/configuration#typeboximportdependencyname) to
the same package your app imports TypeBox from. For example, if your app uses Elysia's
re-export:

```prisma
generator prismatype {
  provider = "prismatype"
  typeboxImportDependencyName = "elysia"
}
```

See [Using the Schemas](/guide/usage#use-with-frameworks) for the framework context.

## `Refusing to overwrite ...: it contains files prismatype did not generate`

PrismaType **wipes and recreates** the output directory on every `prisma generate`, so it
stops when the folder holds anything else. Point [`output`](/guide/configuration#output) at a
folder that PrismaType fully owns, or move the listed files elsewhere. If they are leftovers
of another generator, such as prismabox, delete the folder once.

## `ERR_MODULE_NOT_FOUND` / imports fail under nodenext

When your project uses `"moduleResolution": "nodenext"` (or otherwise requires explicit
extensions), the extensionless imports between generated files won't resolve. Set
[`importFileExtension`](/guide/configuration#importfileextension) to `".js"`:

```prisma
generator prismatype {
  provider = "prismatype"
  importFileExtension = ".js"
}
```

## `Date` values are rejected / serialize oddly

By default a `DateTime` field only accepts a `Date` object, which is what Prisma returns. JSON,
such as a request body, has strings instead. Set
[`useJsonTypes`](/guide/configuration#usejsontypes) to `true` to validate date strings, or to
`"transformer"` to also convert them with `Value.Decode` and `Value.Encode`. With either,
`Value.Check` expects a string and rejects `Date` objects.

## There's no separate schema for my MongoDB composite type

[MongoDB composite types](https://www.prisma.io/docs/orm/prisma-schema/data-model/models#defining-composite-types)
(`type` blocks) don't get their own exported schema. PrismaType inlines each composite
type's `Type.Object(...)` directly into every model (and nested composite) that uses it,
so a composite field appears inside the model's `Plain` schema rather than as an
importable `Address`-style export. This is intentional; there is no separate file to
import.

## `Unknown annotation` / `Each annotation needs its own /// line`

Check the spelling against the [Annotations](/guide/annotations) reference, and put each
annotation at the start of its **own** `///` line, apart from other annotations and from the
description.

## Generated names clash with other symbols

Set [`exportedTypePrefix`](/guide/configuration#exportedtypeprefix) to prefix every exported
schema. This is required when your Prisma schema has an enum or model called `Type`, which
is also the name of the TypeBox import.
