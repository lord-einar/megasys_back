// src/__tests__/modules/solicitudesAsignacion/solicitudAsignacionService.test.js
// Tests de caracterización del workflow de solicitudes de asignación: fijan el
// comportamiento actual antes de separar el service (auditoría, Fase 1). Las
// aserciones miran el resultado (estado, inventario, asignaciones, remito), no
// qué service interno lo escribe, para que sigan valiendo tras el refactor.
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { conTodosLosModelos } from '../../setup/modelsMock.js';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const MOTIVOS_REPOSICION = ['reposicion_robo', 'reposicion_perdida', 'reposicion_rotura'];

// sequelize.transaction(cb) ejecuta el callback con una transacción falsa
const mockT = { LOCK: { UPDATE: 'UPDATE' } };
const mockSequelize = {
  transaction: jest.fn(async (cb) => cb(mockT)),
  query: jest.fn(),
  fn: jest.fn(),
  col: jest.fn()
};

const modelo = () => ({
  create: jest.fn(),
  findByPk: jest.fn(),
  findOne: jest.fn(),
  findAll: jest.fn(),
  findAndCountAll: jest.fn(),
  count: jest.fn(),
  update: jest.fn()
});

const modelsPath = resolve(__dirname, '../../../models/index.js');
const notificationPath = resolve(__dirname, '../../../modules/solicitudesAsignacion/services/solicitudAsignacionNotificationService.js');
const stockAlertPath = resolve(__dirname, '../../../modules/solicitudesAsignacion/services/stockAlertService.js');
const loggerPath = resolve(__dirname, '../../../shared/utils/logger.js');
const auditServicePath = resolve(__dirname, '../../../shared/services/auditService.js');
// Dependencias de infraestructura de remitoService (mails, PDF, tokens): sin efectos en tests
const infraestructuraPaths = ['emailService', 'pdfService', 'tokenService']
  .map(n => resolve(__dirname, `../../../shared/services/${n}.js`));
const servicePath = resolve(__dirname, '../../../modules/solicitudesAsignacion/services/solicitudAsignacionService.js');

await jest.unstable_mockModule(modelsPath, () => conTodosLosModelos({
  SolicitudAsignacion: modelo(),
  SolicitudAsignacionHistorial: modelo(),
  Personal: modelo(),
  Inventario: modelo(),
  AsignacionInventario: modelo(),
  TipoArticulo: modelo(),
  Remito: modelo(),
  RemitoDetalle: modelo(),
  HistorialMovimiento: modelo(),
  sequelize: mockSequelize
}));

const notificar = () => jest.fn(() => Promise.resolve());
await jest.unstable_mockModule(notificationPath, () => ({
  default: {
    notificarCreada: notificar(),
    notificarEditada: notificar(),
    notificarSolicitudCompra: notificar(),
    notificarAprobadaInfra: notificar(),
    notificarAprobadaRrhh: notificar(),
    notificarBorradorGenerado: notificar(),
    notificarRechazada: notificar(),
    notificarCancelada: notificar(),
    reenviarAviso: notificar()
  }
}));

await jest.unstable_mockModule(stockAlertPath, () => ({
  default: { checkYNotificar: jest.fn(() => Promise.resolve()) }
}));

await jest.unstable_mockModule(auditServicePath, () => ({
  default: { registrarAccion: jest.fn(() => Promise.resolve({})) }
}));

for (const ruta of infraestructuraPaths) {
  await jest.unstable_mockModule(ruta, () => ({ default: {} }));
}

