#!/usr/bin/env bash
# Installation de LearningSaas (fork LearningSaas) sur macOS, avec TON Claude Code.
#
#   bash install.sh [--dir DOSSIER] [--yes] [--skip-phone] [--no-shortcut] [--no-launch]
#
# Relancer ce script met aussi l'application à jour. Il demande avant chaque
# installation ou modification (sauf avec --yes).
set -u

DIR="$HOME/LearningSaas"
REPO="https://github.com/Filao-o/LearningSaas.git"
YES=0; SKIP_PHONE=0; NO_SHORTCUT=0; NO_LAUNCH=0

while [ $# -gt 0 ]; do
	case "$1" in
		--dir) DIR="${2:?--dir demande un dossier}"; shift 2 ;;
		--repo) REPO="${2:?--repo demande une adresse}"; shift 2 ;;
		-y|--yes) YES=1; shift ;;
		--skip-phone) SKIP_PHONE=1; shift ;;
		--no-shortcut) NO_SHORTCUT=1; shift ;;
		--no-launch) NO_LAUNCH=1; shift ;;
		-h|--help) sed -n '2,8p' "$0"; exit 0 ;;
		*) echo "Option inconnue : $1" >&2; exit 1 ;;
	esac
done

say()  { printf '\033[36m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[33m!!  %s\033[0m\n' "$*"; }
die()  { printf '\033[31mXX  %s\033[0m\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }
ask() {
	[ "$YES" = 1 ] && return 0
	local a; printf '%s [o/N] ' "$1"; read -r a </dev/tty || return 1
	case "$a" in o|O|oui|Oui|y|Y|yes) return 0 ;; *) return 1 ;; esac
}
# Lit une valeur (chemin du type Self.DNSName) dans un JSON reçu sur l'entrée standard.
json_get() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const v=process.argv[1].split(".").reduce((o,k)=>o==null?o:o[k],JSON.parse(s));console.log(v==null?"":v)}catch{console.log("")}})' "$1"; }

[ "$(uname -s)" = "Darwin" ] || warn "Ce script est écrit pour macOS ; sur $(uname -s) il peut ne pas fonctionner."
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

# --- 1. Outils ----------------------------------------------------------------
say "Vérification des outils (Git, Node.js)"
if [ "$(uname -s)" = "Darwin" ] && ! xcode-select -p >/dev/null 2>&1; then
	warn "Les outils de développement Apple (qui fournissent Git) ne sont pas installés."
	if ask "Lancer leur installation (une fenêtre macOS va s'ouvrir) ?"; then xcode-select --install 2>/dev/null; fi
	die "Termine l'installation des outils Apple, puis relance ce script."
fi
have git || die "Git est requis. Installe-le (https://git-scm.com/downloads) puis relance ce script."
if ! have node; then
	if have brew && ask "Node.js est absent. L'installer avec Homebrew (brew install node) ?"; then
		brew install node || die "L'installation de Node.js a échoué."
	fi
	have node || die "Node.js est requis. Installe-le depuis https://nodejs.org (version LTS), ferme ce Terminal, rouvre-en un et relance le script."
fi
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 22 ] 2>/dev/null || die "Node.js $(node --version) est trop ancien (22 minimum, testé avec 24). Mets-le à jour puis relance."

# --- 2. Claude Code (ton propre abonnement) ---------------------------------------
say "Vérification de Claude Code"
if ! have claude; then
	ask "Claude Code est absent. L'installer avec npm (dans ~/.local, sans droits administrateur) ?" || die "Claude Code est requis : c'est lui qui utilise ton abonnement."
	npm install -g --prefix "$HOME/.local" @anthropic-ai/claude-code || die "L'installation de Claude Code a échoué."
	have claude || die "claude introuvable après installation. Ferme ce Terminal, rouvre-en un et relance le script."
fi
echo "    Claude Code $(claude --version 2>/dev/null)"
# LearningSaas refuse un Claude Code plus ancien que ce minimum (src/core/contracts/claude-code.ts).
MIN_CLAUDE="2.1.259"
CLAUDE_VERSION="$(claude --version 2>/dev/null | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' | head -1)"
if ! node -e 'const p=(v)=>String(v||"0").split(".").map(Number);const a=p(process.argv[1]),b=p(process.argv[2]);for(let i=0;i<3;i++){if((a[i]||0)!==(b[i]||0))process.exit((a[i]||0)>(b[i]||0)?0:1)}process.exit(0)' "$CLAUDE_VERSION" "$MIN_CLAUDE"; then
	warn "Claude Code ${CLAUDE_VERSION:-inconnu} est trop ancien pour LearningSaas (minimum $MIN_CLAUDE)."
	if ask "Le mettre à jour maintenant (claude update) ?"; then
		claude update || warn "La mise à jour a échoué : lance « claude update » toi-même, puis relance ce script."
	else
		warn "Sans mise à jour, LearningSaas refusera d'utiliser Claude Code."
	fi
fi
case "$(command -v claude)" in
	"$HOME/.local/bin/"*)
		if ! grep -qs '\.local/bin' "$HOME/.zprofile" "$HOME/.zshrc" "$HOME/.bash_profile" 2>/dev/null; then
			if ask "Ajouter ~/.local/bin au PATH de ton Terminal (fichier ~/.zprofile) pour pouvoir taper « claude » ?"; then
				printf '\nexport PATH="$HOME/.local/bin:$PATH"\n' >> "$HOME/.zprofile"
			fi
		fi ;;
esac

LOGGED="$(claude auth status 2>/dev/null | json_get 'loggedIn')"
if [ "$LOGGED" != "true" ]; then
	warn "Claude Code n'est pas connecté à ton compte."
	if ask "Te connecter maintenant (ton navigateur va s'ouvrir) ?"; then claude auth login --claudeai
	else warn "Pense à lancer plus tard : claude auth login --claudeai"; fi
