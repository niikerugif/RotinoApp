// Aviso de conta vencendo: Web Push sem dependências (VAPID, RFC 8292, e conteúdo cifrado, RFC 8291).
// As chaves saem do AUTH_SECRET, então não há nada novo para configurar. Trocar o AUTH_SECRET desliga
// os avisos antigos; cada aparelho se inscreve de novo sozinho quando o app é aberto.
import crypto from "node:crypto";

const N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551"); // ordem da curva P-256
const hkdf = (salt, key, info, len) => Buffer.from(crypto.hkdfSync("sha256", key, salt, info, len));
const u = b => Buffer.from(b).toString("base64url");

export function vapidKeys(secret) {
  const seed = BigInt("0x" + hkdf("rotino", secret, "vapid", 48).toString("hex"));
  const d = Buffer.from((seed % (N - 1n) + 1n).toString(16).padStart(64, "0"), "hex");
  const e = crypto.createECDH("prime256v1"); e.setPrivateKey(d);
  const pub = e.getPublicKey();
  const key = crypto.createPrivateKey({ format: "jwk", key: { kty: "EC", crv: "P-256", d: u(d), x: u(pub.subarray(1, 33)), y: u(pub.subarray(33)) } });
  return { publicKey: u(pub), key };
}

export function vapidHeader(keys, endpoint, contact) {
  const part = o => u(JSON.stringify(o));
  const t = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact });
  return `vapid t=${t}.${u(crypto.sign("sha256", Buffer.from(t), { key: keys.key, dsaEncoding: "ieee-p1363" }))}, k=${keys.publicKey}`;
}

export function encrypt(sub, text) {
  const ua = Buffer.from(sub.keys.p256dh, "base64url"), auth = Buffer.from(sub.keys.auth, "base64url");
  const e = crypto.createECDH("prime256v1"), mine = e.generateKeys(), salt = crypto.randomBytes(16);
  const ikm = hkdf(auth, e.computeSecret(ua), Buffer.concat([Buffer.from("WebPush: info\0"), ua, mine]), 32);
  const c = crypto.createCipheriv("aes-128-gcm", hkdf(salt, ikm, "Content-Encoding: aes128gcm\0", 16), hkdf(salt, ikm, "Content-Encoding: nonce\0", 12));
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([mine.length]), mine, body]);
}

// Só os serviços de aviso dos navegadores: o servidor nunca chama um endereço qualquer enviado por alguém.
const HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
export function cleanSub(s) {
  try {
    const url = new URL(s.endpoint), k = s.keys || {};
    if (url.protocol !== "https:" || url.port || url.username || s.endpoint.length > 1000 || !HOSTS.test(url.hostname)) return null;
    const p = Buffer.from(String(k.p256dh), "base64url"), a = Buffer.from(String(k.auth), "base64url");
    if (p.length !== 65 || a.length !== 16) return null;
    encrypt({ keys: k }, "x");
    return { endpoint: url.href, keys: { p256dh: u(p), auth: u(a) } };
  } catch { return null; }
}
export const cleanTz = tz => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return typeof tz === "string" && tz ? tz : "America/Sao_Paulo"; } catch { return "America/Sao_Paulo"; } };

/** Envia um aviso. Devolve "ok", "gone" (o aparelho cancelou) ou "fail" (tentar depois). */
export async function sendPush(keys, contact, sub, msg) {
  try {
    const r = await fetch(sub.endpoint, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000), body: encrypt(sub, JSON.stringify(msg)),
      headers: { Authorization: vapidHeader(keys, sub.endpoint, contact), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "43200", Urgency: "normal" }
    });
    return r.ok ? "ok" : r.status === 404 || r.status === 410 ? "gone" : "fail";
  } catch { return "fail"; }
}

/** Data e hora no fuso da pessoa: { ymd: "2026-12-22", hour: 9 } */
export function localNow(tz, at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(at).map(x => [x.type, x.value]));
  return { ymd: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
}

/** Contas fixas não pagas que vencem hoje e amanhã. As que caem no cartão não precisam de aviso. */
export function dueBills(data, ymd) {
  const fin = (data && data.fin) || {}, fixed = Array.isArray(fin.fixed) ? fin.fixed : [], paid = fin.paid || {};
  const on = key => {
    const [y, m, d] = key.split("-").map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate(), done = paid[key.slice(0, 7)] || {};
    return fixed.filter(x => x && Number(x.day) > 0 && !x.viaCard && !done[x.id] && Math.min(Number(x.day), last) === d).map(x => String(x.name || "Conta").trim().slice(0, 40));
  };
  const [y, m, d] = ymd.split("-").map(Number);
  return { today: on(ymd), tomorrow: on(new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)) };
}

/** Texto do aviso. Sem valores em R$, porque ele aparece na tela bloqueada. */
export function dueMessage({ today, tomorrow }) {
  const names = l => l.length > 3 ? `${l.slice(0, 3).join(", ")} e mais ${l.length - 3}` : l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l.at(-1)}` : l[0];
  const verb = l => (l.length > 1 ? "vencem" : "vence");
  if (!today.length && !tomorrow.length) return null;
  const a = today.length ? `${names(today)} ${verb(today)} hoje.` : "", b = tomorrow.length ? `${names(tomorrow)} ${verb(tomorrow)} amanhã.` : "";
  const n = today.length + tomorrow.length;
  return { title: n > 1 ? `${n} contas para pagar` : today.length ? "Conta vence hoje" : "Conta vence amanhã", body: [a, b].filter(Boolean).join(" "), tag: "rotino-contas" };
}

/** Uma passada: das 9h às 21h no fuso de cada aparelho, no máximo um aviso por dia. */
export async function remind(store, keys, at = new Date(), send = sendPush) {
  let sent = 0; const cache = new Map();
  for (const r of await store.listPush()) {
    try {
      const { ymd, hour } = localNow(cleanTz(r.tz), at); if (hour < 9 || hour >= 21 || r.last === ymd) continue;
      if (!cache.has(r.user_id)) cache.set(r.user_id, (await store.getData(r.user_id))?.data);
      const msg = dueMessage(dueBills(cache.get(r.user_id), ymd));
      const res = msg ? await send(keys, r.contact, r.sub, msg) : "ok";
      if (res === "gone") await store.delPush(r.endpoint, r.user_id);
      else if (res === "ok") { await store.markPush(r.endpoint, ymd); if (msg) sent++; }
    } catch (e) { console.error("aviso:", e.message); }
  }
  return sent;
}
