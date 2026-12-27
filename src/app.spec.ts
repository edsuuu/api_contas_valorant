import { format } from 'util';
import { AddressInfo } from 'net';
import { Server } from 'http';
import { Express } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import UserModel, { IUser } from './models/UserModel';
import ContaModel from './models/ContaModel';

const mockDatabase = { url: '' };
jest.mock('./config/db', () => ({ __esModule: true, default: mockDatabase }));

const PASSWORD = 'senha-de-teste';
const ORIGIN = 'https://contas.exemplo.test';

let mongo: MongoMemoryServer;
let server: Server;
let admin: IUser;
let ana: IUser;
let bia: IUser;

const createUser = (login: string, permission: string) => UserModel.create({ nome: `Pessoa ${login}`, email: `${login}@exemplo.test`, login, password: PASSWORD, permission });
const createAccount = (login_conta: string, owner?: unknown) => ContaModel.create({ dono_conta: 'Neblina', login_conta, senha_conta: 'segredo-1', owner });
const tokenOf = (user: IUser) => jwt.sign({ id: user.id, login: user.login, permission: user.permission }, process.env.TOKEN_SECRET as string);

async function call(method: string, path: string, options: { as?: IUser; body?: unknown; headers?: Record<string, string> } = {}) {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...(options.as && { Authorization: `Bearer ${tokenOf(options.as)}` }), ...options.headers },
        body: typeof options.body === 'string' ? options.body : JSON.stringify(options.body),
        signal: AbortSignal.timeout(3000),
    });
    const text = await response.text();
    const isJson = response.headers.get('content-type')?.includes('json');
    return { status: response.status, headers: response.headers, text, body: isJson ? JSON.parse(text) : null };
}

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    mockDatabase.url = mongo.getUri('contas');
    Object.assign(process.env, { TOKEN_SECRET: 'segredo-de-teste', TOKEN_EXPIRATION: '1h', CORS_ORIGINS: `${ORIGIN}, http://localhost:5173`, TRUST_PROXY_HOPS: '1' });

    const app: Express = (await import('./app')).default;
    await mongoose.connection.asPromise();
    await Promise.all([UserModel.init(), ContaModel.init()]);
    server = app.listen(0);
}, 120000);

afterAll(async () => {
    server?.close();
    await mongoose.disconnect();
    await mongo?.stop();
});

beforeEach(async () => {
    await Promise.all([UserModel.deleteMany({}), ContaModel.deleteMany({})]);
    admin = await createUser('admin', 'admin');
    ana = await createUser('ana', 'user');
    bia = await createUser('bia', 'user');
});

