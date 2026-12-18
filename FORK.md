# About this fork

This repository is a modified version ("fork") of **LearnHarness** by Amos Blomqvist,
<https://github.com/amosblomqvist/learnharness>, licensed under the
**GNU Affero General Public License v3.0** (see [LICENSE](LICENSE)). The original
copyright notices are kept. This fork is distributed under the same license.

## Changes from upstream (AGPL-3.0 section 5a notice)

Based on upstream commit `61b221dd` (2026-12-16).

- 2026-12-17: phone-sized browsers. The sidebar becomes an overlay drawer below
  768 px (`components/sidebar.tsx`), an explicit viewport is declared
  (`app/layout.tsx`), and form fields use 16 px on small screens so iOS Safari
  does not zoom (`app/globals.css`).
- 2026-12-17: `gateway/` — account gateway (email + password, invitation-only
  signup) placed in front of the app. See `gateway/README.md`.
- 2026-12-17: `scripts/windows/`, `scripts/mac/` and `INSTALLER.md` — one-command install
  for Windows and macOS (checks Git/Node/Claude Code, clones, builds, optional Tailscale
  phone access).
- 2026-12-17: `scripts/seed-settings.mjs` — first-run defaults written by the installers
  (Claude Code enabled with `sonnet`; learner-file access closed until a folder is allowed in
  Settings > Agent > Tools). Never overwrites an existing choice.
- 2026-12-17: removed the Electron desktop shell and its packaging (`electron/` main process, preload and
  window helpers, `electron-builder.yml`, `build/`, release/CI packaging jobs and scripts, the
  `electron`, `electron-builder`, `electron-updater` and `concurrently` dependencies). The ChatGPT/Copilot/Grok
  subscription modules in `electron/` are kept because the web server imports them. Interactive demos now rely on a
  system Chrome (the app's own Electron helper no longer exists).
- 2026-12-17: French interface and language setting. Settings → General → Language (Automatic / English /
  Français) is saved as `general.language`. The app's texts stay in English in the source; a dictionary
  (`components/i18n/fr.ts`, ~1,100 texts plus templates) is applied to what is on screen after hydration
  (`components/i18n/dom-translator.ts`), skipping lesson text, user text, code and drawings. With Français
  chosen, the teacher is also instructed to reply in French (`responseLanguage`). Missing texts can be listed
  with `localStorage.setItem("lh:i18n-debug", "1")` then `__lhI18nMissing()`.
- 2026-12-17: phone review against the web-design-guidelines checklist: full-screen Settings with a
  scrolling section strip, finger-sized targets on touch screens, `touch-action: manipulation`, tap highlight,
  overscroll containment, no auto-focus on touch devices, theme-color from the active theme, smaller titles.
- 2026-12-17: product renamed LearningSaas in every displayed text, document, link and the npm package name;
  links to the original repository, website and chat server were replaced or removed (README, SECURITY,
  CONTRIBUTING rewritten for this repository). Kept on purpose: this file, `LICENSE`, the per-plugin
  `LICENSE`/`THIRD-PARTY.md` files, the `author` field of `package.json`, the git history, internal
  identifiers (`learnharness-plugin-api`, `x-learnharness-*` headers, `lh-`/`LH_` prefixes) and the community
  plugin catalog feed, which is still read from the original project's site.

Work in progress: turning the local app into a hosted service (accounts, per-user
isolation, environment-based configuration). Network users of a hosted deployment
are entitled to this source code under AGPL-3.0 section 13.
