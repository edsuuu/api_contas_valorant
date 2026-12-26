import { Request, Response } from 'express';
import UserModel from '../../models/UserModel';
import saveFields from '../saveFields';
import sendError from '../sendError';
import fs from 'fs';
import path from 'path';

class adminController {
    dash(req: Request, res: Response) {
        res.json('hello dashbord');
    }

    logs(req: Request, res: Response) {
        const logDirectory = path.join(__dirname, '../../../log');
        fs.readdir(logDirectory, (err, files) => {
            if (err) {
                return res.status(500).send('Erro ao ler o diretório de logs');
            }

            // Ler o conteúdo de cada arquivo de log
            const logs = files.map((file) => {
                const filePath = path.join(logDirectory, file);
                const fileContent = fs.readFileSync(filePath, 'utf8');
                return { fileName: file, content: fileContent };
            });

            res.json(logs);
        });
    }

    async index(req: Request, res: Response): Promise<Response> {
        try {
            const listarUsuarios = await UserModel.find({}, { password_hash: 0, __v: 0 }).exec();
            return res.status(200).json(listarUsuarios);
        } catch (error) {
            return res.status(500).json(null);
        }
    }

    async show(req: Request, res: Response): Promise<Response> {
        try {
            const { id } = req.params;
            const listarUsuarios = await UserModel.findById(id, { password_hash: 0, __v: 0 }).exec();
            return res.status(200).json(listarUsuarios);
        } catch (error) {
            return res.status(500).json(null);
        }
    }

    async criarUser(req: Request, res: Response): Promise<Response> {
        try {
            const { nome, email, login, password, permission } = req.body;
            const novoUsuario = await UserModel.create({ nome, email, login, password: password ?? '', permission: permission || 'user' });

            return res.status(201).json({
                msg: 'Usuário criado com sucesso!',
                novo_usuario: { _id: novoUsuario._id, nome: novoUsuario.nome, login: novoUsuario.login, email: novoUsuario.email, permission: novoUsuario.permission },
            });
        } catch (error) {
            return sendError(error, res);
        }
    }

    async updateUser(req: Request, res: Response): Promise<Response> {
        try {
            const { id } = req.params;

            const atualizarUsuario = await UserModel.findById(id).exec();

            if (!atualizarUsuario) {
                return res.status(404).json({ errors: ['Conta não encontrada'] });
            }

            await saveFields(atualizarUsuario, req.body, ['nome', 'email', 'login', 'permission']);

            const { _id, nome, email, login } = atualizarUsuario;

            return res.status(200).json({
                msg: 'Usuário atualizado com sucesso!',
                usuario_atualizado: { _id, nome, login, email },
            });
        } catch (error) {
            return sendError(error, res);
        }
    }

    async deleteUser(req: Request, res: Response): Promise<Response> {
        try {
            const { id } = req.params;
            const user = await UserModel.findByIdAndDelete(id).exec();

            if (!user) {
                return res.status(404).json({ errors: ['Usuário não encontrado'] });
            }

            return res.status(200).json({
                msg: 'Usuário deletado com sucesso',
                usuario_deletado: user.email,
            });
        } catch (error) {
            return sendError(error, res);
        }
    }
}

export default new adminController();