describe('login', () => {
    it('entrega o token e os dados que a tela guarda', async () => {
        const { status, body } = await call('POST', '/login', { body: { login: 'ana', password: PASSWORD, prevPath: '/' } });

        expect(status).toBe(200);
        expect(jwt.verify(body.token, process.env.TOKEN_SECRET as string)).toMatchObject({ id: ana.id, permission: 'user' });
        expect(body.user).toEqual({ id: ana.id, nome: 'Pessoa ana', login: 'ana', email: 'ana@exemplo.test', permission: 'user' });
    });

    it.each([
        ['login em objeto', { login: { $gt: '' }, password: PASSWORD }],
        ['login em lista', { login: ['ana'], password: PASSWORD }],
        ['senha em objeto', { login: 'ana', password: { a: 1 } }],
        ['senha em número', { login: 'ana', password: 123456 }],
        ['corpo vazio', {}],
    ])('recusa %s com 401 e continua no ar', async (_name, body) => {
        expect((await call('POST', '/login', { body })).status).toBe(401);
        expect((await call('GET', '/')).status).toBe(200);
    });

    it('responde 400 em JSON quando o corpo não é JSON válido', async () => {
        const { status, body } = await call('POST', '/login', { body: '{"login":' });

        expect(status).toBe(400);
        expect(body).toEqual({ errors: ['Pedido inválido'] });
    });

    it('responde 500 quando o banco falha', async () => {
        const failure = jest.spyOn(UserModel, 'findOne').mockImplementation(() => {
            throw new Error('banco fora');
        });
        const silence = jest.spyOn(console, 'error').mockImplementation();

        const { status } = await call('POST', '/login', { body: { login: 'ana', password: PASSWORD } });
        failure.mockRestore();
        silence.mockRestore();

        expect(status).toBe(500);
    });

    it('bloqueia a décima primeira tentativa, mesmo com tentativas simultâneas, sem travar outro endereço', async () => {
        await createUser('alvo', 'user');
        const attempt = (password: string, address: string) => call('POST', '/login', { body: { login: 'alvo', password }, headers: { 'X-Forwarded-For': address } });

        const statuses = (await Promise.all(Array.from({ length: 12 }, () => attempt('errada-1', '203.0.113.1')))).map(({ status }) => status);

        expect(statuses.filter((status) => status === 401)).toHaveLength(10);
        expect(statuses.filter((status) => status === 429)).toHaveLength(2);
        expect((await attempt(PASSWORD, '203.0.113.1')).status).toBe(429);
        expect((await attempt(PASSWORD, '203.0.113.2')).status).toBe(200);
    });

    it('limita as tentativas num mesmo login vindas de vários endereços', async () => {
        const statuses: number[] = [];
        for (let index = 0; index < 101; index++) {
            const { status } = await call('POST', '/login', { body: { login: 'inexistente', password: PASSWORD }, headers: { 'X-Forwarded-For': `198.51.100.${index}` } });
            statuses.push(status);
        }

        expect(statuses[99]).toBe(401);
        expect(statuses[100]).toBe(429);
    });

    it('limita as tentativas de um mesmo IP em logins diferentes, e entrar com sucesso não zera essa contagem', async () => {
        const attempt = (login: string, address: string) => call('POST', '/login', { body: { login, password: PASSWORD }, headers: { 'X-Forwarded-For': address } });
        const statuses: number[] = [];
        for (let index = 0; index < 99; index++) {
            const { status } = await attempt(`inexistente-${index}`, `10.0.0.${index}, 203.0.113.9`);
            statuses.push(status);
        }

        expect(new Set(statuses)).toEqual(new Set([401]));
        expect((await attempt('ana', '203.0.113.9')).status).toBe(200);
        expect((await attempt('ana', '203.0.113.9')).status).toBe(429);
        expect((await attempt('ana', '203.0.113.10')).status).toBe(200);
    });

    it.each([
        ['IPv6 da mesma rede, abreviado ou por extenso', '2001:db8:0:1::5', '2001:0DB8:0000:0001:aaaa:bbbb:cccc:dddd', '2001:db8:0:2::5'],
        ['IPv4 escrito dentro de IPv6 e IPv4 puro', '::ffff:203.0.113.20', '203.0.113.20', '::ffff:203.0.113.21'],
    ])('os dois limites por endereço somam %s', async (_name, first, second, other) => {
        const attempt = async (login: string, address: string) => (await call('POST', '/login', { body: { login, password: PASSWORD }, headers: { 'X-Forwarded-For': address } })).status;
        const sameLogin = `mesmo-${first}`;

        for (let index = 0; index < 10; index++) expect(await attempt(sameLogin, index % 2 ? first : second)).toBe(401);
        expect(await attempt(sameLogin, first)).toBe(429);
        expect(await attempt(sameLogin, second)).toBe(429);
        expect(await attempt(sameLogin, other)).toBe(401);

        for (let index = 0; index < 88; index++) expect(await attempt(`${first}-${index}`, index % 2 ? first : second)).toBe(401);
        expect(await attempt('ana', first)).toBe(429);
        expect(await attempt('ana', second)).toBe(429);
        expect(await attempt('ana', other)).toBe(200);
    });
});

describe('rotas sem login', () => {
    it.each([
        ['GET', '/contas'],
        ['GET', '/contas/65f000000000000000000001'],
        ['POST', '/contas'],
        ['PUT', '/contas/65f000000000000000000001'],
        ['DELETE', '/contas/65f000000000000000000001'],
        ['GET', '/user/65f000000000000000000001'],
        ['PUT', '/user/edit/'],
        ['DELETE', '/user/'],
        ['GET', '/admin/users'],
        ['GET', '/admin/logs'],
        ['GET', '/admin/dashboard'],
        ['GET', '/admin/user/65f000000000000000000001'],
        ['POST', '/admin/user/register/'],
        ['PUT', '/admin/user/edit/65f000000000000000000001'],
        ['DELETE', '/admin/user/65f000000000000000000001'],
    ])('%s %s responde 401', async (method, path) => {
        expect((await call(method, path)).status).toBe(401);
    });

    it('token sem identificação responde 401', async () => {
        const Authorization = `Bearer ${jwt.sign({ permission: 'user' }, process.env.TOKEN_SECRET as string)}`;

        expect((await call('GET', '/contas', { headers: { Authorization } })).status).toBe(401);
    });
});

