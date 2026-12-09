# Servidor do Rotino

Servidor do Rotino. Node 20 ou mais novo; só o store Postgres usa uma dependência (`pg`).
Faz três coisas: cadastro e login por e-mail e senha, login com Google, e guardar os dados de cada pessoa.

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
`store-postgres.example.mjs` mostra o formato com Postgres. Ele não foi testado, então confira antes de usar.

## Login com Google

1. Em console.cloud.google.com, crie um *ID do cliente OAuth* do tipo *Aplicativo da Web*.
2. Em *Origens JavaScript autorizadas*, coloque o endereço do site (e `http://localhost:3000` para testar).
3. Coloque o Client ID em `GOOGLE_CLIENT_ID` (servidor) e em `googleClientId` (`assets/config.js`).

O navegador recebe um token do Google, o servidor confere com o Google se ele é válido e para este app, e só então cria a sessão.
Se o e-mail já tem conta (por senha ou por Google), o Google entra nessa mesma conta. O contrário não vale: quem se cadastrou só com Google não define senha depois.

## Contrato da API

Se preferir escrever o seu backend em outra linguagem, é só seguir isto. Tudo em JSON, token no cabeçalho `Authorization: Bearer ...`.

| Método e rota | Corpo | Resposta |
|---|---|---|
| `POST /api/auth/signup` | `{email, password}` | `{token, user}` ou 409 se o e-mail já existe |
| `POST /api/auth/login` | `{email, password}` | `{token, user}` ou 401 |
| `POST /api/auth/google` | `{idToken}` | `{token, user}` |
| `GET /api/me` | | `{user}` ou 401 |
| `GET /api/data` | | `{data, updated_at}` ou `{data: null}` |
| `PUT /api/data` | `{data}` | `{updated_at}` |
| `GET /api/preview?url=...` | | `{ok, name, image, cash, n, pv}`: lê a página de um produto (metas de compra). Só para quem está logado, 40 por 10 minutos |

`user` é `{id, email, name}`. O app guarda o token em `localStorage` (`rotino-token`).

## O que este servidor não faz

- Não envia e-mail: não há confirmação de cadastro, "esqueci a senha" nem link mágico. Esses botões somem da tela de entrada no modo `api`. Para isso, acrescente um serviço de e-mail.
- O limite de tentativas de login fica na memória do processo (20 a cada 15 minutos por IP). Atrás de um proxy, configure o proxy para repassar o IP real ou limite lá.
- Sem HTTPS próprio. Use o do host ou um proxy (Caddy, Nginx, Cloudflare).
