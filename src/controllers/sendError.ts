import { Response } from 'express';
import mongoose from 'mongoose';

export default (error: unknown, res: Response, duplicateMessage = 'Email ou login já existe'): Response => {
    if (error instanceof mongoose.Error.ValidationError) {
        return res.status(400).json({ errors: Object.values(error.errors).map(({ message }) => message) });
    }

    if (error instanceof mongoose.Error.CastError && error.kind === 'ObjectId') {
        return res.status(400).json({ error: 'Este ID não existe.' });
    }

    if ((error as { code?: number }).code === 11000) {
        return res.status(400).json({ error: duplicateMessage, errors: [duplicateMessage] });
    }

    console.error(error);
    return res.status(500).json({ error: 'Ocorreu um erro interno.' });
};
