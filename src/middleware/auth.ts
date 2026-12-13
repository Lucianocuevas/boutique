import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';
import { db } from '../db/index.ts';
import { apiTokens } from '../db/schema.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  name?: string;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
  authMode?: 'firebase' | 'api_key';
  apiScope?: 'read' | 'read_write';
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No autorizado: falta el token de sesión.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'No autorizado: token vacío.' });
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || '';
    const name = typeof decoded.name === 'string' ? decoded.name : undefined;

    await getOrCreateUser(decoded.uid, email, name);

    req.user = {
      uid: decoded.uid,
      email,
      name,
    };
    req.authMode = 'firebase';
    req.apiScope = 'read_write';
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'No autorizado: sesión inválida o expirada.' });
  }
};

export const requireApiOrFirebaseAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const apiKeyHeader = req.headers['x-api-key'];
  const rawApiKey = typeof apiKeyHeader === 'string' ? apiKeyHeader.trim() : '';

  if (rawApiKey) {
    try {
      const tokenHash = crypto.createHash('sha256').update(rawApiKey).digest('hex');
      const [tokenRow] = await db
        .select()
        .from(apiTokens)
        .where(eq(apiTokens.tokenHash, tokenHash))
        .limit(1);

      if (!tokenRow) {
        return res.status(401).json({ error: 'API Key inválida o revocada.' });
      }

      const scope = tokenRow.scope === 'read' ? 'read' : 'read_write';
      const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());
      if (isMutating && scope !== 'read_write') {
        return res.status(403).json({ error: 'Esta API Key tiene permisos de solo lectura.' });
      }

      await db
        .update(apiTokens)
        .set({ lastUsedAt: new Date().toISOString() })
        .where(eq(apiTokens.pk, tokenRow.pk));

      req.user = {
        uid: tokenRow.userUid,
        email: 'api-client',
      };
      req.authMode = 'api_key';
      req.apiScope = scope;
      return next();
    } catch (error) {
      console.error('Error verifying API key:', error);
      return res.status(500).json({ error: 'Error interno al validar la API Key.' });
    }
  }

  return requireAuth(req, res, next);
};
