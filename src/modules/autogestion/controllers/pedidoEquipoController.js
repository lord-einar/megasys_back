// src/modules/autogestion/controllers/pedidoEquipoController.js
import pedidoEquipoService from '../services/pedidoEquipoService.js';
import { guardarAdjunto } from '../../../shared/middleware/uploadAdjunto.js';
import { success, error } from '../../../shared/utils/response.js';
import logger from '../../../shared/utils/logger.js';

const yo = (req) => req.autogestion.personalId;

// Respuesta estándar; status del error (400/403/404 del service, 500 si no)
const accion = (descripcion, fn) => async (req, res) => {
  try {
    const { data, mensaje, status } = await fn(req);
    return success(res, data, mensaje, status);
  } catch (err) {
    if (!err.statusCode) logger.error(`Error ${descripcion}:`, err);
    return error(res, err.message, err.statusCode || 500);
  }
};

class PedidoEquipoController {
  crear = accion('creando pedido de equipo', async (req) => {
    const pedido = await pedidoEquipoService.crear(yo(req), req.body);
    return {
      data: pedido,
      mensaje: pedido.autoaprobado ? 'Pedido cargado: Infraestructura lo va a revisar' : 'Pedido enviado a tu superior para que lo apruebe',
      status: 201
    };
  });

  misPedidos = accion('listando pedidos propios', async (req) => ({ data: await pedidoEquipoService.listarDe(yo(req)) }));

  cancelar = accion('cancelando pedido', async (req) => ({
    data: await pedidoEquipoService.cancelar(req.params.id, yo(req)),
    mensaje: 'Pedido cancelado'
  }));

  subirAdjunto = accion('subiendo adjunto de pedido', async (req) => {
    if (!['denuncia', 'rotura'].includes(req.body?.tipo)) throw Object.assign(new Error('Tipo de adjunto inválido'), { statusCode: 400 });
    if (!req.file) throw Object.assign(new Error('No se recibió ningún archivo'), { statusCode: 400 });
    const archivo = await guardarAdjunto(req.file, `pedidos-equipo/${req.params.id}`);
    return {
      data: await pedidoEquipoService.agregarAdjunto(req.params.id, yo(req), { tipo: req.body.tipo, ...archivo }),
      mensaje: 'Adjunto cargado',
      status: 201
    };
  });

  pendientesDeAprobar = accion('listando pedidos para aprobar', async (req) => ({
    data: await pedidoEquipoService.pendientesDeAprobar(yo(req))
  }));

  paraAprobar = accion('obteniendo pedido para aprobar', async (req) => ({
    data: await pedidoEquipoService.obtenerParaAprobar(req.params.id, yo(req))
  }));

  aprobar = accion('aprobando pedido', async (req) => ({
    data: await pedidoEquipoService.aprobar(req.params.id, yo(req), { nota: req.body?.nota }),
    mensaje: 'Pedido aprobado: pasó a Infraestructura'
  }));

  rechazar = accion('rechazando pedido', async (req) => ({
    data: await pedidoEquipoService.rechazar(req.params.id, yo(req), { motivo: req.body?.motivo }),
    mensaje: 'Pedido rechazado'
  }));
}

export default new PedidoEquipoController();
