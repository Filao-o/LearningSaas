// Administration de la passerelle :
//   node gateway/cli.mjs invite [jours] [note]   crée un code d'invitation à usage unique
//   node gateway/cli.mjs users                    liste les comptes
//   node gateway/cli.mjs revoke <email>           supprime un compte et ses sessions
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openDb } from "./db.mjs";
import { createInvite, normalizeEmail } from "./auth.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const db = openDb(process.env.GATEWAY_DB ?? path.join(root, "data", "gateway.db"));
const [cmd, ...args] = process.argv.slice(2);

if (cmd === "invite") {
	const days = Number(args[0] ?? 14);
	if (!Number.isFinite(days) || days <= 0) { console.error("Durée invalide."); process.exit(1); }
	const code = createInvite(db, { days, note: args.slice(1).join(" ") });
	console.log(`Code d'invitation (valable ${days} jours, usage unique) : ${code}`);
} else if (cmd === "users") {
	for (const u of db.prepare("SELECT email, created_at FROM users ORDER BY id").all()) console.log(`${u.email}\t${new Date(Number(u.created_at)).toISOString()}`);
} else if (cmd === "revoke") {
	const email = normalizeEmail(args[0]);
	const result = db.prepare("DELETE FROM users WHERE email = ?").run(email);
	console.log(result.changes ? `Compte ${email} supprimé.` : "Aucun compte avec cet email.");
} else {
	console.error("Usage : invite [jours] [note] | users | revoke <email>");
	process.exit(1);
}
db.close();
