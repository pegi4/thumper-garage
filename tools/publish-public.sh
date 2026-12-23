#!/usr/bin/env bash
# Export the tested Git tree only. Both public branches retain their history.
# --dry-run performs filtering, the production build and the site audit offline.
set -euo pipefail
export NO_PUBLISH=1
SRC="$(git rev-parse --show-toplevel)"
cd "$SRC"
REPO="${REPO:-pegi4/thumper-garage}"
[[ "$REPO" =~ ^[a-zA-Z0-9._-]+/[a-zA-Z0-9._-]+$ ]] || exit 2
dry=0
if [[ "${1:-}" == --dry-run ]]; then dry=1; shift; fi
if (( $# > 1 )); then echo 'Usage: tools/publish-public.sh [--dry-run] ["title"]' >&2; exit 2; fi
HEAD_ID="$(git rev-parse --verify HEAD)"
if [[ -n "${VERIFIED_COMMIT:-}" && "$HEAD_ID" != "$VERIFIED_COMMIT" ]]; then
  echo 'HEAD changed after verification' >&2; exit 1
fi
# Do not mix local uncommitted changes to the filter or credits with a release.
if (( ! dry )); then
  git diff --quiet "$HEAD_ID" -- tools/publish-public.sh tools/publish-snapshot.mjs tools/publish-exclude.txt tools/bike-preview-hashes.json tools/public-asset-hashes.json tools/model-*.mjs tools/model-evidence.json || {
    echo 'Commit the current publishing and attribution tools before release' >&2; exit 1;
  }
fi
WORK="$(mktemp -d)"
trap 'rm -rf -- "$WORK"' EXIT
mkdir "$WORK/archive"
git archive "$HEAD_ID" | tar -xf - -C "$WORK/archive"
node tools/publish-snapshot.mjs source "$WORK" "${1:-}"
ln -s "$SRC/node_modules" "$WORK/pub/node_modules"
(cd "$WORK/pub" && BASE_PATH="/${REPO#*/}/" node "$SRC/node_modules/vite/bin/vite.js" build --logLevel error --outDir "$WORK/site")
unlink "$WORK/pub/node_modules"
node tools/publish-snapshot.mjs site "$WORK"
touch "$WORK/site/.nojekyll"
if (( dry )); then echo 'Dry run passed. No remote contacted.'; exit 0; fi

# Use a separate object database with the public tips as parents. No local
# working commits or unfiltered objects are reachable from these new commits.
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=credential.https://github.com.helper GIT_CONFIG_VALUE_0="!gh auth git-credential"
LOGIN="$(gh api user --jq .login)"
ID="$(gh api user --jq .id)"
export GIT_AUTHOR_NAME="$LOGIN" GIT_AUTHOR_EMAIL="$ID+$LOGIN@users.noreply.github.com"
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME" GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
git init -q --bare "$WORK/public.git"
remote_git() { git --git-dir="$WORK/public.git" "$@"; }
remote_git remote add origin "https://github.com/$REPO.git"
remote_git fetch -q --depth=1 --no-tags origin refs/heads/main:refs/heads/main refs/heads/gh-pages:refs/heads/gh-pages
snapshot_tree() (
  cd "$WORK/$1"
  export GIT_INDEX_FILE="$WORK/index-$1"
  remote_git --work-tree="$PWD" add --force --all -- .
  remote_git write-tree
)
main_tree="$(snapshot_tree pub)"
pages_tree="$(snapshot_tree site)"
main="$(remote_git rev-parse main)"
pages="$(remote_git rev-parse gh-pages)"
if [[ "$main_tree" != "$(remote_git rev-parse 'main^{tree}')" ]]; then
  main="$(remote_git commit-tree "$main_tree" -p "$main" -F "$WORK/message")"
fi
if [[ "$pages_tree" != "$(remote_git rev-parse 'gh-pages^{tree}')" ]]; then
  pages="$(remote_git commit-tree "$pages_tree" -p "$pages" -m "Site build of ${main:0:12}")"
fi
[[ "$HEAD_ID" == "$(git rev-parse --verify HEAD)" ]] || { echo 'HEAD changed during publication' >&2; exit 1; }
remote_git push -q --atomic origin "$main:refs/heads/main" "$pages:refs/heads/gh-pages"
echo "published $main to https://github.com/$REPO (Pages $pages)"
