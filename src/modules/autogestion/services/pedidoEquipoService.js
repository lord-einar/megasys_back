// Pedidos de equipos de autogestión: la persona pide para sí misma, su superior
// (organigrama de puestos) aprueba o rechaza y, al aprobar, se crea la
// solicitud de asignación. Sin superior en la cadena, se crea directamente.
import {
  Inventario,
  PedidoEquipo,
  PedidoEquipoAdjunto,
  Personal,
  Puesto,
  Sede,
  SolicitudAsignacion,
  TipoArticulo,
  sequelize
} from '../../../models/index.js';
import solicitudAsignacionService from '../../solicitudesAsignacion/services/solicitudAsignacionService.js';
import puestoService from '../../puestos/services/puestoService.js';
import pedidoEquipoNotificationService from './pedidoEquipoNotificationService.js';
import { DIAS_RECORDATORIOS, accionPendiente, motivoDuplicado, puedeCancelar, puedeDecidir, venceEn } from './pedidoEquipoPolicy.js';
import logger from '../../../shared/utils/logger.js';

const conStatus = (mensaje, statusCode) => Object.assign(new Error(mensaje), { statusCode });

const PERSONA = ['id', 'nombre', 'apellido', 'email'];

const includeCompleto = () => [
  {
    model: Personal, as: 'solicitante', attributes: PERSONA,
    include: [
      { model: Sede, as: 'sede', attributes: ['id', 'nombre_sede'] },
      { model: Puesto, as: 'puesto', attributes: ['id', 'nombre'] }
    ]
  },
  { model: Personal, as: 'aprobador', attributes: PERSONA },
  { model: Puesto, as: 'aprobadorPuesto', attributes: ['id', 'nombre'] },
  {
    model: Inventario, as: 'inventarioAnterior', attributes: ['id', 'marca', 'modelo', 'numero_serie', 'imei'],
    include: [{ model: TipoArticulo, as: 'tipoArticulo', attributes: ['nombre'] }]
  },
  { model: SolicitudAsignacion, as: 'solicitud', attributes: ['id', 'numero', 'estado'] },
  { model: PedidoEquipoAdjunto, as: 'adjuntos', attributes: ['id', 'tipo', 'url', 'nombre_original', 'mime_type'] }
];

class PedidoEquipoService {
  async obtener(id) {
    return PedidoEquipo.findByPk(id, { include: includeCompleto() });
  }

  /**
   * Crea un pedido de la persona logueada. Exige que tenga puesto en el
   * organigrama (sin puesto no se sabe quién aprueba). Si nadie arriba suyo
   * tiene ocupante, se autoaprueba y se crea la solicitud en el momento.
   */
  async crear(personalId, { tipo_equipo, motivo, observacion, inventario_anterior_id = null, denuncia_presentada = null }) {
    const personal = await Personal.findByPk(personalId, { attributes: ['id', 'activo'] });
    if (!personal?.activo) throw conStatus('Tu usuario no figura como personal activo', 403);

    await solicitudAsignacionService.validarDatosReposicion({
      tipo_equipo, motivo, beneficiario_personal_id: personalId, inventario_anterior_id, denuncia_presentada
    });

    const [pedidos, solicitudes] = await Promise.all([
      PedidoEquipo.findAll({ where: { solicitante_personal_id: personalId }, attributes: ['tipo_equipo', 'estado'] }),
      SolicitudAsignacion.findAll({ where: { beneficiario_personal_id: personalId }, attributes: ['tipo_equipo', 'estado'] })
    ]);
    const duplicado = motivoDuplicado(tipo_equipo, pedidos, solicitudes);
    if (duplicado) throw conStatus(duplicado, 400);

    const { puesto, aprobador } = await puestoService.aprobadorDe(personalId);
    if (!puesto) throw conStatus('Todavía no tenés un puesto en el organigrama. Consultá con RRHH antes de pedir un equipo.', 400);

    const base = {
      solicitante_personal_id: personalId,
      tipo_equipo,
      motivo,
      observacion: observacion.trim(),
      inventario_anterior_id: inventario_anterior_id || null,
      denuncia_presentada: motivo === 'reposicion_robo' ? !!denuncia_presentada : null
    };

    if (!aprobador) return this.crearAutoaprobado(base);

    const pedido = await PedidoEquipo.create({
      ...base,
      aprobador_personal_id: aprobador.ocupantes[0].id,
      aprobador_puesto_id: aprobador.puesto_id,
      vence_en: venceEn(new Date())
    });
    logger.info('Pedido de equipo creado', { id: pedido.id, aprobador: aprobador.ocupantes[0].email });

    const completo = await this.obtener(pedido.id);
    pedidoEquipoNotificationService.notificarAprobador(completo).catch(() => {});
    return completo;
  }

