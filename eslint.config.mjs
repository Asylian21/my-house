import { defineConfig, globalIgnores } from "eslint/config";
import eslint from "@eslint/js";
import next from "@next/eslint-plugin-next";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const eslintConfig = defineConfig([
  globalIgnores([
    ".next/**",
    "dist/**",
    "out/**",
    "build/**",
    "output/**",
    "outputs/**",
    "work/**",
    "tmp/**",
    "public/documents/**",
    "unreal/**/Binaries/**",
    "unreal/**/Intermediate/**",
    "unreal/**/Saved/**",
    "unreal/**/DerivedDataCache/**",
    "next-env.d.ts",
  ]),
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  react.configs.flat.recommended,
  react.configs.flat["jsx-runtime"],
  reactHooks.configs.flat["recommended-latest"],
  jsxA11y.flatConfigs.recommended,
  next.configs["core-web-vitals"],
  // These historical Node capture adapters are pinned by SHA-256 in the
  // edition they verify. "module" is the path to a UE dylib, not a Next module.
  {
    files: [
      "scripts/unreal/exterior-editor-{qa,source}{,-r[1-9],-r[12][0-9]*,-r3[012]*}.mjs",
      "scripts/unreal/megaplants-english-oak-editor-{qa,source}-r{1,3,6}.mjs",
    ],
    rules: { "@next/next/no-assign-module-variable": "off" },
  },
  // Keep the accepted evidence readers byte-identical. Allow only the old
  // unused bindings in the adapters that declare them.
  ...[
    ["{exterior-editor-qa-r{[2-9],[12][0-9]*,3[012]*},megaplants-english-oak-editor-qa-r{1,3,6}}", "importReport"],
    ["exterior-editor-source-r{9,11}", "plan"],
    ["exterior-editor-source-r23", "SUPPLEMENT_SCHEMA"],
    ["exterior-editor-source-r30", "key"],
  ].map(([file, binding]) => ({
    files: [`scripts/unreal/${file}.mjs`],
    rules: { "@typescript-eslint/no-unused-vars": ["error", { varsIgnorePattern: `^${binding}$` }] },
  })),
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.serviceworker,
      },
    },
    settings: {
      react: {
        version: "detect",
      },
    },
  },
]);

export default eslintConfig;
