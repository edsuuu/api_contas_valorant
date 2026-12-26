import { Request, Response, NextFunction } from 'express';

interface CustomRequest extends Request {
    userId?: string;
    userLogin?: string;
    userPermission?: string;
}

const authorize = (requiredPermission: string) => {
    return (req: CustomRequest, res: Response, next: NextFunction): Response | void => {
        if (req.userPermission !== requiredPermission) {
            return res.status(403).send('Access denied');
        }

        next();
    };
};

export default authorize;
