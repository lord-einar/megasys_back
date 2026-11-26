// src/__tests__/modules/sedes/sedeAsignacionService.test.js
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { conTodosLosModelos } from '../../setup/modelsMock.js';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const mockTransaction = { commit: jest.fn(), rollback: jest.fn() };
const mockSequelize = { transaction: jest.fn(() => Promise.resolve(mockTransaction)) };

const modelsPath = resolve(__dirname, '../../../models/index.js');
await jest.unstable_mockModule(modelsPath, () => conTodosLosModelos({
  SedeAsignacion: { update: jest.fn(), create: jest.fn() },
  Sede: { findByPk: jest.fn() },
  Personal: { findByPk: jest.fn() },
  sequelize: mockSequelize
}));

await jest.unstable_mockModule(resolve(__dirname, '../../../shared/utils/logger.js'), () => ({
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

const { default: sedeAsignacionService } = await import(
  resolve(__dirname, '../../../modules/sedes/services/sedeAsignacionService.js')
);
const { SedeAsignacion, Sede, Personal } = await import(modelsPath);

describe('sedeAsignacionService.asignarTecnico()', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Sede.findByPk.mockResolvedValue({ id: 'sede-1' });
    Personal.findByPk.mockResolvedValue({ id: 'tec-2', nombre: 'Jose' });
    SedeAsignacion.create.mockResolvedValue({ id: 'asig-nueva' });
  });

  it('cierra la asignación activa de cualquier técnico de la sede (un responsable por sede)', async () => {
    await sedeAsignacionService.asignarTecnico('sede-1', 'tec-2');

    expect(SedeAsignacion.update).toHaveBeenCalledWith(
      expect.objectContaining({ activo: false }),
      expect.objectContaining({ where: { sede_id: 'sede-1', activo: true } })
    );
    expect(SedeAsignacion.create).toHaveBeenCalledWith(
      expect.objectContaining({ sede_id: 'sede-1', personal_id: 'tec-2', activo: true }),
      expect.anything()
    );
    expect(mockTransaction.commit).toHaveBeenCalled();
  });

  it('no toca asignaciones si la sede no existe', async () => {
    Sede.findByPk.mockResolvedValue(null);

    await expect(sedeAsignacionService.asignarTecnico('sede-x', 'tec-2')).rejects.toThrow('La sede no existe');
    expect(SedeAsignacion.update).not.toHaveBeenCalled();
    expect(mockTransaction.rollback).toHaveBeenCalled();
  });
});

