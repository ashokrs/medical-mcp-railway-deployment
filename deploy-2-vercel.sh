#!/usr/bin/env bash
# Deploy MedEvidence to Vercel (free Hobby plan works).
#
#   ./deploy-2-vercel.sh              deploy to production
#   ./deploy-2-vercel.sh --preview    deploy a preview only (private test link)
#   ./deploy-2-vercel.sh --sync-env   also overwrite the Vercel secrets with the values in .env
#
# ANTHROPIC_API_KEY and DEMO_PASSWORD are copied from .env into Vercel when Vercel does not have
# them yet. The values go straight from .env to the Vercel CLI; they are never printed.
#
# First run signs you in to Vercel (browser) and creates the project. See docs/vercel-setup.md.
set -euo pipefail
cd "$(dirname "$0")"

PROJECT="${VERCEL_PROJECT:-medevidence}"
MODE=prod; SYNC=0
for a in "$@"; do
  case "$a" in
    --preview) MODE=preview ;;
    --sync-env) SYNC=1 ;;
    -h|--help) sed -n '2,11p' "$0"; exit 0 ;;
    *) echo "Unknown option: $a (try --help)"; exit 1 ;;
  esac
done

say()  { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }
die()  { printf '  \033[31m✕ %s\033[0m\n' "$*"; exit 1; }

say "Checking tools"
command -v node >/dev/null || die "Node.js is missing. Install it with: brew install node"
if command -v vercel >/dev/null; then VERCEL=(vercel); else VERCEL=(npx --yes vercel@latest); warn "Vercel CLI not installed globally; using npx (install with: npm i -g vercel)"; fi
ok "$("${VERCEL[@]}" --version 2>/dev/null | tail -1)"

say "Checking the code"
npm run build >/dev/null && ok "Server and page build"
[ -f public/index.html ] || die "public/index.html was not built"
[ -f public/report.json ] && ok "Report card included" || warn "No public/report.json yet: run npm run eval to fill the Report card"
if [ -n "$(git status --porcelain 2>/dev/null)" ]; then warn "You have uncommitted changes; they will be deployed anyway"; fi
ok "Deploying commit $(git rev-parse --short HEAD 2>/dev/null || echo '(no git)') on $(git branch --show-current 2>/dev/null)"

say "Vercel account"
if ! "${VERCEL[@]}" whoami >/dev/null 2>&1; then
  warn "Not signed in. A browser window will open."
  "${VERCEL[@]}" login
fi
ok "Signed in as $("${VERCEL[@]}" whoami 2>/dev/null | tail -1)"
if [ ! -f .vercel/project.json ]; then
  warn "First deploy: creating the Vercel project '$PROJECT'"
  "${VERCEL[@]}" link --yes --project "$PROJECT" || true
  [ -f .vercel/project.json ] || die "Could not link the project"
  warn "A 'Failed to link ... GitHub' message above is harmless: this script uploads from your Mac."
fi
ok "Linked to project '$PROJECT'"

# The two secrets live in Vercel, never in the upload (.vercelignore drops .env).
say "Secrets"
envval() { # read one value from .env without running it as shell code
  [ -f .env ] || return 0
  node --input-type=commonjs -e 'const d=require("dotenv").parse(require("fs").readFileSync(".env"));process.stdout.write(d[process.argv[1]]||"")' "$1"
}
envs=$("${VERCEL[@]}" env ls 2>/dev/null || true)
targets=(production); [ "$MODE" = preview ] && targets=(preview)
for k in ANTHROPIC_API_KEY DEMO_PASSWORD; do
  have=0; case "$envs" in *"$k"*) have=1 ;; esac
  if [ "$have" = 1 ] && [ "$SYNC" = 0 ]; then ok "$k is set in Vercel"; continue; fi
  v=$(envval "$k")
  if [ -z "$v" ]; then
    [ "$have" = 1 ] && ok "$k is set in Vercel" || warn "$k is not in Vercel or .env. Add it with: ${VERCEL[*]} env add $k production --sensitive"
    continue
  fi
  for t in "${targets[@]}"; do
    [ "$have" = 1 ] && "${VERCEL[@]}" env rm "$k" "$t" --yes >/dev/null 2>&1 || true
    if printf '%s' "$v" | "${VERCEL[@]}" env add "$k" "$t" --sensitive >/dev/null 2>&1; then ok "$k copied from .env to Vercel ($t)"
    else warn "Could not set $k ($t). Add it with: ${VERCEL[*]} env add $k $t --sensitive"; fi
  done
  unset v
done

say "Deploying ($MODE)"
if [ "$MODE" = prod ]; then out=$("${VERCEL[@]}" deploy --prod --yes); else out=$("${VERCEL[@]}" deploy --yes); fi
prod_url=""
case "$out" in
  *'"productionUrl"'*)
    read -r url prod_url < <(node -e 'const d=JSON.parse(process.argv[1]).deployment;console.log(d.url, d.productionUrl||d.url)' "$out") ;;
  *)
    url=$(printf '%s\n' "$out" | grep -Eo 'https://[A-Za-z0-9.-]+\.vercel\.app' | head -1 || true)
    if [ "$MODE" = prod ] && [ -n "$url" ]; then
      prod_url=$("${VERCEL[@]}" inspect "$url" 2>&1 | grep -Eo 'https://[A-Za-z0-9.-]+\.vercel\.app' | grep -v "${url#https://}" | awk '{print length, $0}' | sort -n | head -1 | cut -d' ' -f2 || true)
    fi ;;
esac
[ -n "$url" ] || die "Could not read the deployment address from Vercel's output"
case "$url" in https://*) ;; *) url="https://$url" ;; esac
case "${prod_url:-}" in ""|https://*) ;; *) prod_url="https://$prod_url" ;; esac
ok "Deployment: $url"
public="$url"
[ "$MODE" = prod ] && [ -n "${prod_url:-}" ] && public="$prod_url"

say "Testing $public"
if [ "$MODE" = preview ]; then
  warn "Preview links need your Vercel login, so open it in your browser to test."
else
  curl -fsS -m 120 "$public/health" >/dev/null && ok "Server is up" || warn "Health check failed (cold start can take a minute; try again)"
  page=$(curl -fsS -m 60 "$public/" || true)
  case "$page" in *"MedEvidence"*) ok "Page loads" ;; *) warn "Page did not load" ;; esac
  cfg=$(curl -fsS -m 60 "$public/api/ask/config" || true)
  case "$cfg" in *'"has_server_key":true'*) ok "Answer engine has its key" ;; *) warn "Answer engine has no server key: $cfg" ;; esac
  case "$cfg" in *'"password_required":true'*) ok "Demo password is on" ;; *) warn "Demo password is OFF: anyone can spend your key" ;; esac
  drugs=$(curl -fsS -m 120 "$public/api/drugs/search?query=metformin&limit=1" || true)
  case "$drugs" in *'"success":true'*) ok "Live FDA lookup works" ;; *) warn "Source lookup failed; see: ${VERCEL[*]} logs $url" ;; esac
fi

printf '\n\033[1;32mDone.\033[0m Open: %s\n\n' "$public"
