// Lancer : node --test gateway/
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createGateway, safeNext } from "./server.mjs";
import * as auth from "./auth.mjs";

const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const close = (server) => new Promise((resolve) => { server.closeAllConnections?.(); server.close(resolve); });

async function setup() {
	const seen = [];
	const upstream = http.createServer((req, res) => {
		seen.push({ url: req.url, headers: req.headers });
		if (req.url === "/redirect") { res.writeHead(307, { Location: `http://${req.headers.host}/chat/new` }); return res.end(); }
		if (req.url === "/stream") {
			res.writeHead(200, { "Content-Type": "text/event-stream" });
			res.write("data: un\n\n");
			return setTimeout(() => { res.write("data: deux\n\n"); res.end(); }, 30);
		}
		res.writeHead(200, { "Content-Type": "text/plain" });
		res.end("amont ok");
	});
	const upPort = await listen(upstream);
	const { server, db } = createGateway({ dbPath: ":memory:", upstream: `http://127.0.0.1:${upPort}`, secureCookie: false });
	const port = await listen(server);
	const base = `http://127.0.0.1:${port}`;
	const post = (path, fields, headers = {}) => fetch(base + path, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams(fields) });
	const cookieOf = (res) => (res.headers.get("set-cookie") ?? "").split(";")[0];
	return { base, db, seen, upPort, post, cookieOf, stop: async () => { await close(server); await close(upstream); } };
}

test("mot de passe : bon, mauvais, inconnu", async () => {
	const stored = await auth.hashPassword("un-mot-de-passe-solide");
	assert.equal(await auth.verifyPassword("un-mot-de-passe-solide", stored), true);
	assert.equal(await auth.verifyPassword("autre-chose-123", stored), false);
	assert.equal(await auth.verifyPassword("peu importe", undefined), false);
	assert.ok(!stored.includes("un-mot-de-passe-solide"));
});

test("inscription : invitation à usage unique, expirée, email doublon, mot de passe court", async () => {
	const t = await setup();
	try {
		const code = auth.createInvite(t.db);
		assert.equal((await t.post("/_auth/signup", { code, email: "a@exemple.fr", password: "court" })).status, 400);
		const ok = await t.post("/_auth/signup", { code, email: "A@Exemple.fr", password: "mot-de-passe-long" });
		assert.equal(ok.status, 303);
		assert.match(t.cookieOf(ok), /^lh_session=.+/);
		assert.match(ok.headers.get("set-cookie"), /HttpOnly/);
		assert.match(ok.headers.get("set-cookie"), /SameSite=Lax/);
		assert.equal((await t.post("/_auth/signup", { code, email: "b@exemple.fr", password: "mot-de-passe-long" })).status, 400, "code déjà utilisé");
		const code2 = auth.createInvite(t.db);
		assert.equal((await t.post("/_auth/signup", { code: code2, email: "a@exemple.fr", password: "mot-de-passe-long" })).status, 400, "email déjà pris");
		assert.equal(t.db.prepare("SELECT used_by FROM invites WHERE code_hash = ?").get(auth.sha256(code2)).used_by, null, "le code n'est pas consommé par un échec");
		const expired = auth.createInvite(t.db, { days: -1 });
		assert.equal((await t.post("/_auth/signup", { code: expired, email: "c@exemple.fr", password: "mot-de-passe-long" })).status, 400);
		assert.equal((await t.post("/_auth/signup", { code: "inventé", email: "d@exemple.fr", password: "mot-de-passe-long" })).status, 400);
		assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM users").get().n, 1);
	} finally { await t.stop(); }
});

test("sans session : page → connexion, API → 401, rien n'atteint l'amont", async () => {
	const t = await setup();
	try {
		const page = await fetch(t.base + "/chat/new?x=1", { redirect: "manual", headers: { Accept: "text/html" } });
		assert.equal(page.status, 303);
		assert.equal(page.headers.get("location"), "/_auth/login?next=%2Fchat%2Fnew%3Fx%3D1");
		const api = await fetch(t.base + "/api/settings", { headers: { Accept: "application/json" } });
		assert.equal(api.status, 401);
		const fake = await fetch(t.base + "/api/settings", { headers: { Cookie: "lh_session=invalide" } });
		assert.equal(fake.status, 401);
		assert.equal(t.seen.length, 0);
	} finally { await t.stop(); }
});

test("avec session : relais vers l'amont, cookie de session retiré, Host/Origin/Location réécrits", async () => {
	const t = await setup();
	try {
		const code = auth.createInvite(t.db);
		const cookie = t.cookieOf(await t.post("/_auth/signup", { code, email: "a@exemple.fr", password: "mot-de-passe-long" }));
		const res = await fetch(t.base + "/page", { headers: { Cookie: `${cookie}; autre=1`, Origin: t.base, "X-Forwarded-For": "6.6.6.6" } });
		assert.equal(await res.text(), "amont ok");
		const got = t.seen.at(-1);
		assert.equal(got.headers.cookie, "autre=1");
		assert.equal(got.headers.host, `127.0.0.1:${t.upPort}`);
		assert.equal(got.headers.origin, `http://127.0.0.1:${t.upPort}`);
		assert.equal(got.headers["x-forwarded-for"], undefined);
		const redirect = await fetch(t.base + "/redirect", { redirect: "manual", headers: { Cookie: cookie } });
		assert.equal(redirect.status, 307);
		assert.equal(redirect.headers.get("location"), "/chat/new");
	} finally { await t.stop(); }
});

