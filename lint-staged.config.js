// Strings terminadas em `--`: o lint-staged anexa os arquivos direto ao argv (sem
// passar por parser de shell), então nome de arquivo nunca vira flag.
// O eslint.config.js é do apps/web, então o eslint roda de dentro do workspace.
module.exports = {
  'apps/web/**/*.{ts,tsx}': 'npm exec --no -w web -- eslint --max-warnings 0 --',
  'apps/robots/**/*.py': 'uv run --project apps/robots ruff check --',
};
