import { defineConfig } from "oxlint";

export default defineConfig({
  // Setting `plugins` replaces the default set, so the defaults are listed too.
  plugins: ["typescript", "unicorn", "oxc", "import", "promise", "node"],
  env: { builtin: true, node: true },
  options: {
    reportUnusedDisableDirectives: "error",
  },
  // Everything is an error: warnings do not fail CI, so they get ignored.
  categories: {
    correctness: "error",
    suspicious: "error",
    perf: "error",
  },
  rules: {
    // File writes and test fixtures are deliberately sequential.
    "no-await-in-loop": "off",
    // Side-effect imports are allowed only where they are the intended API.
    "import/no-unassigned-import": ["error", { allow: ["**/*.css", "dotenv/config"] }],

    // Bug prevention
    "array-callback-return": "error",
    eqeqeq: "error",
    "no-empty": ["error", { allowEmptyCatch: true }],
    "no-new-func": "error",
    "no-param-reassign": "error",
    "import/no-cycle": "error",

    // TypeScript
    "typescript/ban-ts-comment": "error",
    "typescript/consistent-type-imports": "error",
    "typescript/no-explicit-any": "error",
    "typescript/no-non-null-assertion": "error",

    // Consistency
    curly: ["error", "multi-line"],
    "no-lonely-if": "error",
    "no-var": "error",
    "object-shorthand": "error",
    "prefer-const": "error",
    "prefer-template": "error",
    "unicorn/prefer-array-some": "error",
    "unicorn/prefer-node-protocol": "error",
    "unicorn/prefer-string-slice": "error",
  },
  overrides: [
    {
      files: ["test/**/*.ts"],
      rules: {
        // The jest plugin does not recognise `bun:test` imports, so focused
        // tests are caught here instead.
        "no-restricted-properties": [
          "error",
          { object: "test", property: "only", message: "Remove the focused test." },
          { object: "describe", property: "only", message: "Remove the focused suite." },
        ],
        // Tests may assert on known data and keep helpers next to their use.
        "typescript/no-non-null-assertion": "off",
        "unicorn/consistent-function-scoping": "off",
      },
    },
  ],
  ignorePatterns: ["dist", "node_modules", "coverage", "prisma/generated"],
});
