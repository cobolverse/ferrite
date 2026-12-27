#!/bin/sh
# Lay the site out in $1: the page and everything it imports, as they are in the repo.
set -eu
out=${1:-_site}
rm -rf "$out"; mkdir -p "$out/vendor/cob3d"
cp index.html "$out"/
cp -r app cobol docs "$out"/
cp -r vendor/cob3d/src vendor/cob3d/cobol vendor/cob3d/vendor "$out/vendor/cob3d/"
touch "$out/.nojekyll"
echo "built $out"