await jest.unstable_mockModule(loggerPath, () => ({
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

const {
  SolicitudAsignacion,
  SolicitudAsignacionHistorial,
  Personal,
  Inventario,
  AsignacionInventario,
  TipoArticulo,
  Remito,
  RemitoDetalle
} = await import(modelsPath);
const { default: notificaciones } = await import(notificationPath);
const { default: stockAlertService } = await import(stockAlertPath);
const { default: AuditService } = await import(auditServicePath);
const { default: service } = await import(servicePath);

// ---------- Fixtures ----------

const INFRA = { email: 'infra@megatlon.com.ar', roleAnalysis: { hasInfraestructura: true } };
const RRHH = { email: 'rrhh@megatlon.com.ar', roleAnalysis: { hasRRHH: true } };
const COMPRAS = { email: 'compras@megatlon.com.ar', roleAnalysis: { hasCompras: true } };
const INFRA_Y_RRHH = { email: 'ambos@megatlon.com.ar', roleAnalysis: { hasInfraestructura: true, hasRRHH: true } };

const ACTOR = { id: 'actor-1', email: 'actor@megatlon.com.ar', activo: true };
const BENEFICIARIO = { id: 'ben-1', activo: true, sede_id: 'sede-destino' };

function crearSolicitud(campos = {}) {
  return {
    id: 'sol-1',
    numero: 1,
    tipo_equipo: 'celular',
    motivo: 'nuevo_ingreso',
    estado: 'pendiente_infra',
    beneficiario_personal_id: BENEFICIARIO.id,
    inventario_asignado_id: null,
    inventario_anterior_id: null,
    compra_pendiente: false,
    equipo_asignado_por_compras: false,
    remito_id: null,
    denuncia_presentada: null,
    ...campos,
    save: jest.fn(() => Promise.resolve()),
    esReposicion() { return MOTIVOS_REPOSICION.includes(this.motivo); },
    getCodigo() { return 'SA-0001'; },
    getDataValue(campo) { return this[campo]; },
    set(campo, valor) { this[campo] = valor; }
  };
}

function crearEquipo(campos = {}) {
  return {
    id: 'inv-1',
    marca: 'Samsung',
    modelo: 'A15',
    estado: 'disponible',
    activo: true,
    sede_id: 'sede-origen',
    tipo_articulo_id: 'tipo-celular',
    ...campos,
    save: jest.fn(() => Promise.resolve())
  };
}

function crearAsignacion(campos = {}) {
  return { activo: true, fecha_devolucion: null, ...campos, save: jest.fn(() => Promise.resolve()) };
}

const TIPOS = { 'tipo-celular': { id: 'tipo-celular', nombre: 'Celular' }, 'tipo-notebook': { id: 'tipo-notebook', nombre: 'Notebook' } };

// Prepara los mocks para una solicitud y un conjunto de equipos por id
function escenario({ solicitud, equipos = [], asignaciones = [] }) {
  SolicitudAsignacion.findByPk.mockResolvedValue(solicitud);
  Personal.findOne.mockResolvedValue(ACTOR);
  Personal.findByPk.mockImplementation(async (id) => (id === BENEFICIARIO.id ? BENEFICIARIO : null));
  const porId = Object.fromEntries(equipos.map(e => [e.id, e]));
  Inventario.findByPk.mockImplementation(async (id) => porId[id] || null);
  TipoArticulo.findByPk.mockImplementation(async (id) => TIPOS[id] || null);
  AsignacionInventario.findOne.mockImplementation(async ({ where }) =>
    asignaciones.find(a => a.inventario_id === where.inventario_id && a.personal_id === where.personal_id && a.activo) || null);
  AsignacionInventario.create.mockImplementation(async (datos) => ({ id: 'asig-nueva', ...datos }));
  SolicitudAsignacionHistorial.create.mockResolvedValue({});
  mockSequelize.query.mockResolvedValue([{ numero: 7 }]);
  Remito.create.mockImplementation(async (datos) => ({ id: 'remito-1', ...datos }));
  RemitoDetalle.create.mockResolvedValue({});
}

const accionesHistorial = () => SolicitudAsignacionHistorial.create.mock.calls.map(([datos]) => datos.accion);

beforeEach(() => {
  SolicitudAsignacion.create.mockReset();
  SolicitudAsignacion.findByPk.mockReset();
  Inventario.findByPk.mockReset();
  AsignacionInventario.findOne.mockReset();
  AsignacionInventario.create.mockReset();
  Remito.create.mockReset();
});

// ---------- Tests ----------

describe('SolicitudAsignacionService', () => {
  describe('crear', () => {
    const base = {
      tipo_equipo: 'celular',
      motivo: 'nuevo_ingreso',
      observacion_solicitante: 'Ingresa el lunes',
      beneficiario_personal_id: BENEFICIARIO.id
    };

    beforeEach(() => {
      escenario({ solicitud: crearSolicitud() });
      SolicitudAsignacion.create.mockImplementation(async (datos) => ({ id: 'sol-nueva', numero: 5, ...datos }));
    });

    it('crea en pendiente_infra con el grupo del solicitante y lo registra en el historial', async () => {
      await service.crear(base, RRHH);

      const [datos] = SolicitudAsignacion.create.mock.calls[0];
      expect(datos.estado).toBe('pendiente_infra');
      expect(datos.solicitante_grupo).toBe('rrhh');
      expect(datos.solicitante_personal_id).toBe(ACTOR.id);
      expect(accionesHistorial()).toEqual(['creada']);
      expect(notificaciones.notificarCreada).toHaveBeenCalled();
    });

    it('exige el equipo actual en una reposición', async () => {
      await expect(service.crear({ ...base, motivo: 'reposicion_rotura' }, INFRA))
        .rejects.toThrow('obligatorio indicar el equipo actual');
    });

    it('rechaza un equipo anterior que no está asignado al beneficiario', async () => {
      await expect(service.crear({ ...base, motivo: 'reposicion_rotura', inventario_anterior_id: 'inv-ajeno' }, INFRA))
        .rejects.toThrow('no está asignado actualmente al beneficiario');
    });

    it('exige indicar la denuncia en reposición por robo', async () => {
      escenario({
        solicitud: crearSolicitud(),
        equipos: [crearEquipo({ id: 'inv-viejo' })],
        asignaciones: [crearAsignacion({ inventario_id: 'inv-viejo', personal_id: BENEFICIARIO.id })]
      });
      Inventario.findByPk.mockResolvedValue({ tipoArticulo: TIPOS['tipo-celular'] });

      await expect(service.crear({ ...base, motivo: 'reposicion_robo', inventario_anterior_id: 'inv-viejo' }, INFRA))
        .rejects.toThrow('debe indicarse si se presentó denuncia');
    });

    it('no acepta equipo anterior si el motivo no es reposición', async () => {
      await expect(service.crear({ ...base, inventario_anterior_id: 'inv-viejo' }, INFRA))
        .rejects.toThrow('solo aplica a reposiciones');
    });
  });

  describe('solicitarCompra', () => {
    it('marca la compra pendiente sin cambiar el estado', async () => {
      const s = crearSolicitud();
      escenario({ solicitud: s });

      await service.solicitarCompra(s.id, {}, INFRA);

      expect(s.compra_pendiente).toBe(true);
      expect(s.estado).toBe('pendiente_infra');
      expect(accionesHistorial()).toEqual(['solicitud_compra']);
    });

    it('solo se permite en pendiente_infra y sin equipo', async () => {
      escenario({ solicitud: crearSolicitud({ estado: 'pendiente_rrhh' }) });
      await expect(service.solicitarCompra('sol-1', {}, INFRA)).rejects.toThrow('Solo se puede solicitar compra');

      escenario({ solicitud: crearSolicitud({ inventario_asignado_id: 'inv-1' }) });
      await expect(service.solicitarCompra('sol-1', {}, INFRA)).rejects.toThrow('ya tiene un equipo asignado');
    });
  });

  describe('aprobarInfra', () => {
    it('exige equipo asignado o compra pendiente', async () => {
      escenario({ solicitud: crearSolicitud() });
      await expect(service.aprobarInfra('sol-1', {}, INFRA)).rejects.toThrow('debés asignar un equipo');
    });

    it('con compra pendiente pasa a pendiente_rrhh', async () => {
      const s = crearSolicitud({ compra_pendiente: true });
      escenario({ solicitud: s });

      await service.aprobarInfra(s.id, {}, INFRA);

      expect(s.estado).toBe('pendiente_rrhh');
      expect(s.infra_asignador_id).toBe(ACTOR.id);
      expect(accionesHistorial()).toEqual(['aprobada_infra']);
    });
  });

  describe('asignarEquipo (Infraestructura)', () => {
    it('pone el equipo en uso, crea la asignación al beneficiario y no avanza el estado', async () => {
      const s = crearSolicitud({ compra_pendiente: true });
      const equipo = crearEquipo();
      escenario({ solicitud: s, equipos: [equipo] });

      await service.asignarEquipo(s.id, { inventario_id: equipo.id }, INFRA);

      expect(equipo.estado).toBe('en_uso');
      expect(AsignacionInventario.create).toHaveBeenCalledWith(
        expect.objectContaining({ inventario_id: equipo.id, personal_id: BENEFICIARIO.id, activo: true }),
        expect.anything()
      );
      expect(s.inventario_asignado_id).toBe(equipo.id);
      expect(s.compra_pendiente).toBe(false);
      expect(s.equipo_asignado_por_compras).toBe(false);
      expect(s.estado).toBe('pendiente_infra');
      expect(accionesHistorial()).toEqual(['equipo_asignado']);
      expect(stockAlertService.checkYNotificar).toHaveBeenCalledWith('Samsung', 'A15', 'tipo-celular');
    });

    it('registra la asignación en la auditoría', async () => {
      const s = crearSolicitud();
      escenario({ solicitud: s, equipos: [crearEquipo()] });

      await service.asignarEquipo(s.id, { inventario_id: 'inv-1' }, INFRA);

      expect(AuditService.registrarAccion).toHaveBeenCalledWith(expect.objectContaining({
        usuario_email: INFRA.email,
        modulo: 'asignaciones',
        accion: 'asignar_equipo',
        recurso_id: 'inv-1',
        valores_nuevos: expect.objectContaining({ solicitud_id: s.id, personal_id: BENEFICIARIO.id, asignado_por: 'infraestructura' })
      }));
    });

    it('rechaza un equipo no disponible', async () => {
      escenario({ solicitud: crearSolicitud(), equipos: [crearEquipo({ estado: 'en_uso' })] });
      await expect(service.asignarEquipo('sol-1', { inventario_id: 'inv-1' }, INFRA)).rejects.toThrow('no está disponible');
    });

    it('rechaza un equipo de otro tipo', async () => {
      escenario({ solicitud: crearSolicitud(), equipos: [crearEquipo({ tipo_articulo_id: 'tipo-notebook' })] });
      await expect(service.asignarEquipo('sol-1', { inventario_id: 'inv-1' }, INFRA)).rejects.toThrow('pero la solicitud es de');
    });

    it('no asigna si ya hay equipo o si la solicitud está finalizada', async () => {
      escenario({ solicitud: crearSolicitud({ inventario_asignado_id: 'inv-9' }), equipos: [crearEquipo()] });
      await expect(service.asignarEquipo('sol-1', { inventario_id: 'inv-1' }, INFRA)).rejects.toThrow('ya tiene un equipo asignado');

      escenario({ solicitud: crearSolicitud({ estado: 'finalizada' }), equipos: [crearEquipo()] });
      await expect(service.asignarEquipo('sol-1', { inventario_id: 'inv-1' }, INFRA)).rejects.toThrow('No se puede asignar equipo desde el estado finalizada');
    });

    it('en una reposición da de baja el equipo anterior y cierra su asignación', async () => {
      const s = crearSolicitud({ motivo: 'reposicion_rotura', inventario_anterior_id: 'inv-viejo' });
      const nuevo = crearEquipo();
      const viejo = crearEquipo({ id: 'inv-viejo', estado: 'en_uso' });
      const asigVieja = crearAsignacion({ inventario_id: 'inv-viejo', personal_id: BENEFICIARIO.id });
      escenario({ solicitud: s, equipos: [nuevo, viejo], asignaciones: [asigVieja] });

      await service.asignarEquipo(s.id, { inventario_id: nuevo.id, equipo_anterior_accion: 'dado_de_baja' }, INFRA);

      expect(viejo.estado).toBe('dado_de_baja');
      expect(viejo.activo).toBe(false);
      expect(asigVieja.activo).toBe(false);
      expect(asigVieja.fecha_devolucion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(s.equipo_anterior_accion).toBe('dado_de_baja');
    });
  });

  describe('asignarEquipo (Compras)', () => {
    it('solo puede asignar celulares', async () => {
      escenario({ solicitud: crearSolicitud({ tipo_equipo: 'notebook' }), equipos: [crearEquipo({ tipo_articulo_id: 'tipo-notebook' })] });
      await expect(service.asignarEquipo('sol-1', { inventario_id: 'inv-1' }, COMPRAS)).rejects.toThrow('Compras solo puede asignar celulares');
    });

    it('antes de las aprobaciones asigna sin generar borrador', async () => {
      const s = crearSolicitud({ estado: 'pendiente_rrhh' });
      escenario({ solicitud: s, equipos: [crearEquipo()] });

      await service.asignarEquipo(s.id, { inventario_id: 'inv-1' }, COMPRAS);

      expect(s.equipo_asignado_por_compras).toBe(true);
      expect(s.estado).toBe('pendiente_rrhh');
      expect(Remito.create).not.toHaveBeenCalled();
    });

    it('sobre una solicitud aprobada genera el remito borrador y pasa a remito_generado', async () => {
      const s = crearSolicitud({ estado: 'aprobada', compra_pendiente: true });
      escenario({ solicitud: s, equipos: [crearEquipo()] });

      await service.asignarEquipo(s.id, { inventario_id: 'inv-1' }, COMPRAS);

      const [remito] = Remito.create.mock.calls[0];
      expect(remito.estado).toBe('borrador');
      expect(remito.sede_origen_id).toBe('sede-origen');
      expect(remito.sede_destino_id).toBe(BENEFICIARIO.sede_id);
      expect(remito.numero_remito).toMatch(/^REM-\d{4}-007$/);
      expect(RemitoDetalle.create).toHaveBeenCalledWith(
        expect.objectContaining({ remito_id: 'remito-1', inventario_id: 'inv-1', es_prestamo: false }),
        expect.anything()
      );
      expect(s.estado).toBe('remito_generado');
      expect(s.remito_id).toBe('remito-1');
      expect(notificaciones.notificarBorradorGenerado).toHaveBeenCalled();
    });

    it('exige que el equipo tenga sede', async () => {
      escenario({ solicitud: crearSolicitud(), equipos: [crearEquipo({ sede_id: null })] });
      await expect(service.asignarEquipo('sol-1', { inventario_id: 'inv-1' }, COMPRAS)).rejects.toThrow('no tiene sede definida');
    });
  });

  describe('aprobarRrhh', () => {
    it('pasa de pendiente_rrhh a aprobada', async () => {
      const s = crearSolicitud({ estado: 'pendiente_rrhh', inventario_asignado_id: 'inv-1' });
      escenario({ solicitud: s });

      await service.aprobarRrhh(s.id, { observacion: 'ok' }, RRHH);

      expect(s.estado).toBe('aprobada');
      expect(s.rrhh_aprobador_id).toBe(ACTOR.id);
      expect(Remito.create).not.toHaveBeenCalled();
      expect(notificaciones.notificarAprobadaRrhh).toHaveBeenCalled();
    });

    it('si Compras ya había asignado el celular, genera el borrador', async () => {
      const s = crearSolicitud({ estado: 'pendiente_rrhh', inventario_asignado_id: 'inv-1', equipo_asignado_por_compras: true });
      escenario({ solicitud: s, equipos: [crearEquipo()] });

      await service.aprobarRrhh(s.id, {}, RRHH);

      expect(s.estado).toBe('remito_generado');
      expect(Remito.create.mock.calls[0][0].estado).toBe('borrador');
      expect(notificaciones.notificarBorradorGenerado).toHaveBeenCalled();
    });

    it('no aprueba fuera de pendiente_rrhh', async () => {
      escenario({ solicitud: crearSolicitud() });
      await expect(service.aprobarRrhh('sol-1', {}, RRHH)).rejects.toThrow('No se puede aprobar desde el estado pendiente_infra');
    });
  });

  describe('generarRemito', () => {
    it('desde aprobada crea el remito de la sede del equipo a la del beneficiario', async () => {
      const s = crearSolicitud({ estado: 'aprobada', inventario_asignado_id: 'inv-1' });
      escenario({ solicitud: s, equipos: [crearEquipo()] });

      await service.generarRemito(s.id, { tecnico_id: 'tec-1' }, INFRA);

      const [remito] = Remito.create.mock.calls[0];
      expect(remito.sede_origen_id).toBe('sede-origen');
      expect(remito.sede_destino_id).toBe(BENEFICIARIO.sede_id);
      expect(remito.tecnico_asignado_id).toBe('tec-1');
      expect(remito.numero_remito).toMatch(/^REM-\d{4}-007$/);
      expect(s.estado).toBe('remito_generado');
      expect(s.remito_id).toBe('remito-1');
    });

    it('sobre una solicitud ya entregada no cambia el estado', async () => {
      const s = crearSolicitud({ estado: 'finalizada', inventario_asignado_id: 'inv-1' });
      escenario({ solicitud: s, equipos: [crearEquipo()] });

      await service.generarRemito(s.id, {}, INFRA);

      expect(s.estado).toBe('finalizada');
      expect(s.remito_id).toBe('remito-1');
    });

    it('valida remito existente, equipo y sedes', async () => {
      escenario({ solicitud: crearSolicitud({ estado: 'aprobada', inventario_asignado_id: 'inv-1', remito_id: 'r-0' }) });
      await expect(service.generarRemito('sol-1', {}, INFRA)).rejects.toThrow('ya tiene un remito generado');

      escenario({ solicitud: crearSolicitud({ estado: 'aprobada' }) });
      await expect(service.generarRemito('sol-1', {}, INFRA)).rejects.toThrow('no tiene equipo asignado');

      escenario({ solicitud: crearSolicitud({ estado: 'aprobada', inventario_asignado_id: 'inv-1' }), equipos: [crearEquipo({ sede_id: null })] });
      await expect(service.generarRemito('sol-1', {}, INFRA)).rejects.toThrow('no tiene sede definida');

      escenario({ solicitud: crearSolicitud({ estado: 'pendiente_rrhh', inventario_asignado_id: 'inv-1' }) });
      await expect(service.generarRemito('sol-1', {}, INFRA)).rejects.toThrow('No se puede generar remito desde el estado pendiente_rrhh');
    });
  });

  describe('finalizar', () => {
    it('marca entregada una solicitud aprobada con equipo', async () => {
      const s = crearSolicitud({ estado: 'aprobada', inventario_asignado_id: 'inv-1' });
      escenario({ solicitud: s });

      await service.finalizar(s.id, {}, RRHH);

      expect(s.estado).toBe('finalizada');
      expect(s.cierre_personal_id).toBe(ACTOR.id);
      expect(accionesHistorial()).toEqual(['finalizada']);
    });

    it('exige estado aprobado y equipo asignado', async () => {
      escenario({ solicitud: crearSolicitud({ estado: 'pendiente_rrhh', inventario_asignado_id: 'inv-1' }) });
      await expect(service.finalizar('sol-1', {}, RRHH)).rejects.toThrow('No se puede marcar como entregado');

      escenario({ solicitud: crearSolicitud({ estado: 'aprobada' }) });
      await expect(service.finalizar('sol-1', {}, RRHH)).rejects.toThrow('No hay un equipo asignado');
    });
  });

  describe('rechazar', () => {
    it('Infra rechaza en pendiente_infra y libera el equipo asignado', async () => {
      const s = crearSolicitud({ inventario_asignado_id: 'inv-1', equipo_asignado_por_compras: true });
      const equipo = crearEquipo({ estado: 'en_uso' });
      const asignacion = crearAsignacion({ inventario_id: 'inv-1', personal_id: BENEFICIARIO.id });
      escenario({ solicitud: s, equipos: [equipo], asignaciones: [asignacion] });

      await service.rechazar(s.id, { motivo: ' sin presupuesto ' }, INFRA);

      expect(s.estado).toBe('rechazada');
      expect(s.rechazo_motivo).toBe('sin presupuesto');
      expect(equipo.estado).toBe('disponible');
      expect(asignacion.activo).toBe(false);
      expect(s.inventario_asignado_id).toBeNull();
      expect(s.equipo_asignado_por_compras).toBe(false);
      expect(notificaciones.notificarRechazada).toHaveBeenCalled();
      expect(AuditService.registrarAccion).toHaveBeenCalledWith(expect.objectContaining({
        accion: 'liberar_equipo',
        recurso_id: 'inv-1',
        valores_nuevos: expect.objectContaining({ estado_solicitud: 'rechazada' })
      }));
    });

    it('un usuario de Infra y RRHH rechaza en pendiente_rrhh como RRHH', async () => {
      const s = crearSolicitud({ estado: 'pendiente_rrhh' });
      escenario({ solicitud: s });

      await service.rechazar(s.id, { motivo: 'no corresponde' }, INFRA_Y_RRHH);

      expect(s.estado).toBe('rechazada');
      expect(SolicitudAsignacionHistorial.create.mock.calls[0][0].actor_grupo).toBe('rrhh');
    });

    it('valida el grupo según el estado', async () => {
      escenario({ solicitud: crearSolicitud({ estado: 'pendiente_rrhh' }) });
      await expect(service.rechazar('sol-1', { motivo: 'x' }, INFRA)).rejects.toThrow('Solo RRHH puede rechazar');

      escenario({ solicitud: crearSolicitud() });
      await expect(service.rechazar('sol-1', { motivo: 'x' }, RRHH)).rejects.toThrow('Solo Infraestructura puede rechazar');

      escenario({ solicitud: crearSolicitud({ estado: 'aprobada' }) });
      await expect(service.rechazar('sol-1', { motivo: 'x' }, INFRA)).rejects.toThrow('No se puede rechazar desde el estado aprobada');
    });

    it('exige motivo', async () => {
      await expect(service.rechazar('sol-1', { motivo: '  ' }, INFRA)).rejects.toThrow('motivo de rechazo es obligatorio');
    });
  });

  describe('cancelar', () => {
    it('cancela y libera el equipo', async () => {
      const s = crearSolicitud({ estado: 'aprobada', inventario_asignado_id: 'inv-1' });
      const equipo = crearEquipo({ estado: 'en_uso' });
      const asignacion = crearAsignacion({ inventario_id: 'inv-1', personal_id: BENEFICIARIO.id });
      escenario({ solicitud: s, equipos: [equipo], asignaciones: [asignacion] });

      await service.cancelar(s.id, { motivo: 'se fue' }, COMPRAS);

      expect(s.estado).toBe('cancelada');
      expect(equipo.estado).toBe('disponible');
      expect(asignacion.activo).toBe(false);
      expect(SolicitudAsignacionHistorial.create.mock.calls[0][0].actor_grupo).toBe('compras');
    });

    it('sin equipo asignado no registra liberación', async () => {
      escenario({ solicitud: crearSolicitud() });

      await service.cancelar('sol-1', { motivo: 'duplicada' }, INFRA);

      expect(AuditService.registrarAccion).not.toHaveBeenCalled();
    });

    it('no cancela con remito ni en estado terminal', async () => {
      escenario({ solicitud: crearSolicitud({ estado: 'remito_generado', remito_id: 'r-1' }) });
      await expect(service.cancelar('sol-1', { motivo: 'x' }, INFRA)).rejects.toThrow('ya generó remito');

      escenario({ solicitud: crearSolicitud({ estado: 'finalizada' }) });
      await expect(service.cancelar('sol-1', { motivo: 'x' }, INFRA)).rejects.toThrow('No se puede cancelar una solicitud en estado finalizada');
    });
  });

  describe('editar', () => {
    it('no permite editar con equipo asignado', async () => {
      escenario({ solicitud: crearSolicitud({ inventario_asignado_id: 'inv-1' }) });
      await expect(service.editar('sol-1', { observacion_solicitante: 'x' }, INFRA)).rejects.toThrow('ya tiene equipo asignado');
    });

    it('al dejar de ser reposición limpia el equipo anterior y la denuncia', async () => {
      const s = crearSolicitud({ motivo: 'reposicion_robo', inventario_anterior_id: 'inv-viejo', denuncia_presentada: true });
      escenario({ solicitud: s });

      await service.editar(s.id, { motivo: 'nuevo_puesto' }, INFRA);

      expect(s.motivo).toBe('nuevo_puesto');
      expect(s.inventario_anterior_id).toBeNull();
      expect(s.denuncia_presentada).toBeNull();
      const [historial] = SolicitudAsignacionHistorial.create.mock.calls[0];
      expect(historial.accion).toBe('editada');
      expect(Object.keys(historial.diff).sort()).toEqual(['denuncia_presentada', 'inventario_anterior_id', 'motivo']);
    });

    it('al pasar a reposición exige el equipo actual', async () => {
      escenario({ solicitud: crearSolicitud() });
      await expect(service.editar('sol-1', { motivo: 'reposicion_perdida' }, INFRA)).rejects.toThrow('obligatorio indicar el equipo actual');
    });

    it('editar solo la descripción no revalida la reposición', async () => {
      // El equipo anterior ya no está asignado (no hay asignaciones en el escenario)
      const s = crearSolicitud({ motivo: 'reposicion_rotura', inventario_anterior_id: 'inv-viejo' });
      escenario({ solicitud: s });

      await service.editar(s.id, { observacion_solicitante: 'más detalle' }, INFRA);

      expect(s.observacion_solicitante).toBe('más detalle');
    });

    it('sin cambios devuelve error', async () => {
      escenario({ solicitud: crearSolicitud({ observacion_solicitante: 'igual' }) });
      await expect(service.editar('sol-1', { observacion_solicitante: 'igual' }, INFRA)).rejects.toThrow('No hay cambios');
    });
  });
});
