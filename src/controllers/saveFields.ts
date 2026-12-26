import { Document } from 'mongoose';

// Valida só o que mudou: há cadastro antigo com valor fora do limite atual, e ele precisa continuar editável nos outros campos.
export default async (document: Document, body: Record<string, unknown>, fields: string[]) => {
    document.set(Object.fromEntries(fields.filter((field) => field in body).map((field) => [field, body[field]])));

    await document.validate(document.directModifiedPaths());
    await document.save({ validateBeforeSave: false });
};
