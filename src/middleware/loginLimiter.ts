import { isIPv4, isIPv6, SocketAddress } from 'net';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_KEYS = 50_000;

// ponytail: contagem na memória do processo; zera ao reiniciar e não é dividida entre instâncias. Com mais de uma instância, guardar no MongoDB com índice TTL.
// Cheio, o mapa recusa chave nova em vez de descartar uma que ainda vale: descartar apagaria a contagem dela antes da hora.
class LoginLimiter {
    private attempts = new Map<string, { count: number; expiresAt: number }>();

    constructor(private readonly max: number) {}

    // Em IPv6 a chave é a rede /64, que costuma ser de uma conexão só. IPv4 escrito dentro de IPv6 vale como IPv4.
    static networkOf(ip = ''): string {
        const address = ip.split('%')[0];

        if (!isIPv6(address)) return address;

        const normalized = new SocketAddress({ address, family: 'ipv6' }).address;
        const mapped = normalized.replace('::ffff:', '');

        if (isIPv4(mapped)) return mapped;

        const [start, end = []] = normalized.split('::').map((part) => part.split(':').filter(Boolean));
        const zeros = Array(8 - start.length - end.length).fill('0');

        return `${[...start, ...zeros, ...end].slice(0, 4).join(':')}::/64`;
    }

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
