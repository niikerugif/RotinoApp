# Guia de deploy

O Rotino é uma pasta estática (HTML, CSS e JavaScript puros, sem build). O que muda de um caso para outro é onde ela fica hospedada e qual backend guarda as contas e os dados. As duas escolhas são independentes.

Em `assets/config.js` fica a única configuração. Sem backend preenchido, o login fica indisponível e o app não abre: o Rotino sempre exige conta.

## 1. Escolha o backend

| | Supabase | Servidor próprio (`server/`) |
|---|---|---|
| Login com e-mail e senha | sim | sim |
| Login com Google | sim | sim |
| Confirmação de e-mail, esqueci a senha, link mágico | sim | não |
| Banco | Postgres do Supabase | arquivo, SQLite ou qualquer banco que você ligar |
| Precisa de um servidor rodando | não | sim (Node 20+) |

### Supabase (uns 10 minutos)

1. Crie um projeto em supabase.com.
2. **SQL Editor > New query**: cole `supabase/schema.sql` e rode. Cria a tabela `rotino_data` com regras para cada pessoa ver só os próprios dados.
3. **Settings > API**: copie *Project URL* e a chave *anon public* para `assets/config.js` (`supabaseUrl`, `supabaseAnonKey`). Essa chave é pública por design.
4. **Authentication > Providers > Google**: ative. No Google Cloud, crie um *ID do cliente OAuth* do tipo *Aplicativo da Web* e use como URI de redirecionamento a que o Supabase mostra (termina em `/auth/v1/callback`). Cole Client ID e Secret no Supabase.
5. **Authentication > URL Configuration**: *Site URL* com o endereço final do site. Em *Redirect URLs*, adicione `https://seudominio.com/app/` e `https://seudominio.com/entrar/` (e `http://localhost:3000/**` para testar).
6. Opcional: em **Providers > Email**, deixe *Confirm email* ligado.

### Servidor próprio

Veja [server/README.md](server/README.md): variáveis, escolha do banco, login com Google e o contrato da API caso queira escrever o backend em outra linguagem.

## 2. Escolha onde hospedar

Em qualquer host, as páginas esperam estar na raiz do domínio (`/`, `/entrar/`, `/app/`, `/assets/`).

**Vercel.** Importe o repositório, framework *Other*, sem build. O `vercel.json` já cuida de cabeçalhos e URLs.

**Netlify ou Cloudflare Pages.** Publique a raiz, sem build. O `netlify.toml` traz os cabeçalhos.

**GitHub Pages.** Funciona com domínio próprio ou em `usuario.github.io` (repositório com esse nome). Em um repositório de projeto (`usuario.github.io/rotino/`) os caminhos absolutos quebram.

**Servidor próprio, Docker ou VPS.** Um container entrega o site e a API juntos:

```
cp .env.example .env     # defina AUTH_SECRET
docker compose up -d
```

Sem Docker: `node --env-file=.env server/server.mjs`. Coloque um HTTPS na frente (Caddy, Nginx ou o proxy do host).

**Site em um host e API em outro.** Em `config.js`, `apiUrl` com o endereço completo da API, e no servidor `ALLOWED_ORIGINS` com o endereço do site.

## 3. Depois de publicar

- Em `index.html`, troque `og:image` e `twitter:image` por endereço completo (`https://seudominio.com/assets/og.png`). Sem isso a prévia do link não aparece.
- Abra o site no celular: o navegador oferece instalar o app. No iPhone é Compartilhar > Adicionar à Tela de Início. O instalável só aparece em HTTPS.
- Escreva termos de uso e política de privacidade antes de divulgar. O app guarda dados financeiros e de saúde.

## Como o app salva

- Com backend configurado, `/app/` exige login e salva sozinho depois de cada mudança e ao sair da aba.
- No primeiro login, os dados que a pessoa já tinha no navegador sobem para a conta.
- Ao sair ou trocar de conta, a cópia local é descartada, para não vazar dados em navegador compartilhado.
- Se duas abas ou aparelhos editarem ao mesmo tempo, vale a última gravação.
- O backup em arquivo (perfil > Backup) funciona com ou sem conta.

## Identidade visual

Cores e tipografia vêm de `assets/tokens.css`. Poppins nos textos e tema escuro como principal. O ícone da aba muda com o modo claro ou escuro do navegador, e a cor da barra do celular acompanha o tema do app. O ícone instalado na tela inicial é um só (escuro).
