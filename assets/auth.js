const $ = s => document.querySelector(s);
const cfg = window.ROTINO_CONFIG || {};
const B = window.RotinoBackend || { enabled: false, caps: {} };
const ready = !!B.enabled;
const APP = "/app/";
let mode = new URLSearchParams(location.search).get("modo") === "cadastro" ? "up" : "in";

const msg = (t, kind) => { const m = $("#msg"); m.textContent = t || ""; m.hidden = !t; m.className = "alert" + (kind ? " " + kind : ""); };
const busy = on => document.querySelectorAll("#go,#g,#forgot,#magic").forEach(b => b.disabled = on);
function paint() {
  const up = mode === "up";
  $("#t-in").setAttribute("aria-selected", String(!up)); $("#t-up").setAttribute("aria-selected", String(up));
  $("#ttl").textContent = up ? "Criar sua conta" : "Entrar no Rotino";
  $("#sub").textContent = up ? "Leva menos de um minuto." : "Que bom ver você de novo.";
  $("#go").textContent = up ? "Criar conta" : "Entrar";
  $("#pw").autocomplete = up ? "new-password" : "current-password";
  $("#forgot").hidden = up; msg("");
}
$("#t-in").onclick = () => { mode = "in"; paint(); };
$("#t-up").onclick = () => { mode = "up"; paint(); };
paint();

const friendly = e => {
  console.error("auth:", e);
  const m = String((e && (e.code || "") + " " + (e.message || e)) || e || "");
  if (/email_address_invalid|is invalid/i.test(m)) return "Esse e-mail não foi aceito. Confira se está certo.";
  if (/over_email_send_rate_limit|email rate limit/i.test(m)) return "Muitos e-mails enviados agora. Espere alguns minutos e tente de novo.";
  if (/provider is not enabled|unsupported provider/i.test(m)) return "O login com Google ainda não está ativado.";
  if (/failed to fetch|network/i.test(m)) return "Sem conexão com o servidor. Verifique sua internet.";
  if (/invalid login/i.test(m)) return "E-mail ou senha incorretos.";
  if (/already registered|already been registered/i.test(m)) return "Esse e-mail já tem conta. Use Entrar.";
  if (/email not confirmed/i.test(m)) return "Confirme seu e-mail pelo link que enviamos e tente de novo.";
  if (/rate limit|too many/i.test(m)) return "Muitas tentativas. Espere um pouco e tente de novo.";
  if (/exists|taken|conflict/i.test(m)) return "Esse e-mail já tem conta. Use Entrar.";
  if (/credentials|unauthorized|401/i.test(m)) return "E-mail ou senha incorretos.";
  if (/password|weak|short/i.test(m)) return "A senha precisa ter pelo menos 8 caracteres.";
  return "Não deu certo agora. Tente de novo em instantes.";
};

if (!ready) {
  const off = () => msg("O login está indisponível no momento. Tente de novo em instantes.", "err");
  $("#g").onclick = off; $("#forgot").onclick = off; $("#magic").onclick = off;
  $("#f").addEventListener("submit", e => { e.preventDefault(); off(); });
  off();
} else {
  if (!B.caps.magic) $("#magic").hidden = true;
  if (!B.caps.reset) $("#forgot").hidden = true;
  if (!B.caps.google) { const g = $("#g"); const sep = g.nextElementSibling; g.hidden = true; if (sep && sep.classList.contains("or")) sep.hidden = true; }
  B.onRecovery(() => { $("#v-main").hidden = true; $("#v-new").hidden = false; });
  const u0 = await B.getUser().catch(() => null);
  if (u0 && !location.hash.includes("type=recovery")) location.replace(APP);

  if (B.caps.google) B.google($("#g"), () => location.replace(APP), e => { msg(friendly(e), "err"); busy(false); });
  $("#f").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("#em").value.trim(), password = $("#pw").value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return msg("Digite um e-mail válido.", "err");
    if (password.length < 8) return msg("A senha precisa ter pelo menos 8 caracteres.", "err");
    busy(true); msg("");
    try {
      if (mode === "up") {
        const r = await B.signUp(email, password);
        if (r.session) return location.replace(APP);
        msg("Quase lá. Enviamos um link de confirmação para o seu e-mail.", "ok"); busy(false);
      } else {
        await B.signIn(email, password); location.replace(APP);
      }
    } catch (err) { msg(friendly(err), "err"); busy(false); }
  });
  $("#magic").onclick = async () => {
    const email = $("#em").value.trim(); if (!/^\S+@\S+\.\S+$/.test(email)) return msg("Digite seu e-mail para receber o link.", "err");
    busy(true);
    try { await B.magic(email); msg("Link enviado. Abra seu e-mail neste aparelho.", "ok"); } catch (err) { msg(friendly(err), "err"); }
    busy(false);
  };
  $("#forgot").onclick = async () => {
    const email = $("#em").value.trim(); if (!/^\S+@\S+\.\S+$/.test(email)) return msg("Digite seu e-mail e toque em Esqueci a senha.", "err");
    busy(true);
    try { await B.reset(email); msg("Enviamos um link para redefinir sua senha.", "ok"); } catch (err) { msg(friendly(err), "err"); }
    busy(false);
  };
  $("#v-new").addEventListener("submit", async e => {
    e.preventDefault(); const p = $("#np").value; if (p.length < 8) return msg("A senha precisa ter pelo menos 8 caracteres.", "err");
    try { await B.updatePassword(p); location.replace(APP); } catch (err) { msg(friendly(err), "err"); }
  });
}
