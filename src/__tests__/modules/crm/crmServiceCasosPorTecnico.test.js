// src/__tests__/modules/crm/crmServiceCasosPorTecnico.test.js
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

await jest.unstable_mockModule(resolve(__dirname, '../../../modules/crm/services/crmAuthService.js'), () => ({
  default: { getAccessToken: jest.fn(() => Promise.resolve('token')), invalidateToken: jest.fn() }
}));
await jest.unstable_mockModule(resolve(__dirname, '../../../shared/utils/logger.js'), () => ({
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

const { default: crmService } = await import(resolve(__dirname, '../../../modules/crm/services/crmService.js'));

const CUENTA_A = '11111111-1111-1111-1111-111111111111';
const CUENTA_B = '22222222-2222-2222-2222-222222222222';

describe('crmService.listarCasos() con accountIds (casos de un técnico)', () => {
  beforeEach(() => {
    global.fetch = jest.fn(() => Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ value: [] })
    }));
  });

  it('filtra en Dynamics por las cuentas de las sedes del técnico', async () => {
    await crmService.listarCasos({ accountIds: [CUENTA_A, CUENTA_B] }, { limit: 10 });

    const url = decodeURIComponent(global.fetch.mock.calls[0][0]);
    expect(url).toContain(`(_customerid_value eq '${CUENTA_A}' or _customerid_value eq '${CUENTA_B}')`);
  });

  it('sin cuentas vinculadas no consulta Dynamics y devuelve vacío', async () => {
    const resultado = await crmService.listarCasos({ accountIds: [] }, { limit: 10 });

    expect(resultado.casos).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('descarta valores que no son GUID (no se inyectan en el filtro OData)', async () => {
    const resultado = await crmService.listarCasos({ accountIds: ["x' or 1 eq 1 or '"] }, { limit: 10 });

    expect(resultado.casos).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('sin accountIds no agrega filtro de cuentas', async () => {
    await crmService.listarCasos({}, { limit: 10 });

    const url = decodeURIComponent(global.fetch.mock.calls[0][0]);
    expect(url).not.toContain('_customerid_value eq');
  });
});
