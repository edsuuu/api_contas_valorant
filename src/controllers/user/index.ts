import { Request, Response } from 'express';
import UserModel from '../../models/UserModel';
import { IGetUserAuthInfoRequest } from './userTypes';
import saveFields from '../saveFields';
import sendError from '../sendError';

class UserController {
    async test(req: Request, res: Response) {
        // console.log(req);

        return res.status(200).json('ok');
    }

    async show(req: IGetUserAuthInfoRequest, res: Response): Promise<Response> {
        try {
            const { id } = req.params;

            if (id !== req.userId && req.userPermission !== 'admin') {
                return res.status(403).json({ errors: ['Acesso negado'] });
            }

            const listarUsuarios = await UserModel.findById(id, { password_hash: 0, __v: 0 }).exec();
            return res.status(200).json(listarUsuarios);
        } catch (error) {
            return res.status(500).json(null);
        }
    }

    async update(req: IGetUserAuthInfoRequest, res: Response): Promise<Response> {
        try {
            const atualizarUsuario = await UserModel.findById(req.userId).exec();

            if (!atualizarUsuario) {
                return res.status(404).json({ errors: ['Conta não encontrada'] });
            }

            await saveFields(atualizarUsuario, req.body, ['nome', 'email', 'login', 'password']);

            const { _id, nome, email, login } = atualizarUsuario;

            return res.status(200).json({
                msg: 'Usuário atualizado com sucesso!',
                usuario_atualizado: { _id, nome, email, login },
            });
        } catch (error) {
            return sendError(error, res);
        }
    }

    async delete(req: IGetUserAuthInfoRequest, res: Response): Promise<Response> {
        try {
            if (!req.userId) {
                return res.status(400).json({ errors: ['ID não informado'] });
            }

            const user = await UserModel.findById(req.userId).exec();

            if (!user) {
                return res.status(404).json({ errors: ['Usuário não encontrado'] });
            }

            await UserModel.deleteOne({ _id: req.userId }).exec();

            return res.status(200).json({
                msg: 'Usuário deletado com sucesso',
                usuario_deletado: user.email,
            });
        } catch (error) {
            return sendError(error, res);
        }
    }
}

export default new UserController();
