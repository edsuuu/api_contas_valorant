const WINDOW_MS = 15 * 60 * 1000;
const MAX_KEYS = 50_000;

// ponytail: contagem na memória do processo; zera ao reiniciar e não é dividida entre instâncias. Com mais de uma instância, guardar no MongoDB com índice TTL.
// Cheio, o mapa recusa chave nova em vez de descartar uma que ainda vale: descartar apagaria a contagem dela antes da hora.
class LoginLimiter {
    private attempts = new Map<string, { count: number; expiresAt: number }>();

    constructor(private readonly max: number) {}

    allow(key: string): boolean {
        const now = Date.now();

        for (const [oldKey, { expiresAt }] of this.attempts) {
            if (expiresAt > now) break;
            this.attempts.delete(oldKey);
        }

        if (this.attempts.size >= MAX_KEYS && !this.attempts.has(key)) return false;

        const attempt = this.attempts.get(key) ?? { count: 0, expiresAt: now + WINDOW_MS };
        attempt.count++;
        this.attempts.set(key, attempt);

        return attempt.count <= this.max;
    }

    clear(key: string) {
        this.attempts.delete(key);
    }
}

export default LoginLimiter;
