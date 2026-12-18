# Passerelle de comptes (palier 1)

Place un login email + mot de passe devant LearningSaas. Aucune dépendance :
Node 24 (module `node:sqlite` intégré).

```
navigateur ──> passerelle (127.0.0.1:8080) ──> LearningSaas (127.0.0.1:3000)
```

## Lancer

```powershell
node --disable-warning=ExperimentalWarning gateway/server.mjs
```

Variables : `GATEWAY_PORT` (8080), `UPSTREAM` (`http://127.0.0.1:3000`),
`GATEWAY_DB` (`gateway/data/gateway.db`), `COOKIE_SECURE` (`1` force le cookie
Secure ; par défaut il l'est derrière un proxy HTTPS).

## Administrer

```powershell
node --disable-warning=ExperimentalWarning gateway/cli.mjs invite 14 "Marie"   # code à usage unique
node --disable-warning=ExperimentalWarning gateway/cli.mjs users
node --disable-warning=ExperimentalWarning gateway/cli.mjs revoke marie@exemple.fr
```

L'inscription est possible uniquement avec un code d'invitation. Page de
déconnexion : `/_auth/account`.

## Sécurité en place

Mots de passe en scrypt, sessions aléatoires (seul leur hash est stocké), cookie
HttpOnly + SameSite=Lax, limitation des essais, envois de formulaires refusés
depuis un autre site, redirection après connexion limitée aux chemins du site,
cookie de session jamais transmis à LearningSaas.

## Limite du palier 1

Tous les comptes partagent le même LearningSaas en amont, donc les mêmes
données. L'isolation par utilisateur (un conteneur chacun) est le palier 2 :
ne pas ouvrir cette passerelle à des testeurs avant.

## Tests

```powershell
node --disable-warning=ExperimentalWarning --test gateway/gateway.test.mjs
```
