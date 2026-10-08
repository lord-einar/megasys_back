// src/__tests__/modules/puestos/puestoService.test.js
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { conTodosLosModelos } from '../../setup/modelsMock.js';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const modelsPath = resolve(__dirname, '../../../models/index.js');
const auditPath = resolve(__dirname, '../../../shared/services/auditService.js');

const Puesto = { findAll: jest.fn(), findByPk: jest.fn(), findOne: jest.fn(), create: jest.fn(), count: jest.fn() };
const Personal = { findAll: jest.fn(), findByPk: jest.fn(), findOne: jest.fn(), count: jest.fn() };

await jest.unstable_mockModule(modelsPath, () => conTodosLosModelos({ Puesto, Personal }));
await jest.unstable_mockModule(auditPath, () => ({ default: { registrarAccion: jest.fn(() => Promise.resolve({})) } }));

const { default: service } = await import(resolve(__dirname, '../../../modules/puestos/services/puestoService.js'));
const { default: AuditService } = await import(auditPath);

const CTX = { usuarioEmail: 'rrhh@megatlon.com.ar' };
const instancia = (datos) => ({ ...datos, save: jest.fn(() => Promise.resolve()), toJSON() { return { ...datos }; } });

// Regional <- Gerente <- Coordinador
const ESTRUCTURA = [
  { id: 'regional', puesto_superior_id: null },
  { id: 'gerente', puesto_superior_id: 'regional' },
  { id: 'coordinador', puesto_superior_id: 'gerente' }
];

beforeEach(() => {
  Object.values(Puesto).forEach(f => f.mockReset());
  Object.values(Personal).forEach(f => f.mockReset());
  Puesto.findAll.mockResolvedValue(ESTRUCTURA);
});

