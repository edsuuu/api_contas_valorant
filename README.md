# API Contas Valorant

API em Node.js, Express e MongoDB que guarda contas de Valorant. A tela fica em [AccontsValorant](https://github.com/edsuuu/AccontsValorant).

## Como rodar

Precisa de Node.js 24 e de um MongoDB.

```bash
git clone https://github.com/edsuuu/api_contas_valorant.git
cd api_contas_valorant
npm install
cp .env.example .env
npm run dev
```

Antes do último comando, preencha o `.env`:

| Variável | Para que serve |
| --- | --- |
| `PORT` | Porta da API. A tela espera `3001`. |
| `DB_URL` | Endereço completo do MongoDB. |
| `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_HOST` | Usadas quando `DB_URL` está vazia, para montar o endereço do cluster do Atlas escrito em `src/config/db.ts`. |
| `TOKEN_SECRET` | Chave que assina o login. Gere uma com `openssl rand -hex 32`. |
| `TOKEN_EXPIRATION` | Quanto tempo o login vale, por exemplo `7d`. |
| `CORS_ORIGINS` | Endereços de onde a tela pode chamar a API, separados por vírgula. Vazia, vale `http://localhost:3000` e `http://localhost:5173`. |
| `TRUST_PROXY_HOPS` | Quantos proxies ficam na frente da API. Sem proxy, `0`. O limite de tentativas de login usa esse número para saber o endereço de cada pessoa. |

Em produção: `npm run build` e `npm start`.

## Primeiro administrador

A API não tem cadastro aberto: o administrador cadastra as outras pessoas pela tela. O primeiro é criado direto no banco. Gere o hash da senha, que precisa ter de 6 a 29 caracteres:

```bash
node -p "require('bcryptjs').hashSync('sua-senha', 10)"
```

E grave o usuário pelo `mongosh`:

```js
db.users.insertOne({ nome: 'Seu nome', email: 'voce@exemplo.com', login: 'admin', permission: 'admin', password_hash: 'o hash gerado' })
```

## Quem vê cada conta

- Cada pessoa vê, edita e apaga só as contas que cadastrou.
- O administrador vê, edita e apaga todas.
- Conta sem o campo `owner` aparece só para o administrador.

As contas cadastradas antes desse campo existir estão sem dono. Para atribuí-las, pelo `mongosh`:

1. Veja o `_id` de cada pessoa: `db.users.find({}, { login: 1 })`
2. Veja as contas sem dono: `db.contas.find({ owner: { $exists: false } }, { dono_conta: 1, login_conta: 1 })`
3. Grave o dono de cada conta: `db.contas.updateOne({ login_conta: 'login da conta' }, { $set: { owner: ObjectId('_id da pessoa') } })`

Se todas forem da mesma pessoa, o terceiro passo é um comando só: `db.contas.updateMany({ owner: { $exists: false } }, { $set: { owner: ObjectId('_id da pessoa') } })`

## Rotas

Todas começam com `/api` e, fora `/` e `/login`, pedem o cabeçalho `Authorization: Bearer <token>`.

| Rota | O que faz |
| --- | --- |
| `POST /login` | Entra e devolve o token. |
| `GET /contas`, `GET /contas/:id` | Lista ou mostra contas. |
| `POST /contas`, `PUT /contas/:id`, `DELETE /contas/:id` | Cadastra, edita ou apaga uma conta. |
| `GET /user/:id` | Mostra o próprio cadastro. |
| `PUT /user/edit/`, `DELETE /user/` | Edita ou apaga o próprio cadastro. |
| `GET /admin/users`, `GET /admin/user/:id` | Lista ou mostra usuários. Só administrador. |
| `POST /admin/user/register/`, `PUT /admin/user/edit/:id`, `DELETE /admin/user/:id` | Cadastra, edita ou apaga um usuário. Só administrador. |
| `GET /admin/logs` | Mostra os logs. Só administrador. |

## Testes

```bash
npm test
```

Os testes sobem a API com um MongoDB em memória, sem tocar no banco de verdade. Na primeira vez, o `mongodb-memory-server` baixa o MongoDB. O GitHub Actions roda o lint, o build e os testes em cada PR.
