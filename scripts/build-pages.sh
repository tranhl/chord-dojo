#!/usr/bin/env bash
# Builds the GitHub Pages site into _site/ (or the folder given).
#
# The site is the repo's own files, unchanged except for one thing: every module and
# stylesheet URL gets ?v=<version>. GitHub Pages lets browsers cache files for 10 minutes,
# so without it a visit just after a deploy could mix new modules with old ones.
#
# Usage: scripts/build-pages.sh [out-dir] [version]   (version defaults to the git commit)
set -euo pipefail

cd "$(dirname "$0")/.."
OUT="${1:-_site}"
VERSION="${2:-$(git rev-parse --short HEAD 2>/dev/null || date +%s)}"

rm -rf "$OUT"
mkdir -p "$OUT"
cp -R index.html tests.html css js tests "$OUT"/
touch "$OUT/.nojekyll"

# import './x.js'; import { a } from '../js/x.js'; src="js/main.js"; href="css/style.css"
find "$OUT" -name '*.js' -print0 | xargs -0 perl -pi -e "s#((?:from|import)\s+'\.{1,2}/[^']+\.js)'#\$1?v=$VERSION'#g"
perl -pi -e "s#((?:src|href)=\"(?:js|css|tests)/[^\"]+\.(?:js|css))\"#\$1?v=$VERSION\"#g" "$OUT/index.html" "$OUT/tests.html"

echo "Built $OUT (version $VERSION)"
