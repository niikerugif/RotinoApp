// Servidor do Rotino: login por e-mail e senha, login com Google e salvamento dos dados.
// Sem dependências (só Node 20+). Também serve o site estático se SERVE_STATIC=1.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { createStore } from "./store.mjs";
import { preview } from "./preview.mjs";
import { vapidKeys, cleanSub, cleanTz, sendPush, remind } from "./push.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const env = (k, d = "") => process.env[k] ?? d;
const PORT = +env("PORT", 3000);
const SECRET = env("AUTH_SECRET");
const ORIGINS = env("ALLOWED_ORIGINS").split(",").map(s => s.trim()).filter(Boolean); // vazio = mesmo domínio apenas
// Client ID do Google: da variável GOOGLE_CLIENT_ID ou, se vazia, do googleClientId de assets/config.js (é público).
const GOOGLE_ID = env("GOOGLE_CLIENT_ID") || (() => {
  try { return /googleClientId:\s*"([^"]+)"/.exec(fs.readFileSync(path.join(here, "..", "assets", "config.js"), "utf8"))?.[1] || ""; } catch { return ""; }
})();
const SERVE = env("SERVE_STATIC") === "1";
const MAX_BODY = 5 * 1024 * 1024;
if (SECRET.length < 32) { console.error("Defina AUTH_SECRET com pelo menos 32 caracteres (ex.: openssl rand -hex 32)."); process.exit(1); }

const store = await createStore(env("STORE", "file"), env("DATA_DIR", path.join(here, "data")));

const PUSH = store.putPush ? vapidKeys(SECRET) : null; // store próprio sem as funções de aviso: o recurso some do app

// ---- tokens assinados (HS256) ----
const b64 = b => Buffer.from(b).toString("base64url");
const sign = (p, days = 30) => { const body = b64(JSON.stringify({ ...p, exp: Date.now() + days * 864e5 })); return body + "." + crypto.createHmac("sha256", SECRET).update(body).digest("base64url"); };
function verify(t) {
  const [body, sig] = String(t || "").split("."); if (!body || !sig) return null;
  const good = crypto.createHmac("sha256", SECRET).update(body).digest("base64url");
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try { const p = JSON.parse(Buffer.from(body, "base64url")); return p.exp > Date.now() ? p : null; } catch { return null; }
}

// ---- senhas (scrypt) ----
const hashPw = pw => { const s = crypto.randomBytes(16); return s.toString("hex") + ":" + crypto.scryptSync(pw, s, 64).toString("hex"); };
function checkPw(pw, h) {
  const [s, k] = String(h || "").split(":"); if (!s || !k) return false;
  const a = crypto.scryptSync(pw, Buffer.from(s, "hex"), 64), b = Buffer.from(k, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const DUMMY = hashPw("dummy"); // evita revelar se o e-mail existe pelo tempo de resposta

// ---- limite de tentativas por IP (em memória) ----
const hits = new Map();
function limited(ip, max = 20, win = 15 * 6e4) {
  const now = Date.now(), a = (hits.get(ip) || []).filter(t => now - t < win); a.push(now); hits.set(ip, a);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(t => now - t < win)) hits.delete(k);
  return a.length > max;
}

// A foto do Google não é guardada: só o endereço dela (um texto curto). O navegador carrega a imagem direto do Google.
const okPic = s => typeof s === "string" && s.length < 500 && /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\//i.test(s);
const pub = u => ({ id: u.id, email: u.email, name: u.name || "", picture: okPic(u.picture) ? u.picture : "" });
// Atrás do proxy da hospedagem, o IP real é o último valor de X-Forwarded-For (o que o proxy acrescentou).
const clientIp = req => String(req.headers["x-forwarded-for"] || "").split(",").map(s => s.trim()).filter(Boolean).pop() || req.socket.remoteAddress || "?";
const ok = (res, code, obj, h) => { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store", ...h }); res.end(JSON.stringify(obj)); };
const fail = (res, code, error, h) => ok(res, code, { error }, h);
const validEmail = e => typeof e === "string" && e.length <= 254 && /^\S+@\S+\.\S+$/.test(e);

async function body(req) {
  let n = 0; const chunks = [];
  for await (const c of req) { n += c.length; if (n > MAX_BODY) throw Object.assign(new Error("too large"), { status: 413 }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString() || "{}"); } catch { throw Object.assign(new Error("invalid json"), { status: 400 }); }
}

async function google(idToken) {
  if (!GOOGLE_ID) throw Object.assign(new Error("google disabled"), { status: 501 });
  const r = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken));
  if (!r.ok) throw Object.assign(new Error("invalid google token"), { status: 401 });
  const j = await r.json();
  if (j.aud !== GOOGLE_ID || String(j.email_verified) !== "true" || !j.email) throw Object.assign(new Error("invalid google token"), { status: 401 });
  return { email: String(j.email).toLowerCase(), name: j.name || "", picture: okPic(j.picture) ? j.picture : "" };
}

