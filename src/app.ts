import express, { Express, NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import database from './config/db';
import expressWinston from 'express-winston';
import { homeRoute } from './routes/home/homeRoute';
import { authRoute } from './routes/auth/authRoute';
import { userRoute } from './routes/user/userRouter';
import { contaRoute } from './routes/contas/contasRoute';
import { adminRoute } from './routes/admin/adminRoute';
import logger from './middleware/logger';

dotenv.config();

const whitelist = ['http://localhost:3000', 'http://localhost:5173'];

const corsOptions: cors.CorsOptions = {
    origin: function (origin, callback) {
        if (whitelist.indexOf(origin as string) !== -1 || !origin) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
};

class App {
    public app: Express;

    constructor() {
        this.app = express();
        this.middlewares();
        this.routes();
        this.app.use(this.handleError);
        this.connectionDB();
    }

    middlewares() {
        this.app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS) || 0);
        this.app.use(cors(corsOptions));
        this.app.use(helmet());
        this.app.use(express.urlencoded({ extended: true }));
        this.app.use(express.json());
        this.app.use(expressWinston.logger(logger));
    }

    routes() {
        this.app.use('/api/', homeRoute);
        this.app.use('/api/admin/', adminRoute);
        this.app.use('/api/contas/', contaRoute);
        this.app.use('/api/user/', userRoute);
        this.app.use('/api/login/', authRoute);
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    handleError(error: Error & { status?: number }, req: Request, res: Response, next: NextFunction) {
        const status = error.status ?? 500;

        if (status >= 500) console.error(error);

        res.status(status).json({ errors: [status < 500 ? 'Pedido inválido' : 'Ocorreu um erro interno.'] });
    }

    async connectionDB() {
        try {
            await mongoose.connect(database.url);
            console.log('[server]: Conexão feita com sucesso');
        } catch (err) {
            console.error('[server]: Erro ao conectar com o banco', err);
        }
    }
}

export default new App().app;
