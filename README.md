# LearningSaas

Un tuteur IA qui t'apprend un sujet pas à pas : il évalue d'abord ce que tu sais, bâtit un plan,
enseigne en vérifiant ta compréhension à chaque étape, puis te fait pratiquer avec des problèmes
variés. Ce que tu apprends s'accumule dans un graphe de connaissances, d'une session à l'autre.

- **Cours** : sondage de ton niveau, plan, explications et questions, une étape de raisonnement à la fois.
- **Entraînement** : problèmes adaptés à ton raisonnement, avec indices.
- **Graphe de connaissances** : propositions et chaînes de raisonnement, importables depuis tes notes et PDF.
- **Cartes mémoire**, **questions de code**, **zone de dessin**, **notes de session** (plugins intégrés).

L'application tourne sur ton ordinateur et utilise ton propre Claude Code (ou tes clés API). Elle est
disponible en français et en anglais, et utilisable depuis un téléphone par Tailscale.

## Installer

Voir **[INSTALLER.md](INSTALLER.md)** : une commande pour Windows, une pour Mac.

## Développer

```bash
npm ci
npm run plugins:setup
npm run dev        # http://localhost:3000
```

La documentation est dans [docs/](docs/README.md). Les modifications par rapport au projet
dont ce dépôt est issu sont listées dans [FORK.md](FORK.md).

## Sécurité

Voir [SECURITY.md](SECURITY.md).

## Licence

[AGPL-3.0](LICENSE)