fi
[ -n "${ANTHROPIC_API_KEY:-}" ] && warn "ANTHROPIC_API_KEY est définie : Claude Code facturera cette clé API, pas ton abonnement."

# --- 3. Code source ---------------------------------------------------------------
if [ -d "$DIR/.git" ]; then
	say "Mise à jour du code dans $DIR"
	git -C "$DIR" pull --ff-only || die "Mise à jour impossible (modifications locales ?). Règle-le dans $DIR puis relance."
elif [ -e "$DIR" ] && [ -n "$(ls -A "$DIR" 2>/dev/null)" ]; then
	die "Le dossier $DIR existe et n'est pas vide. Choisis un autre dossier avec --dir."
else
	say "Téléchargement du code dans $DIR"
	git clone --depth 1 "$REPO" "$DIR" || die "Le téléchargement a échoué."
fi
chmod +x "$DIR"/scripts/mac/*.sh 2>/dev/null

# --- 4. Installation et compilation ----------------------------------------------
cd "$DIR" || die "Dossier introuvable : $DIR"
if lsof -nP -iTCP:3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
	warn "Un programme écoute déjà sur le port 3000 : si c'est LearningSaas, je l'arrête avant de recompiler."
	"$DIR/scripts/mac/stop.sh"
fi
say "Installation des dépendances (quelques minutes)"
npm ci || die "npm ci a échoué."
say "Préparation des modules"
npm run plugins:setup || die "plugins:setup a échoué."
say "Compilation (quelques minutes)"
npm run build || die "La compilation a échoué."

# --- 4b. Réglages par défaut (n'écrase jamais un choix existant) ----------------------
say "Réglages par défaut : Claude Code activé, lecture de fichiers fermée"
node "$DIR/scripts/seed-settings.mjs"

# --- 5. Accès téléphone (Tailscale), optionnel --------------------------------------
PHONE_URL=""
if [ "$SKIP_PHONE" = 0 ]; then
	TS="$(command -v tailscale || true)"
	[ -z "$TS" ] && [ -x /Applications/Tailscale.app/Contents/MacOS/Tailscale ] && TS=/Applications/Tailscale.app/Contents/MacOS/Tailscale
	if [ -z "$TS" ]; then
		warn "Tailscale n'est pas installé : l'accès depuis ton téléphone est ignoré."
		warn "Pour l'ajouter : installe Tailscale (https://tailscale.com/download), connecte-toi, puis relance ce script."
	else
		INFO="$("$TS" status --json 2>/dev/null)"
		if [ "$(printf '%s' "$INFO" | json_get 'BackendState')" != "Running" ]; then
			warn "Tailscale n'est pas connecté. Ouvre-le, connecte-toi, puis relance ce script pour l'accès téléphone."
		else
			DNS="$(printf '%s' "$INFO" | json_get 'Self.DNSName')"; DNS="${DNS%.}"
			SERVE="$("$TS" serve status 2>&1)"
			PORT="$(printf '%s\n' "$SERVE" | awk -v h="https://$DNS:" 'index($0,h)==1 { split($0,a,":"); p=a[3]; sub(/ .*/,"",p); if ((getline nxt) > 0 && nxt ~ /127\.0\.0\.1:3000/) print p }' | head -1)"
			if [ -z "$PORT" ]; then
				for p in 10000 10001 10002 10003 10004 10005 10006 10007 10008 10009 10010; do
					printf '%s' "$SERVE" | grep -q ":$p " || { PORT="$p"; break; }
				done
				[ -n "$PORT" ] || die "Aucun port libre entre 10000 et 10010 pour Tailscale."
				if ask "Rendre LearningSaas accessible depuis tes appareils Tailscale (tailscale serve, port $PORT) ? Seuls tes appareils connectés y accèdent, mais sans mot de passe."; then
					"$TS" serve --bg "--https=$PORT" http://127.0.0.1:3000 || { warn "tailscale serve a échoué (le HTTPS doit peut-être être activé dans la console Tailscale : suis le lien affiché ci-dessus), puis relance."; PORT=""; }
				else PORT=""; fi
			fi
			[ -n "$PORT" ] && PHONE_URL="https://$DNS:$PORT"
		fi
	fi
fi

# --- 6. Raccourci Bureau ------------------------------------------------------------
if [ "$NO_SHORTCUT" = 0 ] && [ -d "$HOME/Desktop" ]; then
	if ask "Créer un raccourci « LearningSaas » sur le Bureau ?"; then
		printf '#!/bin/bash\n"%s/scripts/mac/start.sh" --open\n' "$DIR" > "$HOME/Desktop/LearningSaas.command"
		chmod +x "$HOME/Desktop/LearningSaas.command"
		say "Raccourci créé : ~/Desktop/LearningSaas.command"
	fi
fi

# --- 7. Fin ---------------------------------------------------------------------------
echo
say "Installation terminée."
echo "    Démarrer : double-clic sur LearningSaas.command (Bureau), ou  $DIR/scripts/mac/start.sh --open"
echo "    Arrêter  : $DIR/scripts/mac/stop.sh"
echo "    Mettre à jour : relance install.sh"
[ -n "$PHONE_URL" ] && echo "    Téléphone (Tailscale activé dessus) : $PHONE_URL"
echo
echo "    Premier lancement : dans LearningSaas, Settings > Providers > External CLI > Claude Code :"
echo "    active-le, clique « Check again », puis choisis un modèle (sonnet)."
[ "$NO_LAUNCH" = 0 ] && "$DIR/scripts/mac/start.sh" --open
exit 0