describe('puestoService', () => {
  it('crea un puesto con superior activo y lo audita', async () => {
    Puesto.findByPk.mockResolvedValue(instancia({ id: 'gerente', activo: true }));
    Puesto.create.mockImplementation(async (d) => instancia({ id: 'nuevo', ...d }));

    const p = await service.crear({ nombre: '  Coordinador de venta ', puesto_superior_id: 'gerente' }, CTX);

    expect(p.nombre).toBe('Coordinador de venta');
    expect(AuditService.registrarAccion).toHaveBeenCalledWith(expect.objectContaining({ modulo: 'puestos', accion: 'crear' }));
  });

  it('rechaza un código duplicado', async () => {
    Puesto.findOne.mockResolvedValue({ id: 'otro' });
    await expect(service.crear({ nombre: 'X', codigo: 'COORD' }, CTX)).rejects.toThrow('Ya existe un puesto con el código COORD');
  });

  it('rechaza un superior inactivo', async () => {
    Puesto.findByPk.mockResolvedValue(instancia({ id: 'gerente', activo: false }));
    await expect(service.crear({ nombre: 'X', puesto_superior_id: 'gerente' }, CTX)).rejects.toThrow('inactivo');
  });

  it('no permite poner un puesto debajo de un subordinado suyo', async () => {
    Puesto.findByPk.mockImplementation(async (id) => instancia({ id, activo: true, nombre: id }));
    await expect(service.actualizar('regional', { puesto_superior_id: 'coordinador' }, CTX)).rejects.toThrow('ciclo');
  });

  it('actualiza el superior cuando es válido', async () => {
    const coord = instancia({ id: 'coordinador', nombre: 'Coord', activo: true, puesto_superior_id: 'gerente' });
    Puesto.findByPk.mockImplementation(async (id) => (id === 'coordinador' ? coord : instancia({ id, activo: true })));

    await service.actualizar('coordinador', { puesto_superior_id: 'regional' }, CTX);

    expect(coord.puesto_superior_id).toBe('regional');
    expect(coord.save).toHaveBeenCalled();
  });

  it('no da de baja un puesto con ocupantes o con puestos que dependen de él', async () => {
    Puesto.findByPk.mockResolvedValue(instancia({ id: 'gerente', activo: true }));

    Personal.count.mockResolvedValue(1);
    Puesto.count.mockResolvedValue(0);
    await expect(service.desactivar('gerente', CTX)).rejects.toThrow('personas asignadas');

    Personal.count.mockResolvedValue(0);
    Puesto.count.mockResolvedValue(2);
    await expect(service.desactivar('gerente', CTX)).rejects.toThrow('dependen de este');
  });

  it('asigna y quita personas, solo a puestos activos', async () => {
    const ana = instancia({ id: 'ana', nombre: 'Ana', apellido: 'Gómez', activo: true, puesto_id: null });
    Personal.findByPk.mockResolvedValue(ana);

    Puesto.findByPk.mockResolvedValue(instancia({ id: 'gerente', nombre: 'Gerente', activo: false }));
    await expect(service.asignarPersona('ana', 'gerente', CTX)).rejects.toThrow('inactivo');

    Puesto.findByPk.mockResolvedValue(instancia({ id: 'gerente', nombre: 'Gerente', activo: true }));
    await service.asignarPersona('ana', 'gerente', CTX);
    expect(ana.puesto_id).toBe('gerente');

    await service.asignarPersona('ana', null, CTX);
    expect(ana.puesto_id).toBeNull();

    // Un puesto, una persona
    Personal.findOne.mockResolvedValue({ nombre: 'Beto', apellido: 'Ruiz' });
    await expect(service.asignarPersona('ana', 'gerente', CTX)).rejects.toThrow('ya lo ocupa Beto Ruiz');
    expect(AuditService.registrarAccion).toHaveBeenLastCalledWith(expect.objectContaining({ accion: 'quitar_persona' }));
  });

  it('aprobadorDe: superior de la persona, sin contarse a sí misma', async () => {
    const ana = { id: 'ana', nombre: 'Ana', apellido: 'Gómez', email: 'ana@x' };
    const beto = { id: 'beto', nombre: 'Beto', apellido: 'Ruiz', email: 'beto@x' };
    Puesto.findAll.mockResolvedValue([
      { id: 'gerente', nombre: 'Gerente', puesto_superior_id: null, ocupantes: [beto] },
      { id: 'coordinador', nombre: 'Coordinador', puesto_superior_id: 'gerente', ocupantes: [ana] }
    ]);

    Personal.findByPk.mockResolvedValue({ id: 'ana', puesto_id: 'coordinador' });
    const deAna = await service.aprobadorDe('ana');
    expect(deAna.puesto).toEqual({ id: 'coordinador', nombre: 'Coordinador' });
    expect(deAna.aprobador).toEqual(expect.objectContaining({ puesto_id: 'gerente', escalado: false }));

    Personal.findByPk.mockResolvedValue({ id: 'beto', puesto_id: 'gerente' });
    expect((await service.aprobadorDe('beto')).aprobador).toBeNull();

    Personal.findByPk.mockResolvedValue({ id: 'zoe', puesto_id: null });
    expect(await service.aprobadorDe('zoe')).toEqual({ puesto: null, aprobador: null });
  });

  it('el árbol indica quién aprobaría, escalando vacantes', async () => {
    const beto = { id: 'beto', nombre: 'Beto', apellido: 'Ruiz', email: 'beto@x' };
    Puesto.findAll.mockResolvedValue([
      { id: 'regional', nombre: 'Regional', puesto_superior_id: null, ocupantes: [beto] },
      { id: 'gerente', nombre: 'Gerente', puesto_superior_id: 'regional', ocupantes: [] },
      { id: 'coordinador', nombre: 'Coordinador', puesto_superior_id: 'gerente', ocupantes: [] }
    ]);

    const [regional] = await service.arbol();
    const coordinador = regional.subordinados[0].subordinados[0];

    expect(regional.aprobador).toBeNull();
    expect(coordinador.aprobador).toEqual(expect.objectContaining({ puesto_id: 'regional', puesto_nombre: 'Regional', escalado: true }));
    expect(coordinador.aprobador.ocupantes[0].email).toBe('beto@x');
  });
});
