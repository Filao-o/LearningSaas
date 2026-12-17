// Pages HTML de la passerelle (français, lisibles sur téléphone).
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const shell = (title, body) => `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;background:#141414;color:#e6e6e6;font:16px/1.5 system-ui,sans-serif}
main{width:100%;max-width:380px}
h1{font-size:20px;margin:0 0 20px}
label{display:block;margin:14px 0 6px;color:#8d8d8d;font-size:13px}
input{width:100%;padding:12px;border:1px solid #434343;border-radius:8px;background:#1c1c1c;color:inherit;font:inherit}
input:focus{border-color:#8d8d8d;outline:none}
button{width:100%;margin-top:20px;padding:12px;border:0;border-radius:8px;background:#e6e6e6;color:#141414;font:inherit;font-weight:600;cursor:pointer}
button.secondary{background:#2a2a2a;color:#e6e6e6}
.err{margin:0 0 16px;padding:10px 12px;border:1px solid #7f1d1d;border-radius:8px;background:#2a1717;color:#fca5a5;font-size:14px}
.ok{margin:0 0 16px;padding:10px 12px;border:1px solid #14532d;border-radius:8px;background:#14231a;color:#86efac;font-size:14px}
p.alt{margin-top:20px;color:#8d8d8d;font-size:14px;text-align:center}
a{color:#e6e6e6}
</style></head><body><main>${body}</main></body></html>`;

const flash = (error) => (error ? `<p class="err" role="alert">${esc(error)}</p>` : "");
const nextField = (next) => (next ? `<input type="hidden" name="next" value="${esc(next)}">` : "");

export const loginPage = ({ error, next, email } = {}) => shell("Connexion", `
<h1>Connexion</h1>${flash(error)}
<form method="post" action="/_auth/login">${nextField(next)}
<label for="email">Email</label>
<input id="email" name="email" type="email" autocomplete="username" required value="${esc(email)}">
<label for="password">Mot de passe</label>
<input id="password" name="password" type="password" autocomplete="current-password" required>
<button type="submit">Se connecter</button></form>
<p class="alt">Pas encore de compte ? <a href="/_auth/signup">S'inscrire avec un code d'invitation</a></p>`);

export const signupPage = ({ error, email, code } = {}) => shell("Inscription", `
<h1>Créer un compte</h1>${flash(error)}
<form method="post" action="/_auth/signup">
<label for="code">Code d'invitation</label>
<input id="code" name="code" type="text" autocomplete="off" autocapitalize="off" required value="${esc(code)}">
<label for="email">Email</label>
<input id="email" name="email" type="email" autocomplete="username" required value="${esc(email)}">
<label for="password">Mot de passe (10 caractères minimum)</label>
<input id="password" name="password" type="password" autocomplete="new-password" minlength="10" required>
<button type="submit">Créer mon compte</button></form>
<p class="alt"><a href="/_auth/login">J'ai déjà un compte</a></p>`);

export const accountPage = ({ email }) => shell("Mon compte", `
<h1>Mon compte</h1><p class="ok">Connecté : ${esc(email)}</p>
<form method="get" action="/"><button type="submit">Retour à l'application</button></form>
<form method="post" action="/_auth/logout"><button class="secondary" type="submit">Se déconnecter</button></form>`);

export const messagePage = (title, text) => shell(title, `<h1>${esc(title)}</h1><p>${esc(text)}</p>`);
