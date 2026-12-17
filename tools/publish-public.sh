#!/usr/bin/env bash
# Publish a filtered snapshot of the current HEAD to the public GitHub repo.
# The private working history (which includes third-party scans) is never pushed; each run adds
# one snapshot commit on the public repo's main branch. GitHub Pages redeploys on push.
#   tools/publish-public.sh ["commit message"]
set -euo pipefail
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=credential.https://github.com.helper GIT_CONFIG_VALUE_0="!gh auth git-credential"
REPO="${REPO:-pegi4/thumper-garage}"
SRC="$(git rev-parse --show-toplevel)"
MSG="${1:-Snapshot of $(git -C "$SRC" rev-parse --short HEAD)}"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
PUB="$WORK/pub"

if git ls-remote "https://github.com/$REPO.git" main >/dev/null 2>&1 && [ -n "$(git ls-remote "https://github.com/$REPO.git" main)" ]; then
  git clone -q --depth 1 "https://github.com/$REPO.git" "$PUB"
else
  git init -q -b main "$PUB"; git -C "$PUB" remote add origin "https://github.com/$REPO.git"
fi
find "$PUB" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
git -C "$SRC" archive HEAD | tar -x -C "$PUB"

shopt -s globstar nullglob dotglob
cd "$PUB"
while IFS= read -r pat; do
  [[ -z "$pat" || "$pat" == \#* ]] && continue
  for p in $pat; do rm -rf -- "$p"; done
done < "$SRC/tools/publish-exclude.txt"
rm -f tools/publish-exclude.txt

# Commit as the GitHub no-reply identity so no private e-mail lands in public history.
LOGIN="$(gh api user --jq .login)"; ID="$(gh api user --jq .id)"
git -C "$PUB" add -A
if git -C "$PUB" diff --cached --quiet; then echo "nothing to publish"; exit 0; fi
git -C "$PUB" -c user.name="$LOGIN" -c user.email="$ID+$LOGIN@users.noreply.github.com" commit -q -m "$MSG"
# GitHub Pages: build FIRST (a failing build aborts before anything is pushed), then push main and gh-pages.
# (Branch deploy instead of an Actions workflow, so the token needs no `workflow` scope.)
ln -s "$SRC/node_modules" "$PUB/node_modules"
(cd "$PUB" && BASE_PATH="/${REPO#*/}/" npx vite build --logLevel error --outDir "$WORK/site")
touch "$WORK/site/.nojekyll"
git -C "$PUB" push -q origin main
git -C "$WORK/site" init -q -b gh-pages
git -C "$WORK/site" add -A
git -C "$WORK/site" -c user.name="$LOGIN" -c user.email="$ID+$LOGIN@users.noreply.github.com" commit -q -m "Site build of $(git -C "$PUB" rev-parse --short HEAD)"
git -C "$WORK/site" push -q -f "https://github.com/$REPO.git" gh-pages
echo "published $(git -C "$PUB" rev-parse --short HEAD) to https://github.com/$REPO"
