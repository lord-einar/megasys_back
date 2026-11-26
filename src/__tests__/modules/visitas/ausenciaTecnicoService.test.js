// src/__tests__/modules/visitas/ausenciaTecnicoService.test.js
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { conTodosLosModelos } from '../../setup/modelsMock.js';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const modelsPath = resolve(__dirname, '../../../models/index.js');

await jest.unstable_mockModule(modelsPath, () => conTodosLosModelos({
  AusenciaTecnico: { create: jest.fn(), findAll: jest.fn(), findByPk: jest.fn() },
  Visita: { findAll: jest.fn() },
  Personal: { findByPk: jest.fn() }
}));
await jest.unstable_mockModule(resolve(__dirname, '../../../shared/utils/logger.js'), () => ({
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));
const cancelar = jest.fn(() => Promise.resolve({}));
await jest.unstable_mockModule(resolve(__dirname, '../../../modules/visitas/services/visitaService.js'), () => ({
  default: { cancelar }
}));

const { default: ausenciaTecnicoService } = await import(
  resolve(__dirname, '../../../modules/visitas/services/ausenciaTecnicoService.js')
);
const { AusenciaTecnico, Visita, Personal } = await import(modelsPath);

describe('ausenciaTecnicoService.crear()', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Personal.findByPk.mockResolvedValue({ id: 'tec-1' });
    AusenciaTecnico.create.mockImplementation((datos) => Promise.resolve({ id: 'aus-1', ...datos }));
  });

  it('cancela las visitas pendientes del técnico en el rango, con el motivo de la ausencia', async () => {
    Visita.findAll.mockResolvedValue([{ id: 'v1' }, { id: 'v2' }]);

    const r = await ausenciaTecnicoService.crear(
      { personal_id: 'tec-1', fecha_desde: '2027-01-04', fecha_hasta: '2027-01-15' }, 'admin-1'
    );

    expect(r.visitasCanceladas).toBe(2);
    const filtro = Visita.findAll.mock.calls[0][0].where;
    expect(filtro.tecnico_asignado_id).toBe('tec-1');
    expect(cancelar).toHaveBeenCalledWith('v1', expect.stringContaining('Vacaciones'), 'admin-1');
  });

  it('rechaza un rango invertido sin grabar nada', async () => {
    await expect(ausenciaTecnicoService.crear(
      { personal_id: 'tec-1', fecha_desde: '2027-01-15', fecha_hasta: '2027-01-04' }, 'admin-1'
    )).rejects.toThrow('anterior');
    expect(AusenciaTecnico.create).not.toHaveBeenCalled();
  });

  it('sigue con las demás si una visita no se puede cancelar', async () => {
    Visita.findAll.mockResolvedValue([{ id: 'v1' }, { id: 'v2' }]);
    cancelar.mockRejectedValueOnce(new Error('ya realizada'));

    const r = await ausenciaTecnicoService.crear(
      { personal_id: 'tec-1', fecha_desde: '2027-01-04', fecha_hasta: '2027-01-04' }, 'admin-1'
    );
    expect(r.visitasCanceladas).toBe(1);
  });
});
