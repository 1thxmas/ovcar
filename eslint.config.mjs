import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  ...next,
  ...ts,
  // Plain <a> and manual <link> on purpose: the design kit's CSS and scripts load as plain files
  // and initialise once per document (docs/DESIGN.md), so navigation between pages is a full load.
  { rules: { "@next/next/no-html-link-for-pages": "off", "@next/next/no-css-tags": "off" } },
  { rules: { "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] } },
  { ignores: [".next/**", ".claude/**", "public/assets/**", "drizzle/**", "docs/**", ".taste-skill/**"] },
];
export default config;
