// Lê a página de um produto e devolve o que a loja publica: nome, foto, preço à vista e parcelas.
// Usa os formatos padrão que as lojas expõem para o Google e para prévias de link (JSON-LD e Open Graph)
// e, quando existem, os dados de parcelamento que vêm no próprio HTML. O que não der para ler fica vazio.
//
// Segurança: só http/https nas portas padrão, e o IP é conferido na hora de conectar (inclusive em
// redirecionamentos), para que ninguém use isto para alcançar endereços internos da rede.
import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import zlib from "node:zlib";

const MAX_BYTES = 2_500_000, TIMEOUT = 9000, MAX_REDIRECTS = 4;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const s = ip.toLowerCase();
  if (s.startsWith("::ffff:")) return privateIp(s.slice(7));
  return s === "::" || s === "::1" || s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe80") || s.startsWith("ff");
}
// conferido no momento da conexão: o IP que a gente valida é o mesmo que vai ser usado
function safeLookup(host, opts, cb) {
  dns.lookup(host, { all: true }, (err, list) => {
    if (err) return cb(err);
    const ok = list.find(x => !privateIp(x.address));
    if (!ok || list.some(x => privateIp(x.address))) return cb(Object.assign(new Error("blocked address"), { code: "EBLOCKED" }));
    if (opts && opts.all) return cb(null, [ok]);
    cb(null, ok.address, ok.family);
  });
}

function checkUrl(u) {
  let url; try { url = new URL(u); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  if (url.port && !["80", "443"].includes(url.port)) return null;
  if (net.isIP(url.hostname.replace(/^\[|\]$/g, "")) && privateIp(url.hostname.replace(/^\[|\]$/g, ""))) return null;
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(url.hostname)) return null;
  return url;
}

function get(url, hops = 0) {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(url, {
      method: "GET", lookup: safeLookup, timeout: TIMEOUT,
      headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8", "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.6", "Accept-Encoding": "gzip, deflate, br" }
    }, res => {
      const code = res.statusCode || 0;
      if (code >= 300 && code < 400 && res.headers.location) {
        res.resume();
        if (hops >= MAX_REDIRECTS) return reject(new Error("too many redirects"));
        const next = checkUrl(new URL(res.headers.location, url).href);
        if (!next) return reject(new Error("blocked redirect"));
        return resolve(get(next, hops + 1));
      }
      if (code >= 400) { res.resume(); return reject(Object.assign(new Error("http " + code), { http: code })); }
      const enc = String(res.headers["content-encoding"] || "").toLowerCase();
      const stream = enc === "br" ? res.pipe(zlib.createBrotliDecompress()) : enc === "gzip" ? res.pipe(zlib.createGunzip()) : enc === "deflate" ? res.pipe(zlib.createInflate()) : res;
      const chunks = []; let n = 0;
      stream.on("data", c => { n += c.length; if (n > MAX_BYTES) { stream.destroy(); req.destroy(); resolve({ url, html: Buffer.concat(chunks).toString("utf8") }); } else chunks.push(c); });
      stream.on("end", () => resolve({ url, html: Buffer.concat(chunks).toString("utf8") }));
      stream.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}

const decode = s => String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).trim();
// "1.299,90" ou "1299.90" ou 1299.9 -> 1299.9
function money(v) {
  if (typeof v === "number") return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0;
  let s = String(v || "").replace(/[^\d.,]/g, ""); if (!s) return 0;
  if (s.includes(",") && s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = parseFloat(s); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

function metas(html) {
  const out = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0], key = /(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i.exec(tag), val = /content\s*=\s*["']([^"']*)["']/i.exec(tag);
    if (key && val && !(key[1].toLowerCase() in out)) out[key[1].toLowerCase()] = decode(val[1]);
  }
  return out;
}

function jsonLd(html) {
  const found = [];
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { found.push(JSON.parse(m[1].trim())); } catch { /* bloco inválido: ignora */ }
  }
  const products = [];
  const walk = x => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) return x.forEach(walk);
    const t = [].concat(x["@type"] || []).map(String);
    if (t.some(v => /^(Product|ProductGroup|IndividualProduct)$/i.test(v))) products.push(x);
    if (x["@graph"]) walk(x["@graph"]);
    if (x.mainEntity) walk(x.mainEntity);
  };
  found.forEach(walk);
  return products;
}

function offerPrice(offers) {
  const list = [].concat(offers || []).flatMap(o => o && o.offers ? [].concat(o.offers) : [o]).filter(Boolean);
  const prices = [];
  for (const o of list) {
    for (const v of [o.price, o.lowPrice, o.priceSpecification && [].concat(o.priceSpecification).map(p => p && p.price)].flat())
      if (money(v)) prices.push(money(v));
  }
  return prices.length ? Math.min(...prices) : 0;
}

const imgOf = v => { const x = [].concat(v || [])[0]; return typeof x === "string" ? x : (x && (x.url || x.contentUrl)) || ""; };

