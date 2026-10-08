// Mails de los pedidos de autogestión: al aprobador (pedido nuevo y
// recordatorios) y a quien pidió (resultado o baja por falta de respuesta). Nunca lanzan: un mail que falla no frena el pedido.
import emailService from '../../../shared/services/emailService.js';
import logger from '../../../shared/utils/logger.js';
import { urlAutogestion } from './urls.js';

const TIPOS = { celular: 'Celular', notebook: 'Notebook', pc_escritorio: 'PC de escritorio' };
const MOTIVOS = {
  nuevo_ingreso: 'Nuevo ingreso', nuevo_puesto: 'Nuevo puesto', reposicion_robo: 'Reposición por robo',
  reposicion_perdida: 'Reposición por pérdida', reposicion_rotura: 'Reposición por rotura',
  cambio_equipo: 'Cambio de equipo', otro: 'Otro'
};

// El texto lo escribe la persona: se escapa antes de entrar al HTML
const escapar = (v) => String(v ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const nombre = (p) => (p ? `${p.nombre} ${p.apellido}` : '');

function html(pedido, { titulo, mensaje, link, textoLink, extra = '' }) {
  const s = pedido.solicitante;
  const fila = (k, v) => `<tr><td style="padding:4px 12px 4px 0;color:#4a5866">${k}</td><td><strong>${escapar(v)}</strong></td></tr>`;
  return `
    <div style="font-family:Arial,sans-serif;color:#1c2733;line-height:1.5;max-width:600px">
      <h2 style="margin-bottom:8px">${escapar(titulo)}</h2>
      <p>${mensaje}</p>
      <table style="border-collapse:collapse;margin:16px 0">
        ${fila('Pedido', pedido.getCodigo())}
        ${fila('Persona', nombre(s))}
        ${s?.sede ? fila('Sede', s.sede.nombre_sede) : ''}
        ${s?.puesto ? fila('Puesto', s.puesto.nombre) : ''}
        ${fila('Equipo', TIPOS[pedido.tipo_equipo] || pedido.tipo_equipo)}
        ${fila('Motivo', MOTIVOS[pedido.motivo] || pedido.motivo)}
      </table>
      <p style="white-space:pre-line;background:#f2f4f3;padding:12px;border-radius:6px">${escapar(pedido.observacion)}</p>
      ${extra}
      <p style="margin-top:20px"><a href="${link}" style="background:#0c646a;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-weight:bold">${textoLink}</a></p>
      <p style="color:#4a5866;font-size:13px">Vas a tener que ingresar con tu cuenta de Megatlon (Microsoft 365).</p>
    </div>`;
}

async function enviar(to, asunto, cuerpo, pedido) {
  try {
    if (!to) return { sent: false };
    await emailService.enviarEmail([to], asunto, cuerpo);
    logger.info('Pedido de equipo: mail enviado', { pedido: pedido.id, asunto });
    return { sent: true };
  } catch (err) {
    logger.error('Pedido de equipo: error enviando mail', { pedido: pedido.id, error: err.message });
    return { sent: false, error: err.message };
  }
}

class PedidoEquipoNotificationService {
  /** Al superior: hay un pedido esperando su aprobación. */
  async notificarAprobador(pedido) {
    const titulo = `Pedido de equipo para aprobar: ${nombre(pedido.solicitante)}`;
    return enviar(pedido.aprobador?.email, titulo, html(pedido, {
      titulo,
      mensaje: `${escapar(nombre(pedido.solicitante))} pidió un equipo y necesita tu aprobación. Si lo aprobás, pasa a Infraestructura para asignarlo; si lo rechazás, tenés que indicar el motivo.`,
      link: urlAutogestion(`/aprobar/${pedido.id}`),
      textoLink: 'Revisar el pedido'
    }), pedido);
  }

  /** Al superior: el pedido sigue esperando (n de los recordatorios). */
  async notificarRecordatorio(pedido, { numero, total, venceEn }) {
    const titulo = `Recordatorio ${numero} de ${total}: pedido de equipo de ${nombre(pedido.solicitante)}`;
    const fecha = new Date(venceEn).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' });
    return enviar(pedido.aprobador?.email, titulo, html(pedido, {
      titulo,
      mensaje: `El pedido de ${escapar(nombre(pedido.solicitante))} sigue esperando tu aprobación. Si no lo aprobás o rechazás antes del <strong>${fecha}</strong>, se da de baja y la persona tiene que pedirlo de nuevo.`,
      link: urlAutogestion(`/aprobar/${pedido.id}`),
      textoLink: 'Revisar el pedido'
    }), pedido);
  }

  /** A quien pidió: aprobado, rechazado, cargado directo (sin superior) o vencido. */
  async notificarResultado(pedido) {
    const textos = {
      aprobado: pedido.autoaprobado
        ? ['Tu pedido de equipo fue cargado', 'No tenés un superior asignado en el organigrama, así que tu pedido se cargó directamente. Infraestructura va a revisarlo.']
        : ['Tu pedido de equipo fue aprobado', `${escapar(nombre(pedido.aprobador))} aprobó tu pedido. Infraestructura va a revisarlo para asignarte el equipo.`],
      rechazado: ['Tu pedido de equipo fue rechazado', `${escapar(nombre(pedido.aprobador))} rechazó tu pedido.`],
      vencido: ['Tu pedido de equipo se dio de baja', `${escapar(nombre(pedido.aprobador))} no respondió tu pedido a tiempo, así que se dio de baja. Si todavía necesitás el equipo, podés pedirlo de nuevo o hablarlo con tu superior.`]
    };
    const [titulo, mensaje] = textos[pedido.estado] || [];
    if (!titulo) return { sent: false };

    const extra = pedido.estado === 'rechazado'
      ? `<p><strong>Motivo:</strong> ${escapar(pedido.motivo_rechazo)}</p>`
      : (pedido.nota_aprobacion ? `<p><strong>Nota de tu superior:</strong> ${escapar(pedido.nota_aprobacion)}</p>` : '');

    return enviar(pedido.solicitante?.email, titulo, html(pedido, {
      titulo, mensaje, extra, link: urlAutogestion(), textoLink: 'Ver mis pedidos'
    }), pedido);
  }
}

export default new PedidoEquipoNotificationService();
