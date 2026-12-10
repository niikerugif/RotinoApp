/* Rotino: leitura de faturas de cartão em CSV e OFX. Tudo acontece no aparelho: o arquivo não é enviado.
   RotinoFatura.read(nome, ArrayBuffer) devolve
   { ok, error, bank, kind:"cartao"|"conta", month:"AAAA-MM", monthFrom:"nome"|"datas", rows:[{date,name,value,fitid}], payments } */
(function (root) {
  var norm = function (s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };

  /* bancos antigos mandam o arquivo em windows-1252: se não for UTF-8 válido, relê assim */
  function decode(buf) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^﻿/, ""); }
    catch (e) { return new TextDecoder("windows-1252").decode(buf); }
  }

  /* "42.90", "42,90", "1.234,56", "1,234.56", "R$ -42,90", "(42,90)" */
  function money(v) {
    var s = String(v == null ? "" : v).trim(); if (!s) return NaN;
    var neg = /^\(.*\)$/.test(s) || /-/.test(s);
    s = s.replace(/[^\d.,]/g, ""); if (!/\d/.test(s)) return NaN;
    var c = s.lastIndexOf(","), d = s.lastIndexOf(".");
    if (c > d) s = s.replace(/\./g, "").replace(",", ".");
    else if (c >= 0) s = s.replace(/,/g, "");
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
    var n = parseFloat(s); return isFinite(n) ? Math.round((neg ? -n : n) * 100) / 100 : NaN;
  }

  function isoDate(v) {
    var s = String(v || "").trim(), m, y, mo, d;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/))) { d = +m[1]; mo = +m[2]; y = +m[3]; if (y < 100) y += 2000; }
    else if ((m = s.match(/^(20\d{2})(\d{2})(\d{2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else return "";
    return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? y + "-" + pad(mo) + "-" + pad(d) : "";
  }

  var MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  /* mês da fatura pelo nome do arquivo: Nubank_2026-12-10, fatura-2026-12, 12-2026, 20261210, "Fatura Dezembro 2026", fatura_dez26 */
  function monthFromName(name, now) {
    var s = norm(String(name || "").replace(/\.[a-z0-9]{2,4}$/i, "")), m, y;
    var ok = function (yy, mm) { yy = +yy; mm = +mm; return yy >= 2000 && yy <= 2099 && mm >= 1 && mm <= 12 ? yy + "-" + pad(mm) : ""; };
    var r;
    if ((m = s.match(/(?:^|\D)(20\d{2})[-_. ]?(0[1-9]|1[0-2])[-_. ]?(0[1-9]|[12]\d|3[01])(?:\D|$)/)) && (r = ok(m[1], m[2]))) return r;
    if ((m = s.match(/(?:^|\D)(0[1-9]|[12]\d|3[01])[-_. ]?(0[1-9]|1[0-2])[-_. ]?(20\d{2})(?:\D|$)/)) && (r = ok(m[3], m[2]))) return r;
    if ((m = s.match(/(?:^|\D)(20\d{2})[-_. ](0?[1-9]|1[0-2])(?:\D|$)/)) && (r = ok(m[1], m[2]))) return r;
    if ((m = s.match(/(?:^|\D)(0?[1-9]|1[0-2])[-_. ](20\d{2})(?:\D|$)/)) && (r = ok(m[2], m[1]))) return r;
    if ((m = s.match(/(?:^|\D)(0[1-9]|1[0-2])(20\d{2})(?:\D|$)/)) && (r = ok(m[2], m[1]))) return r;
    if ((m = s.match(/(?:^|\D)(20\d{2})(0[1-9]|1[0-2])(?:\D|$)/)) && (r = ok(m[1], m[2]))) return r;
    for (var i = 0; i < 12; i++) {
      var full = MESES[i], short = full.slice(0, 3);
      var re = new RegExp("(?:^|[^a-z])(?:" + full + "|" + short + ")(?![a-z])[-_. /]*(?:de[-_. ]+)?(20\\d{2}|\\d{2})?(?!\\d)");
      if ((m = s.match(re))) {
        if (m[1]) y = m[1].length === 2 ? 2000 + +m[1] : +m[1];
        else { var n = now || new Date(); y = n.getFullYear(); if (i > n.getMonth() + 1) y--; } // sem ano: o mais recente que não está no futuro
        return ok(y, i + 1);
      }
    }
    return "";
  }

  var PAGAMENTO = /^(pagamento (recebido|efetuado|de fatura|da fatura|fatura|on ?line|em)\b|pagamento$|inclusao de pagamento|pgto\.? (de )?(fatura|debito|cobranca)|pag(to)?\.? fatura|credito de pagamento|saldo (anterior|da fatura anterior)|total (da fatura|de lancamentos))/;

  function csvRows(text, sep) {
    var rows = [], row = [], cur = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"' && !cur.trim()) { q = true; cur = ""; }
      else if (ch === sep) { row.push(cur.trim()); cur = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur.trim()); cur = ""; if (row.some(Boolean)) rows.push(row); row = []; }
      else cur += ch;
    }
    row.push(cur.trim()); if (row.some(Boolean)) rows.push(row);
    return rows;
  }

  function pick(heads, tests) {
    for (var t = 0; t < tests.length; t++) for (var i = 0; i < heads.length; i++) if (tests[t].test(heads[i])) return i;
    return -1;
  }
  /* acha a linha de títulos e as colunas pelo NOME (a ordem muda de banco para banco) */
  function columns(rows) {
    for (var r = 0; r < Math.min(rows.length, 20); r++) {
      var h = rows[r].map(norm);
      var date = pick(h, [/^data de compra|^data da compra/, /^date$/, /^data$/, /^data/, /^dt\b/]);
      var value = pick(h, [/^valor.*r\$/, /^amount$/, /^valor$/, /^valor(?!.*(us\$|dolar|cotacao))/]);
      var desc = pick(h, [/^descricao/, /^title$/, /^estabelecimento/, /^lancamento/, /^historico/, /^description$/, /^detalhe/]);
      if (date >= 0 && value >= 0 && desc >= 0 && date !== desc && value !== desc) return { row: r, date: date, value: value, desc: desc, parc: pick(h, [/^parcela/]), heads: h };
    }
    return null;
  }
  /* sem linha de títulos: adivinha pelo conteúdo das colunas */
  function guessColumns(rows) {
    var sample = rows.slice(0, 15), n = Math.max.apply(null, sample.map(function (r) { return r.length; }));
    var score = function (i, fn) { return sample.filter(function (r) { return fn(r[i] || ""); }).length / sample.length; };
    var date = -1, value = -1, desc = -1, best = 0;
    for (var i = 0; i < n; i++) if (date < 0 && score(i, isoDate) > 0.7) date = i;
    for (var j = n - 1; j >= 0; j--) if (value < 0 && j !== date && score(j, function (v) { return /^-?\s*(R\$\s*)?-?[\d.]*\d[.,]\d{2}$/.test(v); }) > 0.7) value = j;
    for (var k = 0; k < n; k++) { if (k === date || k === value) continue; var len = sample.reduce(function (a, r) { return a + (/[a-zA-Z]/.test(r[k] || "") ? (r[k] || "").length : 0); }, 0); if (len > best) { best = len; desc = k; } }
    return date >= 0 && value >= 0 && desc >= 0 ? { row: -1, date: date, value: value, desc: desc, parc: -1, heads: [] } : null;
  }

  function readCsv(text) {
    var first = text.split(/\r?\n/).slice(0, 15).join("\n");
    var count = function (c) { return first.split(c).length - 1; };
    var sep = [";", "\t", ","].sort(function (a, b) { return count(b) - count(a); })[0];
    if (count(";") >= 3) sep = ";"; // com ";" a vírgula é o separador decimal
    var rows = csvRows(text, sep), col = columns(rows) || guessColumns(rows);
    if (!col) return null;
    var out = [];
    rows.slice(col.row + 1).forEach(function (r) {
      var date = isoDate(r[col.date]), value = money(r[col.value]), name = (r[col.desc] || "").replace(/\s+/g, " ").trim();
      if (!date || !name || !isFinite(value) || !value) return;
      var p = col.parc >= 0 ? String(r[col.parc] || "").match(/(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/) : null;
      if (p && name.indexOf(p[1] + "/" + p[2]) < 0) name += " " + p[1] + "/" + p[2];
      out.push({ date: date, name: name.slice(0, 80), value: value, fitid: "" });
    });
    var h = col.heads.join("|");
    var bank = h === "date|title|amount" || h === "date|category|title|amount" ? "Nubank" : /final do cartao/.test(h) ? "C6" : "";
    return { rows: out, bank: bank, kind: /identificador|saldo/.test(h) ? "conta" : "cartao" };
  }

  function readOfx(text) {
    var tag = function (block, t) { var m = block.match(new RegExp("<" + t + ">([^<\\r\\n]*)", "i")); return m ? m[1].trim() : ""; };
    var ent = function (s) { return s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"'); };
    var blocks = text.split(/<STMTTRN>/i).slice(1).map(function (b) { return b.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]; });
    var rows = [];
    blocks.forEach(function (b) {
      var date = isoDate(tag(b, "DTPOSTED")), value = money(tag(b, "TRNAMT")), name = ent(tag(b, "MEMO") || tag(b, "NAME")).replace(/\s+/g, " ").trim();
      if (date && name && isFinite(value) && value) rows.push({ date: date, name: name.slice(0, 80), value: value, fitid: tag(b, "FITID") });
    });
    var org = tag(text, "ORG");
    var bank = /nu ?pagamentos|nubank/i.test(org + text.slice(0, 600)) ? "Nubank" : org.slice(0, 30);
    return { rows: rows, bank: bank, kind: /<CCSTMTRS>|<CREDITCARDMSGSRSV1>/i.test(text) ? "cartao" : "conta" };
  }

  /* bancos conhecidos: cor da marca, como aparecem escritos e o código do banco no OFX */
  var BANKS = [
    { k: "nubank", l: "Nubank", c: "#9b3ddb", re: /nubank|nu[ _-]?pagamentos|(^|[^a-z])nu([^a-z]|$)|roxinho/, id: "260" },
    { k: "itau", l: "Itaú", c: "#ec7000", re: /itau|itaucard/, id: "341" },
    { k: "inter", l: "Inter", c: "#ffab4c", re: /banco[ _-]?inter|(^|[^a-z])inter([^a-z]|$)|intermedium/, id: "077" },
    { k: "bradesco", l: "Bradesco", c: "#e0356b", re: /bradesco|bradescard/, id: "237" },
    { k: "santander", l: "Santander", c: "#ec1c24", re: /santander/, id: "033" },
    { k: "bb", l: "Banco do Brasil", c: "#f2cf00", re: /banco[ _-]?do[ _-]?brasil|(^|[^a-z])bb([^a-z]|$)|ourocard/, id: "001" },
    { k: "caixa", l: "Caixa", c: "#1f7fd1", re: /(^|[^a-z])(caixa|cef)([^a-z]|$)/, id: "104" },
    { k: "c6", l: "C6", c: "#b9bec4", re: /(^|[^a-z0-9])c6([^a-z0-9]|$)|c6[ _-]?bank/, id: "336" },
    { k: "mercadopago", l: "Mercado Pago", c: "#00b1ea", re: /mercado[ _-]?pago/, id: "323" },
    { k: "picpay", l: "PicPay", c: "#21c25e", re: /pic[ _-]?pay/, id: "380" },
    { k: "xp", l: "XP", c: "#d4af37", re: /(^|[^a-z])xp([^a-z]|$)/, id: "102" },
    { k: "btg", l: "BTG", c: "#4a76e8", re: /(^|[^a-z])btg([^a-z]|$)/, id: "208" },
    { k: "neon", l: "Neon", c: "#00d3e0", re: /(^|[^a-z])neon([^a-z]|$)/, id: "735" }
  ];
  function bank(str) { var s = norm(str); if (!s) return null; for (var i = 0; i < BANKS.length; i++) if (BANKS[i].re.test(s)) return BANKS[i]; return null; }
  /* 1) nome do arquivo  2) o que o próprio arquivo diz (nome do banco ou código no OFX, ou o formato das colunas) */
  function detectBank(name, text, parsed) {
    var b = bank(String(name).replace(/\.[a-z0-9]{2,4}$/i, "")); if (b) return b.l;
    if (/<OFX>|OFXHEADER/i.test(text.slice(0, 2000))) {
      var org = (text.match(/<ORG>([^<\r\n]*)/i) || [])[1] || "";
      if ((b = bank(org))) return b.l;
      var id = ((text.match(/<(?:BANKID|FID)>\s*0*(\d{1,4})/i) || [])[1] || "");
      if (id) for (var i = 0; i < BANKS.length; i++) if (+BANKS[i].id === +id) return BANKS[i].l;
      return org.trim().slice(0, 30);
    }
    return parsed.bank || "";
  }

  function read(name, buf) {
    var fail = function (msg) { return { ok: false, error: msg, rows: [] }; };
    if (/\.pdf$/i.test(name)) return fail("PDF ainda não dá para ler. No app do banco, procure exportar em CSV ou OFX.");
    if (/\.(xlsx?|ods)$/i.test(name)) return fail("Planilha do Excel: abra e salve como CSV, depois envie.");
    if (/\.zip$/i.test(name)) return fail("Arquivo compactado: descompacte e envie o CSV que está dentro.");
    var text = typeof buf === "string" ? buf : decode(buf);
    if (/^%PDF|^PK\u0003\u0004/.test(text)) return fail("Esse arquivo não é CSV nem OFX.");
    var isOfx = /<OFX>|OFXHEADER/i.test(text.slice(0, 2000));
    var p = isOfx ? readOfx(text) : readCsv(text);
    if (!p || !p.rows.length) return fail("Não encontrei compras nesse arquivo. Confira se é a fatura em CSV ou OFX.");

    var payments = 0;
    var rows = p.rows.filter(function (r) { if (PAGAMENTO.test(norm(r.name))) { payments++; return false; } return true; });
    if (!rows.length) return fail("O arquivo só tem pagamentos, nenhuma compra.");
    /* cada banco usa um sinal para compra: o que aparece mais é o gasto, o outro é estorno */
    var neg = rows.filter(function (r) { return r.value < 0; }).length, pos = rows.length - neg;
    var sign = neg > pos || (neg === pos && isOfx) ? -1 : 1;
    if (p.kind === "conta") sign = -1; // extrato de conta: só as saídas são gastos
    rows.forEach(function (r) { r.value = Math.round(r.value * sign * 100) / 100; });
    var credits = 0;
    if (p.kind === "conta") rows = rows.filter(function (r) { if (r.value < 0) { credits++; return false; } return true; });
    if (!rows.length) return fail("Não encontrei saídas nesse extrato.");

    var month = monthFromName(name), from = "nome";
    if (!month) { from = "datas"; month = rows.map(function (r) { return r.date; }).sort().pop().slice(0, 7); }
    return { ok: true, error: "", bank: detectBank(name, text, p), kind: p.kind, month: month, monthFrom: from, rows: rows, payments: payments, credits: credits };
  }

  /* ---- prints da fatura: interpreta o texto que a leitura de imagem devolveu ---- */
  var ABREV = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  var LIXO = /(^|\s)(total|limite|disponivel|vencimento|vence|fechamento|fecha em|fatura (atual|aberta|fechada|anterior|de)|melhor dia|pagar fatura|saldo|lancamentos futuros|parcelar fatura|ajustar limite|buscar|resumo)(\s|$|:)/;
  var VALOR = /(-\s*)?(?:r\s?[$s5]\s*)?(-\s*)?(\d{1,3}(?:[.\s]\d{3})*|\d+)\s?,\s?(\d{2})(?!\d)/i;
  function readDate(line, now) {
    var n = norm(line), m, d, mo, y, t;
    var mk = function (d, mo, y) { if (!(d >= 1 && d <= 31 && mo >= 1 && mo <= 12)) return ""; if (!y) { y = now.getFullYear(); if (mo > now.getMonth() + 2) y--; } return y + "-" + pad(mo) + "-" + pad(d); };
    if ((m = n.match(/^(hoje|ontem)\b/))) { t = new Date(now.getTime() - (m[1] === "ontem" ? 864e5 : 0)); return { date: mk(t.getDate(), t.getMonth() + 1, t.getFullYear()), len: m[0].length }; }
    if ((m = n.match(/^(\d{1,2})\s?\/\s?(\d{1,2})(?:\s?\/\s?(\d{2,4}))?(?!\d)/))) { y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : 0; d = mk(+m[1], +m[2], y); if (d) return { date: d, len: m[0].length }; }
    if ((m = n.match(/^(\d{1,2})\s*(?:de\s+)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\.?(?:\s*(?:de\s+)?(20\d{2}))?/))) { mo = ABREV.indexOf(m[2]) + 1; d = mk(+m[1], mo, m[3] ? +m[3] : 0); if (d) return { date: d, len: m[0].length }; }
    return null;
  }
  var clean = function (t) { return t.replace(/[|•·>»›<_=~]+/g, " ").replace(/\s+/g, " ").replace(/^[^A-Za-zÀ-ú0-9*]+|[^A-Za-zÀ-ú0-9*)\/]+$/g, "").trim(); };
  function printRows(text, now) {
    var rows = [], date = "", pending = "";
    String(text || "").split(/\r?\n/).forEach(function (raw) {
      var line = raw.trim(); if (!line) return;
      var dt = readDate(line, now);
      if (dt) { date = dt.date; line = line.slice(dt.len).replace(/^[\s,\-–]+/, ""); if (!line) return; }
      var pm = norm(line).match(/^(?:em\s+)?(?:parcela\s+)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})$/) || norm(line).match(/^parcela\s+(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/);
      if (pm && rows.length && !VALOR.test(line)) { rows[rows.length - 1].name += " " + pm[1] + "/" + pm[2]; return; }
      var v = line.match(VALOR);
      if (!v) { var t = clean(line); if (/[A-Za-zÀ-ú]{2}/.test(t) && !LIXO.test(norm(t))) pending = t; else if (LIXO.test(norm(t))) pending = ""; return; }
      var name = clean(line.slice(0, v.index) + " " + line.slice(v.index + v[0].length));
      if (!/[A-Za-zÀ-ú]{2}/.test(name)) name = pending;
      pending = "";
      if (!name || LIXO.test(norm(name)) || PAGAMENTO.test(norm(name))) return;
      var value = parseFloat(v[3].replace(/[.\s]/g, "") + "." + v[4]);
      if (!(value > 0)) return;
      if (v[1] || v[2] || /estorno/i.test(name)) value = -value;
      rows.push({ date: date || now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()), name: name.slice(0, 80), value: value, fitid: "" });
    });
    return rows;
  }
  /* vários prints da mesma lista costumam se sobrepor: cada compra fica na maior quantidade em que apareceu num print só */
  function readPrints(texts, now) {
    now = now || new Date();
    var out = [], have = {};
    texts.forEach(function (text) {
      var seen = {};
      printRows(text, now).forEach(function (r) {
        var k = r.date + "|" + norm(r.name) + "|" + r.value; seen[k] = (seen[k] || 0) + 1;
        if (seen[k] > (have[k] || 0)) { have[k] = seen[k]; out.push(r); }
      });
    });
    var b = null, all = norm(texts.join(" "));
    BANKS.forEach(function (x) { if (!b && ["nubank", "itau", "bradesco", "santander", "mercadopago", "picpay"].indexOf(x.k) >= 0 && x.k !== "nubank" && x.re.test(all)) b = x; });
    if (!b && /nubank|nu pagamentos|roxinho/.test(all)) b = BANKS[0];
    if (!out.length) return { ok: false, error: "Não achei compras no print. Tire o print da lista de compras da fatura, com os nomes e valores aparecendo.", rows: [] };
    var month = now.getFullYear() + "-" + pad(now.getMonth() + 1);
    return { ok: true, error: "", print: true, bank: b ? b.l : "", kind: "cartao", month: month, monthFrom: "print", rows: out, payments: 0, credits: 0 };
  }

  var api = { readPrints: readPrints, read: read, monthFromName: monthFromName, money: money, bank: bank };
  root.RotinoFatura = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
