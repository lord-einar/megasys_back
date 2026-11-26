// src/__tests__/modules/sedes/sedeServiceEliminar.test.js
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { conTodosLosModelos } from '../../setup/modelsMock.js';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const modelsPath = resolve(__dirname, '../../../models/index.js');

const sede = { id: 'sede-1', update: jest.fn() };
await jest.unstable_mockModule(modelsPath, () => conTodosLosModelos({
  Sede: { findByPk: jest.fn(() => Promise.resolve(sede)) },
  Personal: { findAll: jest.fn() },
  Inventario: { count: jest.fn(() => Promise.resolve(0)) }
}));
await jest.unstable_mockModule(resolve(__dirname, '../../../shared/utils/logger.js'), () => ({
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

const { default: sedeService } = await import(resolve(__dirname, '../../../modules/sedes/services/sedeService.js'));
const { Personal } = await import(modelsPath);

describe('sedeService.eliminar()', () => {
  beforeEach(() => jest.clearAllMocks());

  it('nombra a los empleados que tienen la sede como principal', async () => {
    Personal.findAll.mockResolvedValue([{ nombre: 'Juan Ignacio', apellido: 'Martinez' }]);

    await expect(sedeService.eliminar('sede-1', 'admin@x')).rejects.toThrow(
      'Es la sede principal de 1 empleado(s) activo(s): Juan Ignacio Martinez'
    );
    expect(sede.update).not.toHaveBeenCalled();
  });

  it('sin empleados ni inventario la da de baja', async () => {
    Personal.findAll.mockResolvedValue([]);

    await sedeService.eliminar('sede-1', 'admin@x');
    expect(sede.update).toHaveBeenCalledWith({ activo: false }, {});
  });
});
