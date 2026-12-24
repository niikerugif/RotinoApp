# Servidor do Rotino

Servidor do Rotino. Node 20 ou mais novo; só o store Postgres usa uma dependência (`pg`).
Faz cadastro e login por e-mail e senha, login com Google, guarda os dados de cada pessoa e avisa quando uma conta está para vencer.

```
cp .env.example .env        # na raiz do projeto; defina AUTH_SECRET
node --env-file=.env server/server.mjs
```

Em `assets/config.js`:

```js
window.ROTINO_CONFIG = { provider: "api", apiUrl: "/api", googleClientId: "" };
```

Com `SERVE_STATIC=1` o próprio servidor entrega o site, então site e API ficam no mesmo endereço e `apiUrl: "/api"` basta.
Se o site ficar em outro host (Vercel, Netlify), use o endereço completo da API em `apiUrl` e coloque o endereço do site em `ALLOWED_ORIGINS`.

## Banco de dados

Escolha com `STORE` no `.env`:

| STORE | O que usa |
|---|---|
| `file` | um arquivo JSON em `DATA_DIR`. Padrão, para testar e uso pessoal |
| `sqlite` | SQLite via `node:sqlite` (Node 22.5+), um arquivo em `DATA_DIR` |
| `./meu-store.mjs` | qualquer banco: Postgres, MySQL, Mongo, o que você quiser |

Um store é um arquivo que exporta `default async function (dir)` devolvendo cinco funções async:
`getUserByEmail(email)`, `getUserById(id)`, `createUser({id,email,name,hash})`, `getData(userId)` e `putData(userId, data)`.
`store-postgres.mjs`, usado na Upbase, é um exemplo completo com Postgres.
Para a pessoa poder excluir a conta, o store precisa também de `deleteUser(id)`, que apaga o usuário, os dados e os avisos dele. Sem ela, a rota responde 501.

## Login com Google

1. Em console.cloud.google.com, crie um *ID do cliente OAuth* do tipo *Aplicativo da Web*.
2. Em *Origens JavaScript autorizadas*, coloque o endereço do site (e `http://localhost:3000` para testar).
3. Coloque o Client ID em `GOOGLE_CLIENT_ID` (servidor) e em `googleClientId` (`assets/config.js`).

O navegador recebe um token do Google, o servidor confere com o Google se ele é válido e para este app, e só então cria a sessão.
Se o e-mail já tem conta (por senha ou por Google), o Google entra nessa mesma conta. O contrário não vale: quem se cadastrou só com Google não define senha depois.

## Aviso de conta vencendo

O servidor confere a cada 10 minutos e, das 9h às 21h no fuso de cada aparelho, manda no máximo uma notificação por dia com as contas fixas não pagas que vencem hoje ou amanhã. Contas no cartão ficam de fora, e o texto não mostra valores.
Não há nada para configurar: as chaves saem do `AUTH_SECRET` (`push.mjs`). Precisa de HTTPS e de um servidor que fique ligado. No iPhone, só funciona com o app instalado na Tela de Início.
Um store próprio precisa de mais quatro funções: `putPush`, `listPush`, `markPush` e `delPush`. Sem elas, o recurso não aparece no app.

## Contrato da API

Se preferir escrever o seu backend em outra linguagem, é só seguir isto. Tudo em JSON, token no cabeçalho `Authorization: Bearer ...`.

| Método e rota | Corpo | Resposta |
|---|---|---|
| `POST /api/auth/signup` | `{email, password}` | `{token, user}` ou 409 se o e-mail já existe |
| `POST /api/auth/login` | `{email, password}` | `{token, user}` ou 401 |
| `POST /api/auth/google` | `{idToken}` | `{token, user}` |
| `GET /api/me` | | `{user}` ou 401 |
| `POST /api/me/delete` | `{email}` | apaga a conta e os dados, sem volta. `email` precisa ser o da conta: 400 se não for |
| `GET /api/data` | | `{data, updated_at}` ou `{data: null}`. Com `?since=<updated_at>` e nada novo: `{same: true}` |
| `PUT /api/data` | `{data, base}` | `{updated_at}`. `base` é o `updated_at` que o aparelho viu por último (`""` se nenhum). Se outro aparelho gravou depois: 409 com `{data, updated_at}` atuais, e o app junta as duas versões. Sem `base`, grava por cima |
| `GET /api/push/key` | | `{key}`: chave pública dos avisos, vazia se o store não der suporte |
| `POST /api/push/on` | `{sub, tz, hello}` | liga o aviso de conta vencendo neste aparelho |
| `POST /api/push/off` | `{endpoint}` | desliga |
| `GET /api/preview?url=...` | | `{ok, name, image, cash, n, pv}`: lê a página de um produto (metas de compra). Só para quem está logado, 40 por 10 minutos |

`user` é `{id, email, name}`. O app guarda o token em `localStorage` (`rotino-token`).

## O que este servidor não faz

- Não envia e-mail: não há confirmação de cadastro, "esqueci a senha" nem link mágico. Esses botões somem da tela de entrada no modo `api`. Para isso, acrescente um serviço de e-mail.
- O limite de tentativas de login fica na memória do processo (20 a cada 15 minutos por IP). Atrás de um proxy, configure o proxy para repassar o IP real ou limite lá.
- Sem HTTPS próprio. Use o do host ou um proxy (Caddy, Nginx, Cloudflare).
