// Passerelle de comptes : connexion/inscription, puis relais vers LearnHarness.
// Palier 1 : un seul LearnHarness en amont (UPSTREAM). Le palier 2 remplace
// upstreamFor() par « un conteneur par utilisateur ».
import http from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { openDb } from "./db.mjs";
import * as auth from "./auth.mjs";
import { accountPage, loginPage, messagePage, signupPage } from "./pages.mjs";

const COOKIE = "lh_session";
const MAX_FORM = 8 * 1024;
const HOP = ["connection", "keep-alive", "proxy-connection", "transfer-encoding", "upgrade", "te", "trailer"];

const parseCookies = (header = "") => Object.fromEntries(header.split(";").map((c) => c.trim()).filter(Boolean).map((c) => { const i = c.indexOf("="); return [c.slice(0, i), c.slice(i + 1)]; }));

/** Seuls les chemins relatifs de l'application sont acceptés comme destination après connexion. */
export function safeNext(value) {
	const next = String(value ?? "");
	return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") && !next.startsWith("/_auth") ? next : "/";
}

function readForm(req) {
	return new Promise((resolve, reject) => {
		let size = 0; const chunks = [];
		req.on("data", (c) => { size += c.length; if (size > MAX_FORM) { reject(new Error("trop gros")); req.destroy(); } else chunks.push(c); });
		req.on("end", () => resolve(Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString("utf8")))));
		req.on("error", reject);
	});
}

