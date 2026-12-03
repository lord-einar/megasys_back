// src/__tests__/modules/autogestion/autogestionAuth.test.js
// Aislamiento entre el token del portal y el de autogestión, e ingreso solo
// para personal activo.
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { conTodosLosModelos } from '../../setup/modelsMock.js';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
process.env.JWT_SECRET = 'secreto-de-test';

const Personal = { findOne: jest.fn(), findByPk: jest.fn(), findAll: jest.fn() };
const modelsPath = resolve(__dirname, '../../../models/index.js');

await jest.unstable_mockModule(modelsPath, () => conTodosLosModelos({ Personal }));
await jest.unstable_mockModule(resolve(__dirname, '../../../models/Personal.js'), () => ({ default: Personal }));
await jest.unstable_mockModule(resolve(__dirname, '../../../modules/auth/config/msalConfig.js'), () => ({
  msalInstance: { getAuthCodeUrl: jest.fn(), acquireTokenByCode: jest.fn() },
  msalConfig: {}
}));
await jest.unstable_mockModule(resolve(__dirname, '../../../shared/utils/logger.js'), () => ({
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

const { default: authService } = await import(resolve(__dirname, '../../../modules/auth/services/authService.js'));
const { default: autogestion } = await import(resolve(__dirname, '../../../modules/autogestion/services/autogestionAuthService.js'));
const { requireAutogestion } = await import(resolve(__dirname, '../../../modules/autogestion/middleware/requireAutogestion.js'));

const ANA = { id: 'ana', nombre: 'Ana', apellido: 'Gómez', email: 'ana@megatlon.com.ar', activo: true };

const respuesta = () => {
  const res = { statusCode: 200, body: null };
  res.status = jest.fn((c) => { res.statusCode = c; return res; });
  res.json = jest.fn((b) => { res.body = b; return res; });
  return res;
};

beforeEach(() => Personal.findOne.mockReset());

describe('tokens de autogestión', () => {
  it('el portal rechaza un token de autogestión', () => {
    const token = autogestion.generarToken(ANA);
    expect(() => authService.verifyJWT(token)).toThrow();
  });

  it('autogestión rechaza un token del portal', () => {
    const portal = authService.generateJWT({ id: 'ana', email: ANA.email, name: 'Ana', groups: [] });
    expect(() => autogestion.verificarToken(portal)).toThrow();
    expect(authService.verifyJWT(portal).email).toBe(ANA.email);
  });

  it('el token de autogestión identifica a la persona', () => {
    const decoded = autogestion.verificarToken(autogestion.generarToken(ANA));
    expect(decoded).toEqual(expect.objectContaining({ id: 'ana', email: ANA.email, scope: 'autogestion', aud: 'autogestion' }));
  });
});

describe('emitirParaEmail', () => {
  it('emite token para personal activo (email sin distinguir mayúsculas)', async () => {
    Personal.findOne.mockResolvedValue(ANA);
    const { token } = await autogestion.emitirParaEmail('Ana@Megatlon.com.ar');
    expect(Personal.findOne).toHaveBeenCalledWith({ where: { email: 'ana@megatlon.com.ar', activo: true } });
    expect(autogestion.verificarToken(token).id).toBe('ana');
  });

  it('rechaza a quien no es personal activo', async () => {
    Personal.findOne.mockResolvedValue(null);
    await expect(autogestion.emitirParaEmail('externo@gmail.com')).rejects.toMatchObject({ statusCode: 403, code: 'sin_personal' });
  });
});

describe('requireAutogestion', () => {
  it('deja pasar un token de autogestión y expone a la persona', () => {
    const req = { headers: { authorization: `Bearer ${autogestion.generarToken(ANA)}` } };
    const next = jest.fn();
    requireAutogestion(req, respuesta(), next);
    expect(next).toHaveBeenCalled();
    expect(req.autogestion).toEqual(expect.objectContaining({ personalId: 'ana', email: ANA.email }));
  });

  it('rechaza sin token o con token del portal', () => {
    const portal = authService.generateJWT({ id: 'ana', email: ANA.email, name: 'Ana', groups: [] });
    for (const authorization of [undefined, `Bearer ${portal}`]) {
      const res = respuesta();
      const next = jest.fn();
      requireAutogestion({ headers: { authorization } }, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(401);
    }
  });
});
