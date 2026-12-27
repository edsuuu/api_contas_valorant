import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import UserModel from '../../models/UserModel';
import LoginLimiter from '../../middleware/loginLimiter';
import sendError from '../sendError';

const attemptsByIp = new LoginLimiter(100);
const attemptsByAddress = new LoginLimiter(10);
const attemptsByLogin = new LoginLimiter(100);

class authController {
    async store(req: Request, res: Response): Promise<Response> {
        try {
            const { login, password } = req.body;

            if (typeof login !== 'string' || typeof password !== 'string' || !login || !password || login.length > 255) {
                return res.status(401).json({ errors: ['Credenciais inválidas'] });
            }

            const network = LoginLimiter.networkOf(req.ip);
            const addressKey = `${network}|${login}`;

            if (!attemptsByIp.allow(network) || !attemptsByAddress.allow(addressKey) || !attemptsByLogin.allow(login)) {
                return res.status(429).json({ errors: ['Muitas tentativas de login. Tente de novo em 15 minutos.'] });
            }

            const user = await UserModel.findOne({ login }).exec();

            if (!user) {
                return res.status(401).json({ errors: ['Usuário não existe'] });
            }

            if (!(await user.passwordIsValid(password))) {
                return res.status(401).json({ errors: ['Senha inválida'] });
            }

            attemptsByAddress.clear(addressKey);
            attemptsByLogin.clear(login);

            const { id, permission, email } = user;

            const token = jwt.sign({ id, login, permission }, process.env.TOKEN_SECRET as string, {
                expiresIn: process.env.TOKEN_EXPIRATION as jwt.SignOptions['expiresIn'],
            });

            return res.json({ token, user: { nome: user.nome, login, id, permission, email } });
        } catch (error) {
            return sendError(error, res);
        }
    }
}

export default new authController();