  async crearAutoaprobado(base) {
    const pedido = await sequelize.transaction(async (t) => {
      const p = await PedidoEquipo.create({ ...base, estado: 'aprobado', autoaprobado: true, decision_fecha: new Date() }, { transaction: t });
      const solicitud = await solicitudAsignacionService.crearDesdePedido(p, {
        actorPersonalId: base.solicitante_personal_id,
        comentario: `Pedido ${p.getCodigo()} de autogestión: sin superior asignado, se cargó directamente`
      }, t);
      p.solicitud_asignacion_id = solicitud.id;
      await p.save({ transaction: t });
      return p;
    });

    logger.info('Pedido de equipo autoaprobado', { id: pedido.id, solicitud: pedido.solicitud_asignacion_id });
    solicitudAsignacionService.notificarCreadaPorId(pedido.solicitud_asignacion_id).catch(() => {});
    const completo = await this.obtener(pedido.id);
    pedidoEquipoNotificationService.notificarResultado(completo).catch(() => {});
    return completo;
  }

  /** Pedidos de la persona, del más nuevo al más viejo. */
  async listarDe(personalId) {
    return PedidoEquipo.findAll({
      where: { solicitante_personal_id: personalId },
      include: includeCompleto(),
      order: [['created_at', 'DESC']],
      limit: 50
    });
  }

  /** Pedidos que esperan la decisión de la persona. */
  async pendientesDeAprobar(personalId) {
    return PedidoEquipo.findAll({
      where: { aprobador_personal_id: personalId, estado: 'pendiente_superior' },
      include: includeCompleto(),
      order: [['created_at', 'ASC']]
    });
  }

  /** Detalle para el aprobador (también pedidos ya decididos, para ver el resultado). */
  async obtenerParaAprobar(id, personalId) {
    const pedido = await this.obtener(id);
    if (!pedido) throw conStatus('Pedido no encontrado', 404);
    if (pedido.aprobador_personal_id !== personalId) throw conStatus('Este pedido no lo tenés que aprobar vos', 403);
    return pedido;
  }

  async cancelar(id, personalId) {
    const pedido = await PedidoEquipo.findByPk(id);
    if (!pedido) throw conStatus('Pedido no encontrado', 404);
    if (!puedeCancelar(pedido, personalId)) throw conStatus('Solo podés cancelar tus pedidos que esperan aprobación', 400);
    pedido.estado = 'cancelado';
    pedido.decision_fecha = new Date();
    await pedido.save();
    return this.obtener(id);
  }

  async aprobar(id, personalId, { nota = null } = {}) {
    const pedido = await sequelize.transaction(async (t) => {
      const p = await this.bloquearParaDecidir(id, personalId, t);
      const solicitud = await solicitudAsignacionService.crearDesdePedido(p, {
        actorPersonalId: personalId,
        comentario: `Pedido ${p.getCodigo()} de autogestión aprobado por su superior${nota ? `: ${nota}` : ''}`
      }, t);
      p.estado = 'aprobado';
      p.decision_fecha = new Date();
      p.nota_aprobacion = nota?.trim() || null;
      p.solicitud_asignacion_id = solicitud.id;
      await p.save({ transaction: t });
      return p;
    });

    logger.info('Pedido de equipo aprobado', { id, solicitud: pedido.solicitud_asignacion_id });
    solicitudAsignacionService.notificarCreadaPorId(pedido.solicitud_asignacion_id).catch(() => {});
    const completo = await this.obtener(id);
    pedidoEquipoNotificationService.notificarResultado(completo).catch(() => {});
    return completo;
  }

