#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

printf 'Theme request: '
cat examples/theme-request.txt

node bin/crossword-ref.mjs validate examples/terrible-startup-ideas.json
node bin/crossword-ref.mjs export examples/terrible-startup-ideas.json --out artifacts/terrible-startup-ideas.html