export function createGateway({ dbPath, upstream, trustProxy = true, secureCookie } = {}) {
	const db = openDb(dbPath);
	const target = new URL(upstream);
	const agent = new http.Agent({ keepAlive: true });
	const loginLimiter = auth.createLimiter({ limit: 5, windowMs: 15 * 60_000 });
	const ipLimiter = auth.createLimiter({ limit: 30, windowMs: 15 * 60_000 });
	const signupLimiter = auth.createLimiter({ limit: 10, windowMs: 60 * 60_000 });
	const timer = setInterval(() => { loginLimiter.sweep(); ipLimiter.sweep(); signupLimiter.sweep(); auth.purgeExpired(db); }, 10 * 60_000);
	timer.unref();

	const upstreamFor = (_user) => target; // palier 2 : le conteneur de cet utilisateur

	const clientIp = (req) => {
		const remote = req.socket.remoteAddress ?? "";
		const loopback = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
		const forwarded = trustProxy && loopback ? String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() : "";
		return forwarded || remote;
	};
	const isHttps = (req) => secureCookie ?? String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";

	const html = (res, status, body, headers = {}) => {
		res.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin", ...headers });
		res.end(body);
	};
	const redirect = (res, location, headers = {}) => { res.writeHead(303, { Location: location, "Cache-Control": "no-store", ...headers }); res.end(); };
	const cookieHeader = (req, token, maxAge) =>
		`${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? "; Secure" : ""}`;

	/** Les formulaires d'authentification n'acceptent que les envois depuis ce même site. */
	const sameOrigin = (req) => {
		if (req.headers["sec-fetch-site"] && !["same-origin", "none"].includes(req.headers["sec-fetch-site"])) return false;
		const origin = req.headers.origin;
		if (!origin) return true;
		try { return new URL(origin).host === req.headers.host; } catch { return false; }
	};

	async function handleAuth(req, res, url, user) {
		const route = url.pathname.slice("/_auth".length) || "/";
		const method = req.method;
		if (route === "/health" && method === "GET") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("ok"); }
		if (route === "/login" && method === "GET") return user ? redirect(res, safeNext(url.searchParams.get("next"))) : html(res, 200, loginPage({ next: url.searchParams.get("next") }));
		if (route === "/signup" && method === "GET") return html(res, 200, signupPage({ code: url.searchParams.get("code") ?? "" }));
		if (route === "/account" && method === "GET") return user ? html(res, 200, accountPage(user)) : redirect(res, "/_auth/login");
		if (method !== "POST") return html(res, 404, messagePage("Introuvable", "Cette page n'existe pas."));
		if (!sameOrigin(req)) return html(res, 403, messagePage("Refusé", "Requête venant d'un autre site."));
		let form;
		try { form = await readForm(req); } catch { return html(res, 413, messagePage("Refusé", "Formulaire trop volumineux.")); }
		const ip = clientIp(req);

		if (route === "/login") {
			const email = auth.normalizeEmail(form.email);
			const keys = [`ip:${ip}`, `em:${email}`];
			if (keys.some((k) => (k.startsWith("ip:") ? ipLimiter : loginLimiter).blocked(k)))
				return html(res, 429, loginPage({ error: "Trop de tentatives. Réessaie dans 15 minutes.", next: form.next, email }), { "Retry-After": "900" });
			const result = await auth.logIn(db, { email, password: form.password });
			if (!result.ok) {
				ipLimiter.fail(keys[0]); loginLimiter.fail(keys[1]);
				return html(res, 401, loginPage({ error: "Email ou mot de passe incorrect.", next: form.next, email }));
			}
			loginLimiter.clear(keys[1]);
			const token = auth.createSession(db, result.userId);
			return redirect(res, safeNext(form.next), { "Set-Cookie": cookieHeader(req, token, auth.SESSION_DAYS * 86_400) });
		}
		if (route === "/signup") {
			const key = `ip:${ip}`;
			if (signupLimiter.blocked(key)) return html(res, 429, signupPage({ error: "Trop de tentatives. Réessaie plus tard." }), { "Retry-After": "3600" });
			const result = await auth.signUp(db, { email: form.email, password: form.password, code: form.code });
			if (!result.ok) { signupLimiter.fail(key); return html(res, 400, signupPage({ error: result.error, email: form.email, code: form.code })); }
			const token = auth.createSession(db, result.userId);
			return redirect(res, "/", { "Set-Cookie": cookieHeader(req, token, auth.SESSION_DAYS * 86_400) });
		}
		if (route === "/logout") {
			auth.endSession(db, parseCookies(req.headers.cookie)[COOKIE]);
			return redirect(res, "/_auth/login", { "Set-Cookie": cookieHeader(req, "", 0) });
		}
		return html(res, 404, messagePage("Introuvable", "Cette page n'existe pas."));
	}

	function proxy(req, res, user) {
		const dest = upstreamFor(user);
		const headers = { ...req.headers };
		for (const h of HOP) delete headers[h];
		for (const h of Object.keys(headers)) if (h.startsWith("x-forwarded-") || h.startsWith("tailscale-")) delete headers[h];
		// Le cookie de session de la passerelle ne va jamais en amont.
		const rest = (req.headers.cookie ?? "").split(";").map((c) => c.trim()).filter((c) => c && !c.startsWith(`${COOKIE}=`));
		if (rest.length) headers.cookie = rest.join("; "); else delete headers.cookie;
		// LearnHarness vérifie que Host et Origin concordent : on les réécrit pour l'amont.
		headers.host = dest.host;
		if (headers.origin) headers.origin = dest.origin;
		if (headers.referer) { try { const r = new URL(headers.referer); headers.referer = dest.origin + r.pathname + r.search; } catch { delete headers.referer; } }
		const upReq = http.request({ hostname: dest.hostname, port: dest.port, path: req.url, method: req.method, headers, agent }, (upRes) => {
			const out = { ...upRes.headers };
			for (const h of HOP) delete out[h];
			if (typeof out.location === "string" && out.location.startsWith(dest.origin)) out.location = out.location.slice(dest.origin.length) || "/";
			res.writeHead(upRes.statusCode ?? 502, out);
			upRes.pipe(res);
			upRes.on("error", () => res.destroy());
		});
		upReq.on("error", () => { if (!res.headersSent) html(res, 502, messagePage("Service indisponible", "LearnHarness ne répond pas pour le moment.")); else res.destroy(); });
		res.on("close", () => upReq.destroy());
		req.pipe(upReq);
	}

	const server = http.createServer(async (req, res) => {
		try {
			const url = new URL(req.url ?? "/", "http://gateway.local");
			const user = auth.sessionUser(db, parseCookies(req.headers.cookie)[COOKIE]);
			if (url.pathname === "/_auth" || url.pathname.startsWith("/_auth/")) return await handleAuth(req, res, url, user);
			if (!user) {
				const wantsPage = req.method === "GET" && String(req.headers.accept ?? "").includes("text/html");
				if (wantsPage) return redirect(res, `/_auth/login?next=${encodeURIComponent(req.url ?? "/")}`);
				res.writeHead(401, { "Content-Type": "application/json", "Cache-Control": "no-store" });
				return res.end(JSON.stringify({ error: "Non connecté." }));
			}
			proxy(req, res, user);
		} catch (error) {
			console.error("[gateway]", error);
			if (!res.headersSent) html(res, 500, messagePage("Erreur", "Une erreur est survenue."));
			else res.destroy();
		}
	});
	server.on("upgrade", (_req, socket) => socket.destroy()); // aucun WebSocket n'est relayé
	server.on("close", () => { clearInterval(timer); agent.destroy(); db.close(); });
	return { server, db };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const root = path.dirname(fileURLToPath(import.meta.url));
	const port = Number(process.env.GATEWAY_PORT ?? 8080);
	const { server } = createGateway({
		dbPath: process.env.GATEWAY_DB ?? path.join(root, "data", "gateway.db"),
		upstream: process.env.UPSTREAM ?? "http://127.0.0.1:3000",
		secureCookie: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "1" : undefined,
	});
	server.listen(port, "127.0.0.1", () => console.log(`[gateway] http://127.0.0.1:${port} -> ${process.env.UPSTREAM ?? "http://127.0.0.1:3000"}`));
}