  async rechazar(id, personalId, { motivo }) {
    if (!motivo?.trim()) throw conStatus('Indicá el motivo del rechazo', 400);
    await sequelize.transaction(async (t) => {
      const p = await this.bloquearParaDecidir(id, personalId, t);
      p.estado = 'rechazado';
      p.decision_fecha = new Date();
      p.motivo_rechazo = motivo.trim();
      await p.save({ transaction: t });
    });

    logger.info('Pedido de equipo rechazado', { id });
    const completo = await this.obtener(id);
    pedidoEquipoNotificationService.notificarResultado(completo).catch(() => {});
    return completo;
  }

  /**
   * Recordatorios y vencimiento de los pedidos sin respuesta (lo corre el cron).
   * Cada cambio es un UPDATE condicionado al estado y al contador, así una
   * aprobación simultánea o una segunda instancia no generan mails repetidos.
   */
  async procesarPendientes(ahora = new Date()) {
    const pendientes = await PedidoEquipo.findAll({ where: { estado: 'pendiente_superior' } });
    const resultado = { recordatorios: 0, vencidos: 0 };

    for (const pedido of pendientes) {
      const accion = accionPendiente(pedido, ahora);
      if (!accion) continue;
      try {
        if (accion === 'vencer') {
          const [n] = await PedidoEquipo.update(
            { estado: 'vencido', decision_fecha: ahora },
            { where: { id: pedido.id, estado: 'pendiente_superior' } }
          );
          if (!n) continue;
          resultado.vencidos++;
          logger.info('Pedido de equipo vencido sin respuesta', { id: pedido.id });
          await pedidoEquipoNotificationService.notificarResultado(await this.obtener(pedido.id));
        } else {
          const enviados = pedido.recordatorios_enviados;
          const [n] = await PedidoEquipo.update(
            { recordatorios_enviados: enviados + 1, ultimo_recordatorio_en: ahora },
            { where: { id: pedido.id, estado: 'pendiente_superior', recordatorios_enviados: enviados } }
          );
          if (!n) continue;
          resultado.recordatorios++;
          await pedidoEquipoNotificationService.notificarRecordatorio(await this.obtener(pedido.id), {
            numero: enviados + 1, total: DIAS_RECORDATORIOS.length, venceEn: pedido.vence_en
          });
        }
      } catch (err) {
        logger.error('Pedido de equipo: error procesando pendiente', { id: pedido.id, error: err.message });
      }
    }
    return resultado;
  }

  async bloquearParaDecidir(id, personalId, t) {
    const pedido = await PedidoEquipo.findByPk(id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!pedido) throw conStatus('Pedido no encontrado', 404);
    if (pedido.aprobador_personal_id !== personalId) throw conStatus('Este pedido no lo tenés que aprobar vos', 403);
    if (!puedeDecidir(pedido, personalId)) throw conStatus('El pedido ya no está esperando tu aprobación', 400);
    return pedido;
  }

  /**
   * Adjunta la denuncia o la foto de rotura a un pedido propio. Si el pedido ya
   * generó la solicitud (autoaprobado), el adjunto también se agrega a ella.
   */
  async agregarAdjunto(id, personalId, { tipo, filename, url, nombre_original, tamanio, mime_type }) {
    const pedido = await PedidoEquipo.findByPk(id);
    if (!pedido || pedido.solicitante_personal_id !== personalId) throw conStatus('Pedido no encontrado', 404);
    if (!['pendiente_superior', 'aprobado'].includes(pedido.estado)) throw conStatus('El pedido ya no admite adjuntos', 400);

    return sequelize.transaction(async (t) => {
      const adjunto = await PedidoEquipoAdjunto.create(
        { pedido_id: id, tipo, filename, url, nombre_original, tamanio, mime_type },
        { transaction: t }
      );
      if (pedido.solicitud_asignacion_id) {
        await solicitudAsignacionService.agregarAdjuntoDePedido(pedido.solicitud_asignacion_id, adjunto, personalId, t);
      }
      return adjunto;
    });
  }
}

export default new PedidoEquipoService();
