// src/__tests__/shared/destinatariosService.test.js
import { jest, describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { conTodosLosModelos } from '../setup/modelsMock.js';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const modelsPath = resolve(__dirname, '../../models/index.js');
const msalPath = resolve(__dirname, '../../modules/auth/config/msalConfig.js');
const loggerPath = resolve(__dirname, '../../shared/utils/logger.js');

const Personal = { findAll: jest.fn() };
const acquireTokenByClientCredential = jest.fn();
const axiosGet = jest.fn();

await jest.unstable_mockModule(modelsPath, () => conTodosLosModelos({ Personal }));
await jest.unstable_mockModule(msalPath, () => ({ msalInstance: { acquireTokenByClientCredential }, msalConfig: {} }));
await jest.unstable_mockModule('axios', () => ({ default: { get: axiosGet } }));
await jest.unstable_mockModule(loggerPath, () => ({
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

const { default: destinatarios, emailsDeMiembros } = await import(resolve(__dirname, '../../shared/services/destinatariosService.js'));

const GUID_COMPRAS = 'fec8b151-9369-475c-b47d-e786d5c4c812';
const entornoOriginal = { NODE_ENV: process.env.NODE_ENV, flag: process.env.DESTINATARIOS_GRUPOS_AZURE };

beforeEach(() => {
  destinatarios.cache.clear();
  acquireTokenByClientCredential.mockResolvedValue({ accessToken: 'tok' });
  Personal.findAll.mockResolvedValue([{ email: 'dev@megatlon.com.ar' }, { email: 'dev@megatlon.com.ar' }]);
});

afterEach(() => {
  process.env.NODE_ENV = entornoOriginal.NODE_ENV;
  if (entornoOriginal.flag === undefined) delete process.env.DESTINATARIOS_GRUPOS_AZURE;
  else process.env.DESTINATARIOS_GRUPOS_AZURE = entornoOriginal.flag;
});

describe('emailsDeMiembros', () => {
  it('toma mail o UPN, en minúscula, sin duplicados ni cuentas deshabilitadas', () => {
    expect(emailsDeMiembros([
      { mail: 'Ana@Megatlon.com.ar', accountEnabled: true },
      { mail: null, userPrincipalName: 'beto@megatlon.com.ar' },
      { mail: 'ana@megatlon.com.ar' },
      { mail: 'baja@megatlon.com.ar', accountEnabled: false },
      { mail: null, userPrincipalName: null }
    ])).toEqual(['ana@megatlon.com.ar', 'beto@megatlon.com.ar']);
  });
});

describe('destinatariosService.porArea', () => {
  it('en desarrollo usa privilegio_app y no consulta Graph', async () => {
    process.env.NODE_ENV = 'development';
    delete process.env.DESTINATARIOS_GRUPOS_AZURE;

    expect(await destinatarios.porArea('compras')).toEqual(['dev@megatlon.com.ar']);
    expect(Personal.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { activo: true, privilegio_app: 'compras' }
    }));
    expect(axiosGet).not.toHaveBeenCalled();
  });

  it('con grupos de Azure lee los miembros del grupo, siguiendo la paginación', async () => {
    process.env.DESTINATARIOS_GRUPOS_AZURE = 'true';
    axiosGet
      .mockResolvedValueOnce({ data: { value: [{ mail: 'a@megatlon.com.ar' }], '@odata.nextLink': 'https://graph/next' } })
      .mockResolvedValueOnce({ data: { value: [{ mail: 'b@megatlon.com.ar' }] } });

    expect(await destinatarios.porArea('compras')).toEqual(['a@megatlon.com.ar', 'b@megatlon.com.ar']);
    expect(axiosGet.mock.calls[0][0]).toContain(`/groups/${GUID_COMPRAS}/transitiveMembers/microsoft.graph.user`);
    expect(axiosGet.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
    expect(Personal.findAll).not.toHaveBeenCalled();
  });

  it('guarda el grupo en caché', async () => {
    process.env.DESTINATARIOS_GRUPOS_AZURE = 'true';
    axiosGet.mockResolvedValue({ data: { value: [{ mail: 'a@megatlon.com.ar' }] } });

    await destinatarios.porArea('rrhh');
    await destinatarios.porArea('rrhh');

    expect(axiosGet).toHaveBeenCalledTimes(1);
  });

  it('si Graph falla usa privilegio_app', async () => {
    process.env.NODE_ENV = 'production';
    axiosGet.mockRejectedValue(new Error('403'));

    expect(await destinatarios.porArea('infraestructura')).toEqual(['dev@megatlon.com.ar']);
    expect(Personal.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { activo: true, privilegio_app: 'super_admin' }
    }));
  });

  it('si el grupo no tiene miembros habilitados usa privilegio_app', async () => {
    process.env.NODE_ENV = 'production';
    axiosGet.mockResolvedValue({ data: { value: [{ mail: 'x@megatlon.com.ar', accountEnabled: false }] } });

    expect(await destinatarios.porArea('compras')).toEqual(['dev@megatlon.com.ar']);
  });

  it('un área desconocida no tiene destinatarios', async () => {
    expect(await destinatarios.porArea('soporte')).toEqual([]);
  });
});
