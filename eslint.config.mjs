import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [".next/**", ".next-user/**", ".next-admin/**", "node_modules/**", "coverage/**", "playwright-report/**"]
  }
];

export default eslintConfig;
