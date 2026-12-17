// Lancer : node --test scripts/seed-settings.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { seed } from "./seed-settings.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "lh-seed-"));
const read = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "settings.json"), "utf8"));

test("installation neuve : crée les défauts (Claude Code + lecture de fichiers fermée)", () => {
	const dir = path.join(tmp(), "data"); // le dossier n'existe pas encore
	const r = seed({ dataDir: dir });
	assert.equal(r.status, "modifié");
	const s = read(dir);
	assert.equal(s.version, 1);
	assert.equal(s.claudeCode.enabled, true);
	for (const k of ["strong", "cheap", "vision"]) assert.deepEqual(s.models[k].model, { provider: "claude-code", id: "sonnet" });
	assert.deepEqual(s.agent.fileAccess, { restricted: true, folders: [] });
});

test("relancer ne change rien", () => {
	const dir = tmp(); seed({ dataDir: dir });
	const before = fs.readFileSync(path.join(dir, "settings.json"), "utf8");
	assert.equal(seed({ dataDir: dir }).status, "inchangé");
	assert.equal(fs.readFileSync(path.join(dir, "settings.json"), "utf8"), before);
});

test("n'écrase jamais un choix existant", () => {
	const dir = tmp();
	fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({
		version: 1, claudeCode: { enabled: false },
		models: { strong: { model: { provider: "anthropic", id: "opus" }, thinkingLevel: "high" } },
		agent: { fileAccess: { restricted: false, folders: [] }, autre: 1 },
		appearance: { theme: "light" },
	}));
	const r = seed({ dataDir: dir });
	const s = read(dir);
	assert.equal(s.claudeCode.enabled, false, "Claude Code désactivé volontairement");
	assert.deepEqual(s.models.strong, { model: { provider: "anthropic", id: "opus" }, thinkingLevel: "high" });
	assert.equal(s.agent.fileAccess.restricted, false, "lecture de fichiers ouverte volontairement");
	assert.equal(s.agent.autre, 1);
	assert.equal(s.appearance.theme, "light");
	assert.deepEqual(s.models.cheap.model, { provider: "claude-code", id: "sonnet" }, "les emplacements manquants sont remplis");
	assert.ok(!r.added.includes("agent.fileAccess"));
});

test("réglages existants sans fileAccess : la lecture de fichiers est fermée", () => {
	const dir = tmp();
	fs.writeFileSync(path.join(dir, "settings.json"), JSON.stringify({ version: 1, claudeCode: { enabled: true } }));
	seed({ dataDir: dir });
	assert.deepEqual(read(dir).agent.fileAccess, { restricted: true, folders: [] });
});

test("fichier illisible : on n'y touche pas", () => {
	const dir = tmp();
	fs.writeFileSync(path.join(dir, "settings.json"), "{ pas du json");
	assert.equal(seed({ dataDir: dir }).status, "illisible");
	assert.equal(fs.readFileSync(path.join(dir, "settings.json"), "utf8"), "{ pas du json");
});

test("--dry n'écrit rien", () => {
	const dir = tmp();
	assert.equal(seed({ dataDir: dir, dry: true }).status, "à modifier");
	assert.equal(fs.existsSync(path.join(dir, "settings.json")), false);
});
