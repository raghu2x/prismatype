import type { DMMF } from "@prisma/generator-helper";

export type Annotation =
  | { type: "HIDDEN" }
  | { type: "HIDDEN_INPUT" }
  | { type: "HIDDEN_INPUT_CREATE" }
  | { type: "HIDDEN_INPUT_UPDATE" }
  | { type: "OPTIONS"; value: string }
  | { type: "TYPE_OVERWRITE"; value: string };

export function isOptionsVariant(
  annotation: Annotation,
): annotation is { type: "OPTIONS"; value: string } {
  return annotation.type === "OPTIONS";
}

const annotationKeys: { type: Annotation["type"]; keys: string[] }[] = [
  {
    type: "HIDDEN_INPUT_CREATE",
    keys: ["@prismatype.create.input.hide", "@prismatype.create.input.hidden"],
  },
  {
    type: "HIDDEN_INPUT_UPDATE",
    keys: ["@prismatype.update.input.hide", "@prismatype.update.input.hidden"],
  },
  {
    type: "HIDDEN_INPUT",
    keys: [
      // we need to use input.hide instead of hide.input because the latter is a substring of input.hidden
      // and will falsely match
      "@prismatype.input.hide",
      "@prismatype.input.hidden",
    ],
  },
  {
    type: "HIDDEN",
    keys: ["@prismatype.hide", "@prismatype.hidden"],
  },
  {
    type: "OPTIONS",
    keys: ["@prismatype.options"],
  },
  {
    type: "TYPE_OVERWRITE",
    keys: ["@prismatype.typeOverwrite"],
  },
];

/**
 * An annotation that is misspelled or not at the start of its line would
 * otherwise end up in the description, leaving a field visible that was meant
 * to be hidden.
 */
function assertNoStrayAnnotation(line: string, type: Annotation["type"] | undefined) {
  // The value of these two is code, which may contain anything.
  if (type === "OPTIONS" || type === "TYPE_OVERWRITE") return;

  const rest = type ? line.slice(1) : line;
  if (!rest.includes("@prismatype.")) return;

  const known = annotationKeys.flatMap(({ keys }) => keys).join(", ");
  throw new Error(
    line.startsWith("@prismatype.") && !type
      ? `Unknown annotation in "/// ${line}".\nAvailable annotations: ${known}.`
      : `Each annotation needs its own /// line: "/// ${line}".`,
  );
}

/** What the `///` comment of a model, field or enum says. */
export type Annotations = {
  annotations: Annotation[];
  /** The lines that are not annotations, escaped for use in a template literal. */
  description: string | undefined;
  isHidden: boolean;
  isHiddenInput: boolean;
  isHiddenInputCreate: boolean;
  isHiddenInputUpdate: boolean;
};

export function extractAnnotations(input: DMMF.Field["documentation"]): Annotations {
  const annotations: Annotation[] = [];
  let description = "";

  const raw = input ?? "";

  for (const line of raw
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0)) {
    const annotationKey = annotationKeys.find((key) =>
      key.keys.some((k) => line.startsWith(k) && !/^\.?\w/.test(line.slice(k.length))),
    );
    assertNoStrayAnnotation(line, annotationKey?.type);

    if (annotationKey) {
      if (annotationKey.type === "OPTIONS") {
        if (!line.startsWith(`${annotationKey.keys[0]}{`)) {
          throw new Error("Invalid syntax, expected opening { after prismatype.options");
        }
        if (!line.endsWith("}")) {
          throw new Error("Invalid syntax, expected closing } for prismatype.options");
        }

        annotations.push({
          type: "OPTIONS",
          value: line.slice(annotationKey.keys[0].length + 1, -1),
        });
      } else if (annotationKey.type === "TYPE_OVERWRITE") {
        if (!line.startsWith(`${annotationKey.keys[0]}=`)) {
          throw new Error("Invalid syntax, expected = after prismatype.type");
        }

        annotations.push({
          type: "TYPE_OVERWRITE",
          value: line.slice(line.indexOf("=") + 1),
        });
      } else {
        annotations.push({ type: annotationKey.type });
      }
    } else {
      description += `${line}\n`;
    }
  }

  const has = (type: Annotation["type"]) => annotations.some((a) => a.type === type);

  // The description is emitted inside a template literal, so escape everything
  // that is special there: backslashes, backticks and `${`.
  description = description.trim().replaceAll(/\\|`|\$\{/g, "\\$&");
  return {
    annotations,
    description: description.length > 0 ? description : undefined,
    isHidden: has("HIDDEN"),
    isHiddenInput: has("HIDDEN_INPUT"),
    isHiddenInputCreate: has("HIDDEN_INPUT_CREATE"),
    isHiddenInputUpdate: has("HIDDEN_INPUT_UPDATE"),
  };
}

/** The type set with `@prismatype.typeOverwrite`, if any. */
export function getTypeOverwrite({ annotations }: Annotations): string | undefined {
  return annotations.find((annotation) => annotation.type === "TYPE_OVERWRITE")?.value;
}

/** Which schema a field is generated for: the plain model or one of its input models. */
export type SchemaMode = "output" | "create" | "update";

/** Whether an annotation hides the model or field from the schema of `mode`. */
export function isHiddenIn(annotations: Annotations, mode: SchemaMode): boolean {
  return (
    annotations.isHidden ||
    (mode !== "output" && annotations.isHiddenInput) ||
    (mode === "create" && annotations.isHiddenInputCreate) ||
    (mode === "update" && annotations.isHiddenInputUpdate)
  );
}