describe('contas', () => {
    it('cada pessoa lista as próprias e o administrador lista todas', async () => {
        await createAccount('conta.ana', ana._id);
        await createAccount('conta.bia', bia._id);
        await createAccount('conta.antiga');
        const loginsSeenBy = async (user: IUser) => (await call('GET', '/contas', { as: user })).body.map((conta: { login_conta: string }) => conta.login_conta).sort();

        expect(await loginsSeenBy(ana)).toEqual(['conta.ana']);
        expect(await loginsSeenBy(bia)).toEqual(['conta.bia']);
        expect(await loginsSeenBy(admin)).toEqual(['conta.ana', 'conta.antiga', 'conta.bia']);
    });

    it.each(['de outra pessoa', 'sem dono'])('ninguém além do administrador lê, edita ou apaga conta %s', async (kind) => {
        const conta = await createAccount('conta.alheia', kind === 'sem dono' ? undefined : bia._id);
        const path = `/contas/${conta.id}`;

        const responses = [await call('GET', path, { as: ana }), await call('PUT', path, { as: ana, body: { senha_conta: 'trocada' } }), await call('DELETE', path, { as: ana })];

        expect(responses.map(({ status }) => status)).toEqual([404, 404, 404]);
        expect(responses.some(({ text }) => text.includes('segredo-1'))).toBe(false);
        expect((await ContaModel.findById(conta.id))?.senha_conta).toBe('segredo-1');

        expect((await call('GET', path, { as: admin })).body.senha_conta).toBe('segredo-1');
        expect((await call('PUT', path, { as: admin, body: { senha_conta: 'segredo-2' } })).status).toBe(200);
        expect((await call('DELETE', path, { as: admin })).status).toBe(200);
    });

    it('a conta nova pertence a quem cadastrou, que lê, edita e apaga', async () => {
        const created = await call('POST', '/contas/', { as: ana, body: { dono_conta: 'Jabuti', login_conta: 'jabuti', senha_conta: 'segredo-1', owner: bia.id } });
        expect(created.status).toBe(201);
        expect(created.body.conta_cadastrada).toEqual({ dono_conta: 'Jabuti', login_conta: 'jabuti' });

        const conta = await ContaModel.findOne({ login_conta: 'jabuti' });
        expect(String(conta?.get('owner'))).toBe(ana.id);

        const path = `/contas/${conta?.id}`;
        expect((await call('GET', path, { as: ana })).body).toMatchObject({ dono_conta: 'Jabuti', login_conta: 'jabuti', senha_conta: 'segredo-1' });
        expect((await call('PUT', path, { as: ana, body: { senha_conta: 'segredo-2' } })).body.conta_atualizada).toEqual({ dono_conta: 'Jabuti', login_conta: 'jabuti', senha_conta: 'segredo-2' });
        expect((await call('DELETE', path, { as: ana })).body.conta_deletada).toBe('jabuti');
    });

    it('a edição só grava os campos permitidos e valida os valores', async () => {
        const conta = await createAccount('conta.ana', ana._id);
        await createAccount('conta.bia', bia._id);
        const path = `/contas/${conta.id}`;

        await call('PUT', path, { as: ana, body: { dono_conta: 'Tucano', owner: bia.id, createdAt: '2001-01-01', $set: { owner: bia.id } } });
        const saved = await ContaModel.findById(conta.id);
        expect(saved?.dono_conta).toBe('Tucano');
        expect(String(saved?.get('owner'))).toBe(ana.id);
        expect(saved?.createdAt).toEqual(conta.createdAt);

        const short = await call('PUT', path, { as: ana, body: { senha_conta: 'x' } });
        expect([short.status, short.body]).toEqual([400, { errors: ['Campo senha tem que ter entre 3 a 20 caracteres'] }]);
        expect((await call('PUT', path, { as: ana, body: { senha_conta: { a: 1 } } })).status).toBe(400);
        expect((await call('PUT', path, { as: ana, body: { login_conta: 'conta.bia' } })).body.errors).toEqual(['Login já existe']);
        expect((await call('PUT', '/contas/nao-e-id', { as: ana, body: {} })).status).toBe(400);
    });

    it('editar uma conta sem dono não muda o que o documento já tinha', async () => {
        const { insertedId } = await ContaModel.collection.insertOne({ dono_conta: 'Antiga', login_conta: 'login-antigo-com-mais-de-vinte-letras', senha_conta: 'segredo-1' } as never);

        expect((await call('PUT', `/contas/${insertedId}`, { as: admin, body: { dono_conta: 'Atual', login_conta: 'login-antigo-com-mais-de-vinte-letras' } })).status).toBe(200);
        expect(await ContaModel.collection.findOne({ _id: insertedId })).toEqual({
            _id: insertedId,
            dono_conta: 'Atual',
            login_conta: 'login-antigo-com-mais-de-vinte-letras',
            senha_conta: 'segredo-1',
            updatedAt: expect.any(Date),
        });
    });
});

