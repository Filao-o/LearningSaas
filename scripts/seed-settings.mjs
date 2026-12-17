// Préremplit data/settings.json avec des défauts sûrs pour une installation locale,
// SANS jamais écraser un choix existant : seules les clés absentes sont ajoutées.
//
//   node scripts/seed-settings.mjs [--dry]
//
// Défauts ajoutés s'ils manquent :
//   - Claude Code activé, avec le modèle "sonnet" sur les trois emplacements
//     (fort, économique, vision), pour que le premier lancement fonctionne ;
//   - lecture de fichiers locaux FERMÉE (restricted, aucun dossier autorisé) :
//     l'agent ne lit rien sur l'ordinateur tant que le testeur n'a pas ajouté de
//     dossier dans Settings > Agent > Tools.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const slot = { model: { provider: "claude-code", id: "sonnet" }, thinkingLevel: "medium" };
export const DEFAULTS = {
	version: 1,
	claudeCode: { enabled: true },
	models: { strong: slot, cheap: slot, vision: slot },
	agent: { fileAccess: { restricted: true, folders: [] } },
};

const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** Ajoute à `target` ce qui manque dans `defaults` ; renvoie les chemins ajoutés. */
export function fill(target, defaults, prefix = "") {
	const added = [];
	for (const [key, value] of Object.entries(defaults)) {
		const here = prefix ? `${prefix}.${key}` : key;
		if (target[key] === undefined) { target[key] = structuredClone(value); added.push(here); }
		else if (isPlain(value) && isPlain(target[key])) added.push(...fill(target[key], value, here));
	}
	return added;
}

export function seed({ dataDir, dry = false }) {
	const file = path.join(dataDir, "settings.json");
	let current = {};
	if (fs.existsSync(file)) {
		try { current = JSON.parse(fs.readFileSync(file, "utf8")); }
		catch { return { status: "illisible", file, added: [] }; } // on ne touche jamais à un fichier qu'on ne comprend pas
		if (!isPlain(current)) return { status: "illisible", file, added: [] };
	}
	const added = fill(current, DEFAULTS);
	if (added.length === 0) return { status: "inchangé", file, added };
	if (!dry) {
		fs.mkdirSync(dataDir, { recursive: true });
		const tmp = `${file}.${process.pid}.tmp`;
		fs.writeFileSync(tmp, JSON.stringify(current, null, "\t") + "\n");
		fs.renameSync(tmp, file);
	}
	return { status: dry ? "à modifier" : "modifié", file, added };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
	const dataDir = process.env.LH_DATA_DIR ? path.resolve(process.env.LH_DATA_DIR) : path.join(root, "data");
	const result = seed({ dataDir, dry: process.argv.includes("--dry") });
	if (result.status === "illisible") console.log(`Réglages : ${result.file} est illisible, je n'y touche pas.`);
	else if (result.status === "inchangé") console.log("Réglages : rien à ajouter.");
	else console.log(`Réglages ${result.status} (${result.added.join(", ")}).`);
}
