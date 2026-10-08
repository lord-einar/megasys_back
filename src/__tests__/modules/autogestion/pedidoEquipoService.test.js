// src/__tests__/modules/autogestion/pedidoEquipoService.test.js
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { conTodosLosModelos } from '../../setup/modelsMock.js';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ruta = (p) => resolve(__dirname, '../../../', p);

const mockT = { LOCK: { UPDATE: 'UPDATE' } };
const sequelize = { transaction: jest.fn(async (cb) => cb(mockT)) };
const modelo = () => ({ findAll: jest.fn(), findByPk: jest.fn(), create: jest.fn() });
const PedidoEquipo = modelo();
const Personal = modelo();
const SolicitudAsignacion = modelo();
const PedidoEquipoAdjunto = modelo();

await jest.unstable_mockModule(ruta('models/index.js'), () => conTodosLosModelos({ PedidoEquipo, Personal, SolicitudAsignacion, PedidoEquipoAdjunto, sequelize }));

const solicitudService = {
  validarDatosReposicion: jest.fn(() => Promise.resolve()),
  crearDesdePedido: jest.fn(async () => ({ id: 'sol-1' })),
  notificarCreadaPorId: jest.fn(() => Promise.resolve()),
  agregarAdjuntoDePedido: jest.fn(() => Promise.resolve())
};
const puestoService = { aprobadorDe: jest.fn() };
const notificaciones = { notificarAprobador: jest.fn(() => Promise.resolve()), notificarResultado: jest.fn(() => Promise.resolve()) };

await jest.unstable_mockModule(ruta('modules/solicitudesAsignacion/services/solicitudAsignacionService.js'), () => ({ default: solicitudService }));
await jest.unstable_mockModule(ruta('modules/puestos/services/puestoService.js'), () => ({ default: puestoService }));
await jest.unstable_mockModule(ruta('modules/autogestion/services/pedidoEquipoNotificationService.js'), () => ({ default: notificaciones }));
await jest.unstable_mockModule(ruta('shared/utils/logger.js'), () => ({ default: { info: jest.fn(), error: jest.fn(), warn: jest.fn() } }));

const { default: service } = await import(ruta('modules/autogestion/services/pedidoEquipoService.js'));

const instancia = (datos) => ({ ...datos, getCodigo: () => 'PE-0001', save: jest.fn(() => Promise.resolve()) });
const DATOS = { tipo_equipo: 'celular', motivo: 'nuevo_puesto', observacion: '  Lo necesito  ' };

beforeEach(() => {
  jest.clearAllMocks();
  Personal.findByPk.mockResolvedValue({ id: 'ana', activo: true });
  PedidoEquipo.findAll.mockResolvedValue([]);
  SolicitudAsignacion.findAll.mockResolvedValue([]);
  PedidoEquipo.create.mockImplementation(async (d) => instancia({ id: 'p-1', ...d }));
  PedidoEquipo.findByPk.mockImplementation(async () => instancia({ id: 'p-1', estado: 'pendiente_superior', aprobador_personal_id: 'beto', solicitante_personal_id: 'ana' }));
});

describe('pedidoEquipoService.crear', () => {
  it('sin puesto en el organigrama no deja pedir', async () => {
    puestoService.aprobadorDe.mockResolvedValue({ puesto: null, aprobador: null });
    await expect(service.crear('ana', DATOS)).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining('puesto') });
    expect(PedidoEquipo.create).not.toHaveBeenCalled();
  });

  it('con superior queda pendiente para el ocupante del puesto aprobador y le avisa', async () => {
    puestoService.aprobadorDe.mockResolvedValue({
      puesto: { id: 'coord' }, aprobador: { puesto_id: 'gerente', ocupantes: [{ id: 'beto' }], escalado: false }
    });
    await service.crear('ana', DATOS);
    expect(PedidoEquipo.create).toHaveBeenCalledWith(expect.objectContaining({
      solicitante_personal_id: 'ana', aprobador_personal_id: 'beto', aprobador_puesto_id: 'gerente', observacion: 'Lo necesito'
    }));
    expect(notificaciones.notificarAprobador).toHaveBeenCalled();
    expect(solicitudService.crearDesdePedido).not.toHaveBeenCalled();
  });

  it('sin superior en la cadena se autoaprueba y crea la solicitud', async () => {
    puestoService.aprobadorDe.mockResolvedValue({ puesto: { id: 'dir' }, aprobador: null });
    await service.crear('ana', DATOS);
    expect(PedidoEquipo.create).toHaveBeenCalledWith(expect.objectContaining({ estado: 'aprobado', autoaprobado: true }), expect.anything());
    expect(solicitudService.crearDesdePedido).toHaveBeenCalled();
    expect(notificaciones.notificarResultado).toHaveBeenCalled();
  });

  it('rechaza un duplicado en curso', async () => {
    PedidoEquipo.findAll.mockResolvedValue([{ tipo_equipo: 'celular', estado: 'pendiente_superior' }]);
    await expect(service.crear('ana', DATOS)).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('pedidoEquipoService.aprobar / rechazar', () => {
  it('solo el aprobador asignado decide', async () => {
    await expect(service.aprobar('p-1', 'ana')).rejects.toMatchObject({ statusCode: 403 });
    await expect(service.rechazar('p-1', 'ana', { motivo: 'x' })).rejects.toMatchObject({ statusCode: 403 });
  });

  it('aprobar crea la solicitud, guarda la nota y avisa', async () => {
    const p = instancia({ id: 'p-1', estado: 'pendiente_superior', aprobador_personal_id: 'beto', solicitante_personal_id: 'ana' });
    PedidoEquipo.findByPk.mockResolvedValue(p);
    await service.aprobar('p-1', 'beto', { nota: ' ok ' });
    expect(p.estado).toBe('aprobado');
    expect(p.nota_aprobacion).toBe('ok');
    expect(p.solicitud_asignacion_id).toBe('sol-1');
    expect(solicitudService.crearDesdePedido).toHaveBeenCalledWith(p, expect.objectContaining({ actorPersonalId: 'beto' }), mockT);
    expect(solicitudService.notificarCreadaPorId).toHaveBeenCalledWith('sol-1');
  });

  it('rechazar exige motivo y no crea solicitud', async () => {
    await expect(service.rechazar('p-1', 'beto', { motivo: '  ' })).rejects.toMatchObject({ statusCode: 400 });
    const p = instancia({ id: 'p-1', estado: 'pendiente_superior', aprobador_personal_id: 'beto' });
    PedidoEquipo.findByPk.mockResolvedValue(p);
    await service.rechazar('p-1', 'beto', { motivo: 'No corresponde' });
    expect(p.estado).toBe('rechazado');
    expect(solicitudService.crearDesdePedido).not.toHaveBeenCalled();
  });

  it('un pedido ya decidido no se vuelve a decidir', async () => {
    PedidoEquipo.findByPk.mockResolvedValue(instancia({ id: 'p-1', estado: 'aprobado', aprobador_personal_id: 'beto' }));
    await expect(service.aprobar('p-1', 'beto')).rejects.toMatchObject({ statusCode: 400 });
  });
});
