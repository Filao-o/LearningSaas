#!/usr/bin/env bash
# Démarre LearningSaas en arrière-plan, sur ce Mac uniquement (127.0.0.1:3000).
#   start.sh [--open] [--port N]
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd -P)"
PORT=3000; OPEN=0
while [ $# -gt 0 ]; do
	case "$1" in
		--open) OPEN=1; shift ;;
		--port) PORT="${2:?--port demande un numéro}"; shift 2 ;;
		*) echo "Option inconnue : $1" >&2; exit 1 ;;
	esac
done
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
URL="http://127.0.0.1:$PORT"

listening() { lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t >/dev/null 2>&1; }
up() { [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$URL/" 2>/dev/null)" = "200" ]; }
open_url() { if command -v open >/dev/null 2>&1; then open "$URL"; elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$URL"; fi; }

if listening; then
	echo "LearningSaas tourne déjà."
else
	[ -d "$ROOT/.next" ] || { echo "Application non compilée : lance d'abord install.sh." >&2; exit 1; }
	[ -n "${ANTHROPIC_API_KEY:-}" ] && echo "Note : ANTHROPIC_API_KEY est définie, Claude Code facturera cette clé API."
	# Autorise le nom Tailscale de ce Mac (accès téléphone), s'il existe.
	TS="$(command -v tailscale || true)"
	[ -z "$TS" ] && [ -x /Applications/Tailscale.app/Contents/MacOS/Tailscale ] && TS=/Applications/Tailscale.app/Contents/MacOS/Tailscale
	if [ -n "$TS" ]; then
		DNS="$("$TS" status --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).Self.DNSName.replace(/\.$/,""))}catch{}})')"
		[ -n "$DNS" ] && export LH_ALLOWED_HOSTS="$DNS"
	fi
	cd "$ROOT" || exit 1
	nohup npm start -- -H 127.0.0.1 -p "$PORT" >"$ROOT/lh-server.log" 2>"$ROOT/lh-server-errors.log" </dev/null &
	for _ in $(seq 1 60); do up && break; sleep 1; done
	up || { echo "Le démarrage a échoué. Regarde $ROOT/lh-server-errors.log" >&2; exit 1; }
	echo "LearningSaas démarré : $URL"
fi
[ "$OPEN" = 1 ] && open_url
exit 0
