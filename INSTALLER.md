# Installer LearningSaas sur ton ordinateur (Windows ou Mac)

Tout tourne **chez toi**, avec **ton propre Claude Code**. Aucun serveur, aucun compte
à créer : tes leçons restent dans le dossier d'installation, et seul ton Claude Code
parle à Anthropic, avec ton abonnement.

**Il te faut** : Windows 10/11 ou macOS, un abonnement Claude (Pro ou Max) à toi, environ
2 Go de disque et une dizaine de minutes.

## Installation sur Windows

Ouvre **PowerShell** (menu Démarrer, tape « PowerShell »), puis colle ces lignes :

```powershell
$d = "$env:TEMP\lh-install"; New-Item -ItemType Directory -Force $d | Out-Null
Invoke-WebRequest https://raw.githubusercontent.com/Filao-o/LearningSaas/main/scripts/windows/install.ps1 -OutFile "$d\install.ps1"
notepad "$d\install.ps1"
```

Le Bloc-notes s'ouvre : **lis le script** avant de l'exécuter (c'est une bonne habitude
avec tout script téléchargé). Ferme-le, puis lance :

```powershell
powershell -ExecutionPolicy Bypass -File "$env:TEMP\lh-install\install.ps1"
```

Le script te **demande avant chaque installation** (Git, Node.js, Claude Code, Tailscale,
raccourci). Il :

1. vérifie Git, Node.js et Claude Code, et propose de les installer s'ils manquent ;
2. te connecte à ton compte Claude si ce n'est pas fait (ton navigateur s'ouvre) ;
3. télécharge LearningSaas dans `C:\Users\<toi>\LearningSaas` et le compile ;
4. (facultatif) le rend accessible depuis ton téléphone, voir plus bas ;
5. (facultatif) crée un raccourci **LearningSaas** sur ton Bureau.

## Installation sur Mac

Ouvre **Terminal** (Cmd + Espace, tape « Terminal »), puis colle ces lignes :

```bash
d="$(mktemp -d)"
curl -fsSL https://raw.githubusercontent.com/Filao-o/LearningSaas/main/scripts/mac/install.sh -o "$d/install.sh"
open -e "$d/install.sh"
```

TextEdit s'ouvre : **lis le script** avant de l'exécuter. Ferme-le, puis lance :

```bash
bash "$d/install.sh"
```

Il fait la même chose que sur Windows et **demande avant chaque installation** : outils
Apple (qui fournissent Git), Node.js (via Homebrew s'il est installé, sinon télécharge la
version LTS sur <https://nodejs.org>), Claude Code (installé dans `~/.local`, sans droits
administrateur), connexion à ton compte Claude, téléchargement dans `~/LearningSaas`,
accès téléphone facultatif et raccourci **LearningSaas.command** sur ton Bureau
(double-clic pour démarrer).

> Les scripts Mac n'ont pas encore été essayés sur un vrai Mac. Si une étape échoue,
> copie le message d'erreur et envoie-le-nous.

## Premier lancement

Dans LearningSaas : **Settings → Providers → External CLI → Claude Code**. Active-le,
clique sur **Check again**, puis choisis un modèle (`sonnet` pour commencer).
Demande ensuite au tuteur de t'enseigner en français.

## Utiliser sur ton téléphone

LearningSaas n'a pas d'application mobile : on l'ouvre dans le navigateur du téléphone,
par **Tailscale** (un réseau privé gratuit entre tes appareils).

1. Installe Tailscale sur l'ordinateur et sur le téléphone, avec le même compte.
2. Relance `install.ps1` (Windows) ou `install.sh` (Mac) : il propose d'activer l'accès téléphone et affiche une adresse
   du type `https://mon-pc.xxxx.ts.net:10000`.
3. Ouvre cette adresse dans Safari ou Chrome, Tailscale activé. Le port se tape avec
   deux-points (`:10000`), pas une barre oblique.

**À savoir** : il n'y a pas de mot de passe. Toute personne dont l'appareil est sur **ton**
réseau Tailscale peut ouvrir l'application et lire tes leçons : ne partage pas ton réseau.
N'utilise jamais `tailscale funnel`, qui la rendrait publique. L'ordinateur doit rester allumé.

## Au quotidien

| Action | Windows | Mac |
| --- | --- | --- |
| Démarrer | raccourci du Bureau, ou `scripts\windows\start.ps1 -Open` | `LearningSaas.command` sur le Bureau, ou `scripts/mac/start.sh --open` |
| Arrêter | `scripts\windows\stop.ps1` | `scripts/mac/stop.sh` |
| Mettre à jour | relancer `install.ps1` | relancer `install.sh` |
| Couper l'accès téléphone | `tailscale serve status`, puis `tailscale serve --https=<port> off` | idem |

## Lancer au démarrage (Windows)

`scripts\windows\shortcuts.ps1 -Startup` crée l'icône du Bureau et lance l'application à l'ouverture de ta session.
`scripts\windows\shortcuts.ps1 -NoStartup` désactive ce lancement.

## Si l'application affiche « not signed in »

Reconnecte Claude Code (`claude auth login --claudeai`), surtout après l'avoir mis à jour ou réinstallé,
puis redémarre l'application. Sur Mac, clique sur « Toujours autoriser » si le trousseau le demande.

## Bon à savoir

- **Ton abonnement** : si la variable `ANTHROPIC_API_KEY` est définie sur ton ordinateur, Claude
  Code facture cette clé API à la place de ton abonnement. Le script te prévient.
- **Confidentialité** : ce que tu écris et les fichiers que le tuteur lit sont envoyés au
  modèle par ton Claude Code. L'agent peut lire largement les fichiers de ton compte
  (Windows ou Mac) : ne lui demande pas de travailler sur des dossiers sensibles.
- **Langue** : l'interface suit la langue de ton navigateur. Pour la changer : Réglages → Général → Langue
  (Automatique, English, Français). Avec Français, le tuteur te répond aussi en français.
- **Démos interactives** : elles ont besoin de Google Chrome installé sur l'ordinateur. Sans lui, le
  tuteur ne peut pas les vérifier et n'en propose pas.
- **Test** : c'est une version d'essai, des écrans peuvent mal s'afficher sur téléphone.
  Dis-nous lesquels.
- **Licence** : AGPL-3.0, voir `LICENSE` et `FORK.md`. Fork de LearningSaas
  (<https://github.com/Filao-o/LearningSaas>).
