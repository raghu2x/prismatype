import { getConfig } from "../config";
import { type extractAnnotations, isOptionsVariant } from "./annotations";

type Annotations = ReturnType<typeof extractAnnotations>;

/** Drops string values and everything nested, and unquotes the top-level keys. */
function topLevelOf(options: string): string {
  let result = options.replaceAll(
    /(["'`])((?:\\.|(?!\1)[^\\])*)\1(\s*:)?/g,
    (_, _quote: string, content: string, colon?: string) => (colon ? `${content}:` : "_"),
  );
  let previous: string;
  do {
    previous = result;
    result = result.replaceAll(/\([^()[\]{}]*\)|\[[^()[\]{}]*\]|\{[^()[\]{}]*\}/g, "_");
  } while (result !== previous);
  return result;
}

/** Whether the body of an options object sets `key` itself. */
function setsOption(options: string, key: string): boolean {
  return new RegExp(`(?:^|,)\\s*${key}\\s*:`).test(topLevelOf(options));
}

function userOptions(annotations: Annotations | undefined): string[] {
  return (annotations?.annotations ?? []).filter(isOptionsVariant).map(({ value }) => value);
}

/**
 * Adds `defaults` to an options string (`{...}` or empty), except for keys it
 * already sets: TypeScript rejects an object literal with duplicate keys.
 */
export function withDefaultOptions(options: string, defaults: Record<string, string>): string {
  const body = options.slice(1, -1).trim();
  const missing = Object.entries(defaults)
    .filter(([key]) => !setsOption(body, key))
    .map(([key, value]) => `${key}: ${value}`);
  return `{ ${[...missing, body].filter((part) => part !== "").join(", ")} }`;
}

/**
 * The `additionalProperties` a model sets through `@prismatype.options`, which
 * the schemas wrapped around its object have to repeat.
 */
export function getOwnAdditionalProperties(annotations: Annotations): string | undefined {
  return userOptions(annotations)
    .map((options) => topLevelOf(options).match(/\badditionalProperties\s*:\s*(true|false)\b/)?.[1])
    .find((value) => value !== undefined);
}

export function generateTypeboxOptions({
  input,
  emitAdditionalProperties = !getConfig().additionalProperties,
  derivedOptions = {},
}: {
  input?: Annotations;
  /**
   * Whether to add `additionalProperties` with the configured value. By default
   * only when that is `false`, since `true` is what TypeBox does anyway.
   */
  emitAdditionalProperties?: boolean;
  /** Options derived by prismatype itself, e.g. a `maxLength` from a native column type. */
  derivedOptions?: Record<string, string>;
} = {}): string {
  const fromUser = userOptions(input);
  // The user's own value wins. Emitting a key twice is a TypeScript error.
  const isFree = (key: string) => !fromUser.some((options) => setsOption(options, key));

  const options = Object.entries(derivedOptions)
    .filter(([key]) => isFree(key))
    .map(([key, value]) => `${key}: ${value}`);
  options.push(...fromUser);

  if (emitAdditionalProperties && isFree("additionalProperties")) {
    options.push(`additionalProperties: ${getConfig().additionalProperties}`);
  }

  if (input?.description && isFree("description")) {
    options.push(`description: \`${input.description}\``);
  }

  return options.length > 0 ? `{${options.join(",")}}` : "";
}
