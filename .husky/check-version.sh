#!/usr/bin/env sh

# Bloqueia o commit se o campo "version" do package.json (linha 3) não tiver
# sido alterado em relação ao último commit. Garante que toda mudança venha
# acompanhada de um bump de versão.

# Primeiro commit do repositório: não há HEAD para comparar, então libera.
if ! git rev-parse --verify HEAD >/dev/null 2>&1; then
  exit 0
fi

# Extrai o campo "version" de um package.json lido via stdin (robusto a
# formatação/posição da linha; usa o parser de JSON do Node).
extract_version() {
  node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{process.stdout.write(JSON.parse(d).version||'')}catch{process.stdout.write('')}})"
}

# Versão que está sendo commitada (conteúdo em stage) x versão do último commit.
staged_version=$(git show :package.json 2>/dev/null | extract_version)
head_version=$(git show HEAD:package.json 2>/dev/null | extract_version)

if [ -z "$staged_version" ]; then
  echo "✖ Não foi possível ler o campo \"version\" do package.json em stage."
  exit 1
fi

if [ "$staged_version" = "$head_version" ]; then
  echo "✖ Commit bloqueado: a versão do package.json não mudou (\"$head_version\")."
  echo "  Atualize o campo \"version\" (linha 3 do package.json) e rode 'git add package.json' antes de commitar."
  exit 1
fi

echo "✔ Versão alterada: $head_version → $staged_version"
