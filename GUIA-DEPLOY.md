# Guia de deploy

O Rotino roda em um container só: o servidor Node (`server/`) entrega o site (HTML, CSS e JavaScript puros, sem build) e a API em `/api`. A hospedagem é na [Upbase](https://upbase.dev), com banco Postgres do próprio projeto.

Em `assets/config.js` fica a única configuração do site: `provider: "api"` e `apiUrl: "/api"` (mesmo domínio). O Rotino sempre exige conta.

## O que o servidor faz e não faz

| | |
|---|---|
| Login com e-mail e senha | sim |
| Login com Google | sim (opcional, veja abaixo) |
| Confirmação de e-mail, esqueci a senha, link mágico | não (o servidor não envia e-mail) |
| Banco | Postgres (`server/store-postgres.mjs`) |

Detalhes das variáveis, do login com Google e do contrato da API estão em [server/README.md](server/README.md).

## Publicar na Upbase

1. Coloque o código num repositório do GitHub.
2. Crie um projeto na Upbase e ligue o repositório. Cada push na branch ligada publica sozinho.
3. Crie um banco **Postgres** no projeto. A Upbase grava a conexão na variável `DATABASE_URL`, com backup diário.
4. Grave a variável secreta `AUTH_SECRET` (um texto aleatório com pelo menos 32 caracteres). Nunca coloque esse valor no repositório.
5. Publique. O `Dockerfile` da raiz instala as dependências, usa `STORE=./server/store-postgres.mjs` e escuta na porta 3000. As tabelas são criadas sozinhas na primeira subida.

Variáveis do servidor:

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | conexão do Postgres (a Upbase preenche) |
| `AUTH_SECRET` | assina os tokens de login (obrigatória, secreta) |
| `GOOGLE_CLIENT_ID` | só se usar login com Google |
| `ALLOWED_ORIGINS` | só se o site ficar em outro domínio que a API |

### Login com Google (opcional)

Siga a seção "Login com Google" de [server/README.md](server/README.md). Depois grave o Client ID em `GOOGLE_CLIENT_ID` (variável do projeto) e em `googleClientId` no `assets/config.js`.

### Domínio próprio

Adicione o domínio no projeto da Upbase e aponte o DNS como ela indicar. O HTTPS vem junto.

## Rodar localmente

```
cp .env.example .env     # defina AUTH_SECRET
node --env-file=.env server/server.mjs
```

Com `STORE=file` (padrão do `.env.example`) ou `STORE=sqlite`, não precisa de banco. Para testar com Postgres: `cd server && npm install`, depois `STORE=./server/store-postgres.mjs` e `DATABASE_URL=postgres://...` no `.env`. Com Docker: `docker compose up -d`.

## Depois de publicar

- Em `index.html`, troque `og:image` e `twitter:image` por endereço completo (`https://seudominio.com/assets/og.png`). Sem isso a prévia do link não aparece.
- Abra o site no celular: o navegador oferece instalar o app. No iPhone é Compartilhar > Adicionar à Tela de Início. O instalável só aparece em HTTPS.
- Escreva termos de uso e política de privacidade antes de divulgar. O app guarda dados financeiros e de saúde.

## Como o app salva

- `/app/` exige login e salva sozinho depois de cada mudança e ao sair da aba.
- No primeiro login, os dados que a pessoa já tinha no navegador sobem para a conta.
- Ao sair ou trocar de conta, a cópia local é descartada, para não vazar dados em navegador compartilhado.
- Se duas abas ou aparelhos editarem ao mesmo tempo, o app junta as mudanças dos dois. Só quando o mesmo campo do mesmo item muda nos dois vale o último que salvou.
- Em Configurações > Conta, a pessoa pode excluir a conta. Isso apaga os dados do servidor e não tem volta.
- O backup em arquivo (perfil > Backup) funciona com ou sem conta.

## Identidade visual

Cores e tipografia vêm de `assets/tokens.css`. Poppins nos textos e tema escuro como principal. O ícone da aba muda com o modo claro ou escuro do navegador, e a cor da barra do celular acompanha o tema do app. O ícone instalado na tela inicial é um só (escuro).
