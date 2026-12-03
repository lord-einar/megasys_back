// src/__tests__/modules/autogestion/pedidoEquipoNotificationService.test.js
import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const enviarEmail = jest.fn(() => Promise.resolve());

await jest.unstable_mockModule(resolve(__dirname, '../../../shared/services/emailService.js'), () => ({ default: { enviarEmail } }));
await jest.unstable_mockModule(resolve(__dirname, '../../../shared/utils/logger.js'), () => ({
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

const { default: notificaciones } = await import(resolve(__dirname, '../../../modules/autogestion/services/pedidoEquipoNotificationService.js'));

const pedido = (campos = {}) => ({
  id: 'p-1',
  tipo_equipo: 'celular',
  motivo: 'nuevo_puesto',
  observacion: 'Lo necesito <script>alert(1)</script>',
  estado: 'pendiente_superior',
  solicitante: { nombre: 'Ana', apellido: 'Gómez', email: 'ana@megatlon.com.ar', sede: { nombre_sede: 'Palermo' }, puesto: { nombre: 'Coordinadora' } },
  aprobador: { nombre: 'Beto', apellido: 'Ruiz', email: 'beto@megatlon.com.ar' },
  getCodigo: () => 'PE-0001',
  ...campos
});

beforeEach(() => enviarEmail.mockClear());

describe('pedidoEquipoNotificationService', () => {
  it('avisa al aprobador con el link al pedido y escapa el texto de la persona', async () => {
    await notificaciones.notificarAprobador(pedido());
    const [to, asunto, html] = enviarEmail.mock.calls[0];
    expect(to).toEqual(['beto@megatlon.com.ar']);
    expect(asunto).toContain('Ana Gómez');
    expect(html).toContain('/autogestion/aprobar/p-1');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
  });

  it('avisa el rechazo a quien pidió, con el motivo', async () => {
    await notificaciones.notificarResultado(pedido({ estado: 'rechazado', motivo_rechazo: 'No corresponde <b>ahora</b>' }));
    const [to, asunto, html] = enviarEmail.mock.calls[0];
    expect(to).toEqual(['ana@megatlon.com.ar']);
    expect(asunto).toBe('Tu pedido de equipo fue rechazado');
    expect(html).toContain('No corresponde &lt;b&gt;ahora&lt;/b&gt;');
  });

  it('distingue aprobado por el superior de cargado directo', async () => {
    await notificaciones.notificarResultado(pedido({ estado: 'aprobado', nota_aprobacion: 'Dale' }));
    await notificaciones.notificarResultado(pedido({ estado: 'aprobado', autoaprobado: true, aprobador: null }));
    expect(enviarEmail.mock.calls[0][1]).toBe('Tu pedido de equipo fue aprobado');
    expect(enviarEmail.mock.calls[0][2]).toContain('Dale');
    expect(enviarEmail.mock.calls[1][1]).toBe('Tu pedido de equipo fue cargado');
  });

  it('un mail que falla no lanza', async () => {
    enviarEmail.mockRejectedValueOnce(new Error('SMTP caído'));
    await expect(notificaciones.notificarAprobador(pedido())).resolves.toEqual(expect.objectContaining({ sent: false }));
  });

  it('recuerda al aprobador con el número de recordatorio y la fecha límite', async () => {
    await notificaciones.notificarRecordatorio(pedido(), { numero: 2, total: 3, venceEn: new Date('2026-10-15T15:00:00Z') });
    const [to, asunto, html] = enviarEmail.mock.calls[0];
    expect(to).toEqual(['beto@megatlon.com.ar']);
    expect(asunto).toBe('Recordatorio 2 de 3: pedido de equipo de Ana Gómez');
    expect(html).toContain('15/10/2026');
    expect(html).toContain('/autogestion/aprobar/p-1');
  });

  it('avisa a quien pidió que el pedido se dio de baja por falta de respuesta', async () => {
    await notificaciones.notificarResultado(pedido({ estado: 'vencido' }));
    const [to, asunto, html] = enviarEmail.mock.calls[0];
    expect(to).toEqual(['ana@megatlon.com.ar']);
    expect(asunto).toBe('Tu pedido de equipo se dio de baja');
    expect(html).toContain('Beto Ruiz no respondió');
  });
});
