// Comptes : mots de passe (scrypt), invitations à usage unique, sessions.
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 2 ** 15, R = 8, P = 1, KEYLEN = 64, MAXMEM = 128 * 1024 * 1024;
export const SESSION_DAYS = 30;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 200;
const now = () => Date.now();

const scryptAsync = (password, salt) =>
	new Promise((resolve, reject) =>
		scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM }, (err, key) => (err ? reject(err) : resolve(key))));

export const sha256 = (value) => createHash("sha256").update(value).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export async function hashPassword(password) {
	const salt = randomBytes(16);
	const key = await scryptAsync(password, salt);
	return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

// Hash factice : un email inconnu coûte le même temps qu'un mot de passe faux.
let dummyHash;
export async function verifyPassword(password, stored) {
	if (!stored) {
		dummyHash ??= await hashPassword("mot-de-passe-factice");
		stored = dummyHash;
		password = `${password}\0`;
	}
	const parts = stored.split("$");
	if (parts.length !== 6 || parts[0] !== "scrypt") return false;
	const salt = Buffer.from(parts[4], "base64");
	const expected = Buffer.from(parts[5], "base64");
	const actual = await scryptAsync(password, salt);
	return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const normalizeEmail = (email) => String(email ?? "").trim().toLowerCase();
export const validEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export function passwordProblem(password) {
	if (typeof password !== "string" || password.length < PASSWORD_MIN) return `Le mot de passe doit faire au moins ${PASSWORD_MIN} caractères.`;
	if (password.length > PASSWORD_MAX) return `Le mot de passe est trop long (${PASSWORD_MAX} caractères maximum).`;
	return null;
}

/** Crée une invitation à usage unique ; renvoie le code en clair (jamais stocké). */
export function createInvite(db, { days = 14, note = "" } = {}) {
	const code = randomBytes(9).toString("base64url");
	db.prepare("INSERT INTO invites (code_hash, note, created_at, expires_at) VALUES (?, ?, ?, ?)")
		.run(sha256(code), note, now(), now() + days * 86_400_000);
	return code;
}

/** Inscription : le code d'invitation est consommé dans la même transaction que le compte. */
export async function signUp(db, { email, password, code }) {
	const fail = { ok: false, error: "Inscription impossible : code invalide ou expiré, ou email déjà utilisé." };
	email = normalizeEmail(email);
	if (!validEmail(email)) return { ok: false, error: "Adresse email invalide." };
	const problem = passwordProblem(password);
	if (problem) return { ok: false, error: problem };
	const codeHash = sha256(String(code ?? "").trim());
	const passHash = await hashPassword(password);
	db.exec("BEGIN IMMEDIATE");
	try {
		const invite = db.prepare("SELECT code_hash FROM invites WHERE code_hash = ? AND used_by IS NULL AND expires_at > ?").get(codeHash, now());
		if (!invite) { db.exec("ROLLBACK"); return fail; }
		const user = db.prepare("INSERT INTO users (email, pass_hash, created_at) VALUES (?, ?, ?) RETURNING id").get(email, passHash, now());
		db.prepare("UPDATE invites SET used_by = ?, used_at = ? WHERE code_hash = ?").run(user.id, now(), codeHash);
		db.exec("COMMIT");
		return { ok: true, userId: Number(user.id) };
	} catch (error) {
		db.exec("ROLLBACK");
		if (String(error?.message).includes("UNIQUE")) return fail;
		throw error;
	}
}

export async function logIn(db, { email, password }) {
	const row = db.prepare("SELECT id, pass_hash FROM users WHERE email = ?").get(normalizeEmail(email));
	const ok = await verifyPassword(String(password ?? "").slice(0, PASSWORD_MAX), row?.pass_hash);
	return ok && row ? { ok: true, userId: Number(row.id) } : { ok: false };
}

export function createSession(db, userId) {
	const token = newToken();
	db.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
		.run(sha256(token), userId, now(), now() + SESSION_DAYS * 86_400_000);
	return token;
}

export function sessionUser(db, token) {
	if (!token) return null;
	const row = db.prepare(`SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id
		WHERE sessions.token_hash = ? AND sessions.expires_at > ?`).get(sha256(token), now());
	return row ? { id: Number(row.id), email: row.email } : null;
}

export const endSession = (db, token) => { if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256(token)); };
export const purgeExpired = (db) => db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now());

/** Limiteur simple en mémoire : `limit` échecs par fenêtre. */
export function createLimiter({ limit, windowMs }) {
	const hits = new Map();
	const live = (key) => { const e = hits.get(key); return e && e.reset > now() ? e : null; };
	return {
		blocked: (key) => (live(key)?.count ?? 0) >= limit,
		fail: (key) => { const e = live(key); if (e) e.count++; else hits.set(key, { count: 1, reset: now() + windowMs }); },
		clear: (key) => hits.delete(key),
		sweep: () => { for (const [k, e] of hits) if (e.reset <= now()) hits.delete(k); },
	};
}
