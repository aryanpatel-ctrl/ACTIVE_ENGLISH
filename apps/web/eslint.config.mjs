import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = defineConfig([
  ...nextVitals,
  // A name that is used but never defined fails at the moment that line runs, not when the page
  // loads, so it can hide for a long time (the CSV import lost its rules in a file split and nothing
  // noticed). TypeScript checks this for .ts files; this does it for the JavaScript ones.
  {
    files: ["**/*.js", "**/*.jsx", "**/*.mjs"],
    rules: { "no-undef": "error" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-e2e/**", // the browser tests' own build output
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
