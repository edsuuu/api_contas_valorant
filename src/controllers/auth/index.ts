import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import UserModel from '../../models/UserModel';
import sendError from '../sendError';

class authController {
    async store(req: Request, res: Response): Promise<Response> {
        try {
            const { login, password } = req.body;

            if (typeof login !== 'string' || typeof password !== 'string' || !login || !password || login.length > 255) {
                return res.status(401).json({ errors: ['Credenciais inválidas'] });
            }

            const user = await UserModel.findOne({ login }).exec();

            if (!user) {
                return res.status(401).json({ errors: ['Usuário não existe'] });
            }

            if (!(await user.passwordIsValid(password))) {
                return res.status(401).json({ errors: ['Senha inválida'] });
            }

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
