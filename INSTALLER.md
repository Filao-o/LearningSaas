# Installer LearnHarness sur ton PC (Windows)

Tout tourne **chez toi**, avec **ton propre Claude Code**. Aucun serveur, aucun compte
à créer : tes leçons restent dans le dossier d'installation, et seul ton Claude Code
parle à Anthropic, avec ton abonnement.

**Il te faut** : Windows 10 ou 11, un abonnement Claude (Pro ou Max) à toi, environ
2 Go de disque et une dizaine de minutes.

## Installation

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
3. télécharge LearnHarness dans `C:\Users\<toi>\LearningSaas` et le compile ;
4. (facultatif) le rend accessible depuis ton téléphone, voir plus bas ;
5. (facultatif) crée un raccourci **LearnHarness** sur ton Bureau.

## Premier lancement

Dans LearnHarness : **Settings → Providers → External CLI → Claude Code**. Active-le,
clique sur **Check again**, puis choisis un modèle (`sonnet` pour commencer).
Demande ensuite au tuteur de t'enseigner en français.

## Utiliser sur ton téléphone

LearnHarness n'a pas d'application mobile : on l'ouvre dans le navigateur du téléphone,
par **Tailscale** (un réseau privé gratuit entre tes appareils).

1. Installe Tailscale sur le PC et sur le téléphone, avec le même compte.
2. Relance `install.ps1` : il propose d'activer l'accès téléphone et affiche une adresse
   du type `https://mon-pc.xxxx.ts.net:10000`.
3. Ouvre cette adresse dans Safari ou Chrome, Tailscale activé. Le port se tape avec
   deux-points (`:10000`), pas une barre oblique.

**À savoir** : il n'y a pas de mot de passe. Toute personne dont l'appareil est sur **ton**
réseau Tailscale peut ouvrir l'application et lire tes leçons : ne partage pas ton réseau.
N'utilise jamais `tailscale funnel`, qui la rendrait publique. Le PC doit rester allumé.

## Au quotidien

| Action | Comment |
| --- | --- |
| Démarrer | raccourci du Bureau, ou `scripts\windows\start.ps1 -Open` |
| Arrêter | `scripts\windows\stop.ps1` |
| Mettre à jour | relancer `install.ps1` |
| Couper l'accès téléphone | `tailscale serve status`, puis `tailscale serve --https=<port> off` |

## Bon à savoir

- **Ton abonnement** : si la variable `ANTHROPIC_API_KEY` est définie sur ton PC, Claude
  Code facture cette clé API à la place de ton abonnement. Le script te prévient.
- **Confidentialité** : ce que tu écris et les fichiers que le tuteur lit sont envoyés au
  modèle par ton Claude Code. L'agent peut lire largement les fichiers de ton compte
  Windows : ne lui demande pas de travailler sur des dossiers sensibles.
- **Test** : c'est une version d'essai, des écrans peuvent mal s'afficher sur téléphone.
  Dis-nous lesquels.
- **Licence** : AGPL-3.0, voir `LICENSE` et `FORK.md`. Fork de LearnHarness
  (<https://github.com/amosblomqvist/learnharness>).