async function api(req, res, url, cors) {
  const ip = clientIp(req), p = url.pathname.replace(/^\/api/, "");
  try {
    if (req.method === "GET" && p === "/health") return ok(res, 200, { ok: true }, cors);
    if (req.method === "POST" && p.startsWith("/auth/")) {
      if (limited(ip)) return fail(res, 429, "too many requests", cors);
      const b = await body(req);
      if (p === "/auth/signup") {
        const email = String(b.email || "").trim().toLowerCase(), pw = String(b.password || "");
        if (!validEmail(email)) return fail(res, 400, "invalid email", cors);
        if (pw.length < 8 || pw.length > 200) return fail(res, 400, "weak password", cors);
        if (await store.getUserByEmail(email)) return fail(res, 409, "email exists", cors);
        const u = await store.createUser({ id: crypto.randomUUID(), email, name: "", hash: hashPw(pw) });
        return ok(res, 200, { token: sign({ sub: u.id }), user: pub(u) }, cors);
      }
      if (p === "/auth/login") {
        const email = String(b.email || "").trim().toLowerCase(), pw = String(b.password || "").slice(0, 200);
        const u = validEmail(email) ? await store.getUserByEmail(email) : null;
        const good = checkPw(pw, u?.hash || DUMMY) && !!u?.hash;
        if (!good) return fail(res, 401, "invalid credentials", cors);
        return ok(res, 200, { token: sign({ sub: u.id }), user: pub(u) }, cors);
      }
      if (p === "/auth/google") {
        const g = await google(String(b.idToken || ""));
        let u = await store.getUserByEmail(g.email);
        if (!u) u = await store.createUser({ id: crypto.randomUUID(), email: g.email, name: g.name, hash: null, picture: g.picture });
        else if (g.picture && g.picture !== u.picture && store.updateUser) u = (await store.updateUser(u.id, { picture: g.picture })) || u;
        return ok(res, 200, { token: sign({ sub: u.id }), user: pub(u) }, cors);
      }
      return fail(res, 404, "not found", cors);
    }
    // rotas autenticadas
    const t = verify((req.headers.authorization || "").replace(/^Bearer /, ""));
    const u = t && await store.getUserById(t.sub);
    if (!u) return fail(res, 401, "unauthorized", cors);
    if (req.method === "GET" && p === "/me") return ok(res, 200, { user: pub(u) }, cors);
    // apaga a conta e tudo que é dela. Não tem volta: o app manda o e-mail digitado pela pessoa como confirmação.
    if (req.method === "POST" && p === "/me/delete") {
      if (!store.deleteUser) return fail(res, 501, "delete disabled", cors);
      const b = await body(req);
      if (String(b.email || "").trim().toLowerCase() !== u.email) return fail(res, 400, "email mismatch", cors);
      await store.deleteUser(u.id);
      return ok(res, 200, { ok: true }, cors);
    }
    // lê o link de um produto (metas de compra): nome, foto, preço à vista e parcelas
    if (req.method === "GET" && p === "/preview") {
      if (limited("pv:" + u.id, 40, 10 * 6e4)) return fail(res, 429, "too many requests", cors);
      return ok(res, 200, await preview(url.searchParams.get("url")), cors);
    }
    // aviso de conta vencendo (ver push.mjs)
    if (req.method === "GET" && p === "/push/key") return ok(res, 200, { key: PUSH ? PUSH.publicKey : "" }, cors);
    if (req.method === "POST" && (p === "/push/on" || p === "/push/off")) {
      if (!PUSH) return fail(res, 501, "push disabled", cors);
      if (limited("push:" + u.id, 60)) return fail(res, 429, "too many requests", cors);
      const b = await body(req);
      if (p === "/push/off") { await store.delPush(String(b.endpoint || ""), u.id); return ok(res, 200, { ok: true }, cors); }
      const sub = cleanSub(b.sub); if (!sub) return fail(res, 400, "invalid subscription", cors);
      // contato exigido pelos serviços de aviso: o endereço do próprio site, nunca o e-mail da pessoa
      const site = /^https:\/\/[a-z0-9.-]+$/i.test(req.headers.origin || "") ? req.headers.origin : "https://" + String(req.headers.host || "rotino.app").replace(/:\d+$/, "");
      const mine = (await store.listPush()).filter(r => r.user_id === u.id && r.endpoint !== sub.endpoint);
      if (mine.length >= 10) await store.delPush(mine[0].endpoint, u.id);
      await store.putPush({ endpoint: sub.endpoint, user_id: u.id, sub, tz: cleanTz(b.tz), contact: site });
      if (b.hello) {
        const r = await sendPush(PUSH, site, sub, { title: "Avisos ligados", body: "O Rotino avisa quando uma conta estiver para vencer.", tag: "rotino-contas" });
        if (r === "gone") { await store.delPush(sub.endpoint, u.id); return fail(res, 400, "invalid subscription", cors); }
      }
      return ok(res, 200, { ok: true }, cors);
    }
    if (req.method === "GET" && p === "/data") {
      const r = await store.getData(u.id), since = url.searchParams.get("since");
      if (r && since && since === r.updated_at) return ok(res, 200, { same: true, updated_at: r.updated_at }, cors); // nada mudou desde a última vez
      return ok(res, 200, r || { data: null }, cors);
    }
    if (req.method === "PUT" && p === "/data") {
      const b = await body(req);
      if (!b.data || typeof b.data !== "object" || Array.isArray(b.data)) return fail(res, 400, "invalid data", cors);
      let base; // versão que o aparelho tinha; sem ela (app antigo ainda aberto), grava por cima como antes
      if (b.base !== undefined) { base = String(b.base || ""); if (base && !(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(base) && Date.parse(base))) return fail(res, 400, "invalid base", cors); }
      const r = await store.putData(u.id, b.data, base);
      if (!r) return ok(res, 409, { error: "conflict", ...(await store.getData(u.id) || { data: null, updated_at: "" }) }, cors); // outro aparelho gravou antes: o app junta e manda de novo
      return ok(res, 200, { updated_at: r.updated_at }, cors);
    }
    return fail(res, 404, "not found", cors);
  } catch (e) {
    if (e.status) return fail(res, e.status, e.message, cors);
    console.error(e); return fail(res, 500, "server error", cors);
  }
}

