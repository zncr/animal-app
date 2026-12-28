#!/usr/bin/env bash
# Makes dist/shia-lectures-app.zip, ready for Plugins > Add New > Upload in WordPress.
# Needs PHP 8.1+, Composer and zip.
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p ../dist
tar --exclude=./shia-lectures-app/vendor -cf - ./shia-lectures-app | tar -xf - -C "$work"
composer install --quiet --no-dev --no-interaction --prefer-dist --optimize-autoloader --working-dir="$work/shia-lectures-app"
# Libraries ship tests, examples and notes that a website never uses. Licences stay.
find "$work/shia-lectures-app/vendor" -mindepth 3 -maxdepth 4 -type d \( -iname test -o -iname tests -o -name examples -o -name fixtures -o -name docs -o -name '.github' \) -prune -exec rm -rf {} +
find "$work/shia-lectures-app/vendor" -mindepth 3 -type f -iname '*.md' ! -iname 'licen*' ! -iname 'notice*' -delete
rm -f ../dist/shia-lectures-app.zip
(cd "$work" && zip -qr9 "$OLDPWD/../dist/shia-lectures-app.zip" shia-lectures-app)
ls -lh ../dist/shia-lectures-app.zip
