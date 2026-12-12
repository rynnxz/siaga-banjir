import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  { ignores: [".next/**", ".venv/**", "out/**", "node_modules/**", "supabase/functions/**", "data/**", "public/maplibre-gl-worker.mjs"] },
  ...nextVitals,
  ...nextTs,
];

export default eslintConfig;
