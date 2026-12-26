import { Response } from 'express';
import ContaModel from '../../models/ContaModel';
import { IGetUserAuthInfoRequest } from '../user/userTypes';
import saveFields from '../saveFields';
import sendError from '../sendError';

class ContaController {
    private ownedBy({ userId, userPermission }: IGetUserAuthInfoRequest) {
        return userPermission === 'admin' ? {} : { owner: userId };
    }

    async store(req: IGetUserAuthInfoRequest, res: Response): Promise<Response> {
        try {
            const { dono_conta, login_conta, senha_conta } = req.body;
            const novaConta = await ContaModel.create({ dono_conta, login_conta, senha_conta, owner: req.userId });

            return res.status(201).json({
                msg: 'Conta cadastrada com sucesso',
                conta_cadastrada: { dono_conta: novaConta.dono_conta, login_conta: novaConta.login_conta },
            });
        } catch (error) {
            return sendError(error, res, 'Login já existe');
        }
    }

    async index(req: IGetUserAuthInfoRequest, res: Response): Promise<Response> {
        try {
            const listarContas = await ContaModel.find(this.ownedBy(req), { __v: 0 }).exec();
            return res.status(200).json(listarContas);
        } catch (error) {
            return res.status(500).json(null);
        }
    }

    async show(req: IGetUserAuthInfoRequest, res: Response): Promise<Response> {
        try {
            const { id } = req.params;
            const listarContas = await ContaModel.findOne({ _id: id, ...this.ownedBy(req) }, { __v: 0 }).exec();

            if (!listarContas) {
                return res.status(404).json({ errors: ['Conta não encontrada'] });
            }

            return res.status(200).json(listarContas);
        } catch (error) {
            return res.status(500).json(null);
        }
    }

    async update(req: IGetUserAuthInfoRequest, res: Response): Promise<Response> {
        try {
            const { id } = req.params;

            const contaAtualizada = await ContaModel.findOne({ _id: id, ...this.ownedBy(req) }).exec();

            if (!contaAtualizada) {
                return res.status(404).json({ errors: ['Conta não encontrada'] });
            }

            await saveFields(contaAtualizada, req.body, ['dono_conta', 'login_conta', 'senha_conta']);

            const { dono_conta, login_conta, senha_conta } = contaAtualizada;

            return res.status(200).json({
                msg: 'Conta atualizada com sucesso',
                conta_atualizada: { dono_conta, login_conta, senha_conta },
            });
        } catch (error) {
            return sendError(error, res, 'Login já existe');
        }
    }

    async delete(req: IGetUserAuthInfoRequest, res: Response): Promise<Response> {
        try {
            const { id } = req.params;

            const conta = await ContaModel.findOneAndDelete({ _id: id, ...this.ownedBy(req) }).exec();

            if (!conta) {
                return res.status(404).json({ errors: ['Conta não encontrada'] });
            }

            return res.status(200).json({
                msg: 'Conta deletada com sucesso',
                conta_deletada: conta.login_conta,
            });
        } catch (error) {
            return sendError(error, res, 'Login já existe');
        }
    }
}

export default new ContaController();