test("flux continu (SSE) relayé par morceaux", async () => {
	const t = await setup();
	try {
		const cookie = t.cookieOf(await t.post("/_auth/signup", { code: auth.createInvite(t.db), email: "a@exemple.fr", password: "mot-de-passe-long" }));
		const res = await fetch(t.base + "/stream", { headers: { Cookie: cookie } });
		const reader = res.body.getReader();
		const first = new TextDecoder().decode((await reader.read()).value);
		assert.equal(first, "data: un\n\n");
		let rest = "";
		for (;;) { const { done, value } = await reader.read(); if (done) break; rest += new TextDecoder().decode(value); }
		assert.equal(rest, "data: deux\n\n");
	} finally { await t.stop(); }
});

test("connexion : message générique, blocage après 5 échecs, déconnexion", async () => {
	const t = await setup();
	try {
		const cookieSignup = t.cookieOf(await t.post("/_auth/signup", { code: auth.createInvite(t.db), email: "a@exemple.fr", password: "mot-de-passe-long" }));
		const unknown = await t.post("/_auth/login", { email: "inconnu@exemple.fr", password: "xxxxxxxxxxxx" });
		const wrong = await t.post("/_auth/login", { email: "a@exemple.fr", password: "mauvais-mot-de-passe" });
		assert.equal(unknown.status, 401);
		assert.equal(wrong.status, 401);
		assert.equal((await unknown.text()).includes("Email ou mot de passe incorrect"), true);
		assert.equal((await wrong.text()).includes("Email ou mot de passe incorrect"), true);
		for (let i = 0; i < 4; i++) assert.equal((await t.post("/_auth/login", { email: "a@exemple.fr", password: "mauvais-mot-de-passe" })).status, 401); // échecs 2 à 5 : encore autorisés
		assert.equal((await t.post("/_auth/login", { email: "a@exemple.fr", password: "mauvais-mot-de-passe" })).status, 429);
		assert.equal((await t.post("/_auth/login", { email: "a@exemple.fr", password: "mot-de-passe-long" })).status, 429, "même le bon mot de passe est refusé pendant le blocage");

		const out = await t.post("/_auth/logout", {}, { Cookie: cookieSignup });
		assert.equal(out.status, 303);
		assert.equal((await fetch(t.base + "/api/x", { headers: { Cookie: cookieSignup } })).status, 401, "la session est invalidée côté serveur");
	} finally { await t.stop(); }
});

test("connexion réussie : redirection vers next, jamais vers un autre site", async () => {
	const t = await setup();
	try {
		await t.post("/_auth/signup", { code: auth.createInvite(t.db), email: "a@exemple.fr", password: "mot-de-passe-long" });
		const res = await t.post("/_auth/login", { email: "a@exemple.fr", password: "mot-de-passe-long", next: "//evil.example/x" });
		assert.equal(res.status, 303);
		assert.equal(res.headers.get("location"), "/");
		const res2 = await t.post("/_auth/login", { email: "a@exemple.fr", password: "mot-de-passe-long", next: "/chat/abc" });
		assert.equal(res2.headers.get("location"), "/chat/abc");
	} finally { await t.stop(); }
});

test("safeNext", () => {
	for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "evil", "/_auth/login", "", undefined]) assert.equal(safeNext(bad), "/", String(bad));
	assert.equal(safeNext("/chat/new?a=1"), "/chat/new?a=1");
});

test("envoi depuis un autre site refusé", async () => {
	const t = await setup();
	try {
		const code = auth.createInvite(t.db);
		const crossOrigin = await t.post("/_auth/signup", { code, email: "a@exemple.fr", password: "mot-de-passe-long" }, { Origin: "https://evil.example" });
		assert.equal(crossOrigin.status, 403);
		const crossSite = await t.post("/_auth/signup", { code, email: "a@exemple.fr", password: "mot-de-passe-long" }, { "Sec-Fetch-Site": "cross-site" });
		assert.equal(crossSite.status, 403);
		assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM users").get().n, 0);
	} finally { await t.stop(); }
});

test("amont éteint : 502 propre", async () => {
	const t = await setup();
	try {
		const cookie = t.cookieOf(await t.post("/_auth/signup", { code: auth.createInvite(t.db), email: "a@exemple.fr", password: "mot-de-passe-long" }));
		await new Promise((r) => setTimeout(r, 10));
		const dead = createGateway({ dbPath: ":memory:", upstream: "http://127.0.0.1:1", secureCookie: false });
		const port = await listen(dead.server);
		const code = auth.createInvite(dead.db);
		const signup = await fetch(`http://127.0.0.1:${port}/_auth/signup`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, email: "z@exemple.fr", password: "mot-de-passe-long" }) });
		const res = await fetch(`http://127.0.0.1:${port}/`, { headers: { Cookie: (signup.headers.get("set-cookie") ?? "").split(";")[0] } });
		assert.equal(res.status, 502);
		await close(dead.server);
		void cookie;
	} finally { await t.stop(); }
});
