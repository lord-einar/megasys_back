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
  SedeAsignacion: { update: jest.fn(), create: jest.fn(), findAll: jest.fn() },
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
    Personal.findByPk.mockResolvedValue({ id: 'tec-2', nombre: 'Jose', apellido: 'Lago', rol: { nombre: 'Tecnico sede' } });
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

  it('rechaza a quien no es técnico, sin tocar las asignaciones de la sede', async () => {
    Personal.findByPk.mockResolvedValue({ id: 'p-9', nombre: 'Juan Ignacio', apellido: 'Martinez', rol: { nombre: 'Coordinador de Venta' } });

    await expect(sedeAsignacionService.asignarTecnico('sede-1', 'p-9'))
      .rejects.toThrow('Juan Ignacio Martinez no es técnico (rol: Coordinador de Venta)');
    expect(SedeAsignacion.update).not.toHaveBeenCalled();
    expect(mockTransaction.rollback).toHaveBeenCalled();
  });

  it('no toca asignaciones si la sede no existe', async () => {
    Sede.findByPk.mockResolvedValue(null);

    await expect(sedeAsignacionService.asignarTecnico('sede-x', 'tec-2')).rejects.toThrow('La sede no existe');
    expect(SedeAsignacion.update).not.toHaveBeenCalled();
    expect(mockTransaction.rollback).toHaveBeenCalled();
  });
});

describe('sedeAsignacionService.listarResponsables()', () => {
  beforeEach(() => jest.clearAllMocks());

  it('agrupa las sedes activas por técnico, ordenadas por nombre', async () => {
    const lucas = { id: 't-l', nombre: 'Lucas', apellido: 'S' };
    const jose = { id: 't-j', nombre: 'Jose', apellido: 'L' };
    SedeAsignacion.findAll.mockResolvedValue([
      { personal: lucas, sede: { id: 's2', nombre_sede: 'Pilar', crm_account_id: null } },
      { personal: jose, sede: { id: 's1', nombre_sede: 'Gonnet', crm_account_id: 'acc-1' } },
      { personal: lucas, sede: { id: 's3', nombre_sede: 'Olivos', crm_account_id: 'acc-3' } },
      { personal: null, sede: { id: 's4', nombre_sede: 'Huérfana' } }
    ]);

    const tecnicos = await sedeAsignacionService.listarResponsables();

    expect(tecnicos.map(t => t.nombre)).toEqual(['Jose', 'Lucas']);
    expect(tecnicos[1].sedes.map(s => s.nombre_sede)).toEqual(['Olivos', 'Pilar']);
    expect(tecnicos[1].sedes[1].crm_account_id).toBeNull();
  });
});

describe('sedeAsignacionService.cuentasCrmDeTecnico()', () => {
  beforeEach(() => jest.clearAllMocks());

  it('devuelve las cuentas CRM únicas de sus sedes, sin las no vinculadas', async () => {
    SedeAsignacion.findAll.mockResolvedValue([
      { sede: { crm_account_id: 'acc-1' } },
      { sede: { crm_account_id: null } },
      { sede: { crm_account_id: 'acc-1' } },
      { sede: { crm_account_id: 'acc-2' } }
    ]);

    expect(await sedeAsignacionService.cuentasCrmDeTecnico('t-1')).toEqual(['acc-1', 'acc-2']);
  });
});
