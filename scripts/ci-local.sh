#!/usr/bin/env bash
# Local gate (replaces push/PR CI on GitHub): run checks, push, then post the `local-ci` commit status.
# Usage: scripts/ci-local.sh [--no-push] [<branch>]
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

push=1
[ "${1:-}" = "--no-push" ] && { push=0; shift; }
branch="${1:-$(git symbolic-ref --short -q HEAD || true)}"
[ -n "$branch" ] || { echo "detached HEAD: pass a branch name" >&2; exit 1; }
# The status must describe the committed SHA.
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean: commit first" >&2; exit 1; }
sha=$(git rev-parse HEAD)

run() { echo "+ $*"; if command -v heavy >/dev/null; then heavy "$@"; else "$@"; fi; }
# Only the local Node major runs (GitHub matrix was 22 + 24).
run pnpm install --frozen-lockfile
run pnpm --filter @dili-group/privacy typecheck
run pnpm --filter @dili-group/privacy test --maxWorkers=25%
run pnpm --filter @dili-group/privacy build
run pnpm --filter @dili-group/privacy-service typecheck
run pnpm --filter @dili-group/privacy-service build

# DB integration tests skip silently without TEST_DATABASE_URL, so make the absence explicit.
if [ -n "${TEST_DATABASE_URL:-}" ]; then
  run pnpm --filter @dili-group/privacy-service test --maxWorkers=25%
elif [ "${CI_LOCAL_SKIP_DB:-}" = "1" ]; then
  echo "SKIPPED: privacy-service tests (CI_LOCAL_SKIP_DB=1)"
else
  echo "TEST_DATABASE_URL not set: export a local *_test Postgres URL or set CI_LOCAL_SKIP_DB=1" >&2
  exit 1
fi

# Migrations match the schema.
(cd apps/service && run pnpm db:generate)
if [ -n "$(git status --porcelain apps/service/drizzle)" ]; then
  echo "apps/service/drizzle is stale - run pnpm db:generate and commit" >&2
  exit 1
fi

# Vectors are generated from the JS build; stale means a JS change was not propagated to the ports.
run node spec/generate-vectors.mjs
if [ -n "$(git status --porcelain spec/test-vectors.json)" ]; then
  echo "spec/test-vectors.json is stale - run node spec/generate-vectors.mjs and commit" >&2
  exit 1
fi

(cd packages/privacy-py && run uv sync --locked && run uv run pytest -q)

if command -v gitleaks >/dev/null; then run gitleaks detect --no-banner; else echo "skipped: gitleaks not installed"; fi

[ "$push" = 1 ] || { echo "gate passed (--no-push: nothing pushed, no status posted)"; exit 0; }
git push origin "HEAD:$branch"
repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
gh api -X POST "repos/$repo/statuses/$sha" -f state=success -f context=local-ci -f description="Local gate passed" >/dev/null
echo "pushed $sha to $branch; status local-ci=success"
