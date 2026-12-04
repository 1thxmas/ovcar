import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  ...next,
  ...ts,
  { ignores: [".next/**", ".claude/**", "public/assets/**", "drizzle/**", "docs/**", ".taste-skill/**"] },
];
export default config;
