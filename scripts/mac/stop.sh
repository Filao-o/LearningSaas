#!/usr/bin/env bash
# Arrête LearnHarness (uniquement le serveur lancé depuis ce dossier).
#   stop.sh [--port N]
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd -P)"
PORT=3000
[ "${1:-}" = "--port" ] && PORT="${2:?--port demande un numéro}"
stopped=0
for pid in $(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null); do
	cwd="$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | head -1)"
	if [ "$cwd" = "$ROOT" ]; then
		kill "$pid" && stopped=1
	else
		echo "Le port $PORT est utilisé par un autre programme (PID $pid) : je n'y touche pas."
	fi
done
[ "$stopped" = 1 ] && echo "LearnHarness arrêté." || echo "LearnHarness ne tournait pas."
echo "Pour couper aussi l'accès téléphone : tailscale serve status, puis tailscale serve --https=<port> off"
exit 0
