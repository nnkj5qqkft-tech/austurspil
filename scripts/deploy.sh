#!/usr/bin/env bash
# Build Austurspil and publish dist/ to the gh-pages branch (served by GitHub Pages).
# Usage: npm run deploy
set -euo pipefail
cd "$(dirname "$0")/.."
REMOTE_URL="$(git remote get-url origin)"
npm test
npm run build
touch dist/.nojekyll            # serve files as-is (no Jekyll processing)
cd dist
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="$(git -C .. config user.name)" -c user.email="$(git -C .. config user.email)" \
  commit -q -m "Deploy $(git -C .. rev-parse --short HEAD 2>/dev/null || echo build)"
git push -q -f "$REMOTE_URL" gh-pages
rm -rf .git
echo "Deployed to gh-pages."
