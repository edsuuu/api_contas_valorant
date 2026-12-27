import LoginLimiter from './loginLimiter';

const MAX_KEYS = 50_000;

describe('teto do limitador', () => {
    let now = 0;

    const fill = (limiter: LoginLimiter) => {
        for (let index = 0; index < MAX_KEYS; index++) limiter.allow(`chave-${index}`);
    };

    beforeEach(() => {
        now = 0;
        jest.spyOn(Date, 'now').mockImplementation(() => now);
    });

    afterEach(() => jest.restoreAllMocks());

    it('cheio, recusa chave nova e não cresce', () => {
        const limiter = new LoginLimiter(3);
        fill(limiter);

        expect(limiter.allow('nova')).toBe(false);
        expect(limiter['attempts'].size).toBe(MAX_KEYS);
        expect(limiter.allow('chave-0')).toBe(true);
    });

    it('encher não apaga o bloqueio nem a contagem de quem já estava', () => {
        const limiter = new LoginLimiter(3);
        for (let index = 0; index < 4; index++) limiter.allow('bloqueada');
        for (let index = 0; index < 3; index++) limiter.allow('no limite');
        fill(limiter);

        expect(limiter.allow('bloqueada')).toBe(false);
        expect(limiter.allow('no limite')).toBe(false);
    });

    it('descarta o que venceu e volta a aceitar chave nova', () => {
        const limiter = new LoginLimiter(3);
        fill(limiter);
        now = 15 * 60 * 1000 - 1;
        expect(limiter.allow('nova')).toBe(false);
        now++;

        expect(limiter.allow('nova')).toBe(true);
        expect(limiter['attempts'].size).toBe(1);
    });
});