describe('administração', () => {
    it('excluir usuário apaga o escolhido e mantém o administrador', async () => {
        const { status, body } = await call('DELETE', `/admin/user/${ana.id}`, { as: admin });

        expect([status, body.usuario_deletado]).toEqual([200, 'ana@exemplo.test']);
        expect((await UserModel.find().sort('login')).map(({ login }) => login)).toEqual(['admin', 'bia']);
    });

    it('quem não é administrador recebe 403', async () => {
        expect((await call('DELETE', `/admin/user/${bia.id}`, { as: ana })).status).toBe(403);
    });

    it('a edição muda a permissão, valida e não aceita campo de fora da lista', async () => {
        const path = `/admin/user/edit/${ana.id}`;
        const edited = await call('PUT', path, { as: admin, body: { nome: 'Ana Nova', email: 'nova@exemplo.test', login: 'ana.nova', permission: 'admin', password_hash: 'x' } });

        expect(edited.body.usuario_atualizado).toEqual({ _id: ana.id, nome: 'Ana Nova', login: 'ana.nova', email: 'nova@exemplo.test' });
        const saved = await UserModel.findById(ana.id);
        expect([saved?.permission, saved?.password_hash]).toEqual(['admin', ana.password_hash]);

        expect((await call('PUT', path, { as: admin, body: { permission: 'dono' } })).status).toBe(400);
        expect((await call('PUT', path, { as: admin, body: { login: 'bia' } })).body.errors).toEqual(['Email ou login já existe']);
        expect((await call('PUT', '/admin/user/edit/65f000000000000000000001', { as: admin, body: {} })).status).toBe(404);
    });

    it('o cadastro cria o usuário, ignora campo de fora da lista e recusa senha inválida', async () => {
        const body = { nome: 'Caio', email: 'caio@exemplo.test', login: 'caio', password: PASSWORD, permission: '', password_hash: 'x' };
        const created = await call('POST', '/admin/user/register/', { as: admin, body });

        expect([created.status, created.body.novo_usuario.permission]).toEqual([201, 'user']);
        expect((await call('POST', '/login', { body: { login: 'caio', password: PASSWORD } })).status).toBe(200);

        for (const password of ['curta', { a: 1 }, undefined]) {
            const refused = await call('POST', '/admin/user/register/', { as: admin, body: { ...body, email: 'd@exemplo.test', login: 'davi', password } });
            expect([refused.status, refused.body]).toEqual([400, { errors: ['Campo senha tem que ter entre 6 a 30 caracteres'] }]);
        }
    });

    it('nenhum log traz o token', async () => {
        const token = tokenOf(admin);
        const lines: string[] = [];
        const spies = (['log', 'error', 'info'] as const).map((name) => jest.spyOn(console, name).mockImplementation((...values) => void lines.push(format(...values))));

        const { status, text } = await call('GET', '/admin/logs', { as: admin });
        spies.forEach((spy) => spy.mockRestore());

        expect(status).toBe(200);
        expect(lines.join('\n')).not.toContain(token);
        expect(text).not.toContain(token);
    });
});

describe('perfil', () => {
    it('a edição muda só o próprio cadastro e nunca a permissão', async () => {
        const { status } = await call('PUT', '/user/edit/', { as: ana, body: { nome: 'Ana Nova', permission: 'admin', password_hash: 'x', _id: bia.id } });
        const saved = await UserModel.findById(ana.id);

        expect(status).toBe(200);
        expect([saved?.nome, saved?.permission, saved?.password_hash]).toEqual(['Ana Nova', 'user', ana.password_hash]);
        expect((await UserModel.findById(bia.id))?.nome).toBe('Pessoa bia');
    });

    it('trocar a senha vale no login seguinte', async () => {
        expect((await call('PUT', '/user/edit/', { as: ana, body: { password: 'senha-nova' } })).status).toBe(200);
        expect((await call('POST', '/login', { body: { login: 'ana', password: 'senha-nova' } })).status).toBe(200);
        expect((await call('PUT', '/user/edit/', { as: ana, body: { password: 'curta' } })).status).toBe(400);
    });

    it('cada pessoa lê só o próprio cadastro', async () => {
        expect((await call('GET', `/user/${ana.id}`, { as: ana })).body.email).toBe('ana@exemplo.test');
        expect((await call('GET', `/user/${bia.id}`, { as: ana })).status).toBe(403);
        expect((await call('GET', `/user/${bia.id}`, { as: admin })).body.email).toBe('bia@exemplo.test');
    });

    it('excluir o próprio cadastro apaga só ele', async () => {
        expect((await call('DELETE', '/user/', { as: ana })).status).toBe(200);
        expect(await UserModel.countDocuments()).toBe(2);
    });
});

describe('CORS', () => {
    it.each([
        [ORIGIN, ORIGIN],
        ['http://localhost:5173', 'http://localhost:5173'],
        ['https://outro.exemplo.test', null],
    ])('origem %s recebe %s', async (origin, allowed) => {
        const { status, headers } = await call('OPTIONS', '/contas', { headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' } });

        expect([status, headers.get('access-control-allow-origin')]).toEqual([204, allowed]);
    });
});