// parcelamento: procura no HTML (texto e dados embutidos) e escolhe a opção com mais parcelas que faça sentido
function installments(html, cash) {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;| /g, " ");
  const cands = [];
  const push = (n, pv, free) => { n = parseInt(n); pv = money(pv); if (n >= 2 && n <= 48 && pv > 0) cands.push({ n, pv, free: !!free }); };
  for (const m of text.matchAll(/(?:em\s+até\s+|até\s+|em\s+)?(\d{1,2})\s*x\s*(?:de\s*)?R\$\s*([\d.]+,\d{2})(\s*sem\s+juros)?/gi)) push(m[1], m[2], m[3]);
  // dados embutidos (Mercado Livre, VTEX e afins)
  for (const m of html.matchAll(/"installments?"\s*:\s*\{[^{}]*?"quantity"\s*:\s*(\d+)[^{}]*?"amount"\s*:\s*([\d.]+)/gi)) push(m[1], +m[2]);
  for (const m of html.matchAll(/"NumberOfInstallments"\s*:\s*(\d+)\s*,\s*"Value"\s*:\s*([\d.]+)/gi)) push(m[1], +m[2]);
  for (const m of html.matchAll(/"(?:installmentCount|installments_quantity|maxInstallments)"\s*:\s*(\d+)[^{}]{0,120}?"(?:installmentValue|installment_amount|installmentPrice)"\s*:\s*([\d.]+)/gi)) push(m[1], +m[2]);
  // descarta parcelas que não fecham com o preço (anúncios de outros produtos na página)
  const ok = cands.filter(c => !cash || (c.n * c.pv >= cash * 0.97 && c.n * c.pv <= cash * 1.8));
  // uma opção por quantidade de parcelas (a de menor valor total); da menor para a maior
  const by = new Map();
  for (const c of ok) { const old = by.get(c.n); if (!old || c.n * c.pv < old.n * old.pv || (c.free && !old.free)) by.set(c.n, c); }
  const list = [...by.values()].sort((a, b) => a.n - b.n);
  if (list.length > 8) { // muitas opções: mantém a primeira, a última e as mais espalhadas
    const keep = new Set([list[0].n, list[list.length - 1].n, ...list.filter(c => c.free).slice(-1).map(c => c.n)]);
    for (const c of list) { if (keep.size >= 8) break; keep.add(c.n); }
    return list.filter(c => keep.has(c.n));
  }
  return list;
}

// preço à vista menor que o "de" (Pix, boleto, à vista)
function cashDeal(html, base) {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;| /g, " ");
  const vals = [];
  for (const m of text.matchAll(/R\$\s*([\d.]+,\d{2})\s*(?:à\s*vista|no\s*pix|via\s*pix|no\s*boleto|com\s*pix)/gi)) vals.push(money(m[1]));
  const good = vals.filter(v => v && (!base || (v <= base && v >= base * 0.6)));
  return good.length ? Math.min(...good) : 0;
}

export async function preview(raw) {
  const url = checkUrl(String(raw || "").trim());
  if (!url) throw Object.assign(new Error("invalid url"), { status: 400 });
  let page;
  try { page = await get(url); }
  catch (e) { return { ok: false, reason: e.http ? "blocked" : e.code === "EBLOCKED" ? "invalid" : "unreachable" }; }
  const { html } = page, m = metas(html), prods = jsonLd(html), p = prods[0] || {};
  const pick = re => { const x = re.exec(html); return x ? x[1] : ""; };
  // nome: dado do produto, título da página (sem o "| Loja" do fim) ou o título visível (Amazon)
  let name = decode(p.name || pick(/id="productTitle"[^>]*>\s*([^<]{3,300}?)\s*</) || m["og:title"] || m["twitter:title"] || pick(/<title[^>]*>([^<]*)<\/title>/i));
  name = name.replace(/\s*[:|–—-]\s*(amazon\.com\.br|amazon|mercado\s*livre|magazine\s*luiza|magalu|kabum!?|casas\s*bahia|americanas|submarino|shopee|carrefour|fast\s*shop|ponto)\b.*$/i, "").slice(0, 160);
  // foto: dado do produto, prévia de link (Open Graph) ou a foto grande da Amazon
  let image = imgOf(p.image) || m["og:image"] || m["og:image:secure_url"] || m["twitter:image"] || pick(/"hiRes":"(https:[^"]+)"/) || pick(/data-old-hires="(https:[^"]+)"/) || pick(/itemprop="image"[^>]*(?:content|src)="(https:[^"]+)"/i) || "";
  try { image = image ? new URL(decode(image), page.url).href : ""; } catch { image = ""; }
  if (!/^https:\/\//i.test(image) || image.length > 1000) image = "";
  // preço: dado do produto, metadados, o campo da Amazon ou o itemprop="price"
  const price = offerPrice(p.offers) || prods.map(x => offerPrice(x.offers)).find(Boolean) ||
    money(m["product:price:amount"] || m["og:price:amount"] || m["price"]) ||
    money(+pick(/"priceAmount"\s*:\s*([\d.]+)/)) || money(pick(/itemprop="price"[^>]*content="([\d.,]+)"/i)) ||
    // Amazon: o "preço a pagar" (o HTML varia de uma resposta para outra, então há mais de um caminho)
    money(pick(/apex-pricetopay-value[\s\S]{0,400}?a-offscreen">\s*R\$\s*([\d.,]+)</)) ||
    money(pick(/class="a-price[^"]*"[^>]*>\s*<span class="a-offscreen">\s*R\$\s*([\d.,]+)</));
  const deal = cashDeal(html, price);
  const cash = deal || price;
  const plans = price ? installments(html, price) : []; // sem preço não dá para conferir as parcelas
  const inst = plans.length ? plans[plans.length - 1] : null; // a de mais parcelas serve de padrão
  const store = decode(m["og:site_name"] || "").slice(0, 60);
  // página de verificação anti-robô: não tem nada útil
  const captcha = /captcha|robot check|are you a human|verifique que você é humano/i.test(html.slice(0, 20000)) && !price;
  return {
    ok: !captcha && !!(name || image || cash),
    reason: captcha ? "blocked" : undefined,
    name: captcha ? "" : name, image: captcha ? "" : image, store,
    cash: captcha ? 0 : cash, n: inst ? inst.n : 0, pv: inst ? inst.pv : 0, free: inst ? inst.free : false,
    plans: captcha ? [] : plans.map(c => ({ n: c.n, pv: c.pv, free: !!c.free }))
  };
}