// ---- site estático (opcional) ----
const root = path.resolve(here, "..");
const OPEN = new Set(["", "app", "entrar", "assets", ".well-known", "favicon.ico", "manifest.webmanifest", "sw.js", "index.html"]);
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".gif": "image/gif", ".woff2": "font/woff2" };
function serve(req, res, url) {
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  let file = path.resolve(root, rel);
  if (file !== root && !file.startsWith(root + path.sep)) return fail(res, 403, "forbidden");
  // confere o caminho já resolvido: "/assets/..%2fserver" não pode escapar das pastas liberadas
  if (!OPEN.has(path.relative(root, file).split(path.sep)[0])) return fail(res, 404, "not found");
  try { if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html"); } catch { return fail(res, 404, "not found"); }
  if (!fs.existsSync(file)) return fail(res, 404, "not found");
  const ext = path.extname(file), h = { "Content-Type": MIME[ext] || "application/octet-stream", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" };
  // html, js e css sempre conferem com o servidor (para o site novo aparecer logo após um deploy); imagens e fontes ficam em cache.
  h["Cache-Control"] = [".html", ".js", ".mjs", ".css", ".webmanifest"].includes(ext) ? "no-cache" : "public, max-age=3600";
  res.writeHead(200, h); fs.createReadStream(file).pipe(res);
}

http.createServer(async (req, res) => {
  // endereço malformado (ex.: /%E0%A4%A): responde 400 em vez de derrubar o servidor
  let url; try { url = new URL(req.url, "http://x"); decodeURIComponent(url.pathname); } catch { return fail(res, 400, "bad request"); }
  const origin = req.headers.origin;
  if (url.pathname.startsWith("/api/")) {
    const cors = origin && ORIGINS.includes(origin) ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS" } : {};
    if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
    return api(req, res, url, cors);
  }
  // "Compartilhar" antes de o service worker estar ativo: só abre o app (o servidor não recebe o arquivo)
  if (SERVE && req.method === "POST" && url.pathname === "/app/share") { req.resume(); res.writeHead(303, { Location: "/app/" }); return res.end(); }
  if (SERVE && (req.method === "GET" || req.method === "HEAD")) return serve(req, res, url);
  fail(res, 404, "not found");
}).listen(PORT, () => console.log(`Rotino em http://localhost:${PORT}  (store: ${env("STORE", "file")}, estático: ${SERVE ? "sim" : "não"}, Google: ${GOOGLE_ID ? "sim" : "não"})`));

// ---- avisos de conta vencendo: confere a cada 10 minutos ----
if (PUSH) {
  let busy = false;
  const tick = async () => { if (busy) return; busy = true; try { await remind(store, PUSH); } catch (e) { console.error("avisos:", e.message); } busy = false; };
  setTimeout(tick, 15e3); setInterval(tick, 10 * 6e4);
}
