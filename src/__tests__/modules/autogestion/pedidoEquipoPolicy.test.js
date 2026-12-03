// src/__tests__/modules/autogestion/pedidoEquipoPolicy.test.js
import { describe, it, expect } from '@jest/globals';
import { venceEn, puedeCancelar, puedeDecidir, motivoDuplicado, accionPendiente } from '../../../modules/autogestion/services/pedidoEquipoPolicy.js';

const pendiente = { estado: 'pendiente_superior', solicitante_personal_id: 'ana', aprobador_personal_id: 'beto' };

describe('pedidoEquipoPolicy', () => {
  it('vence a los 7 días de creado', () => {
    expect(venceEn(new Date('2026-10-08T12:00:00Z')).toISOString()).toBe('2026-10-15T12:00:00.000Z');
  });

  it('solo quien pidió cancela, y solo pendiente', () => {
    expect(puedeCancelar(pendiente, 'ana')).toBe(true);
    expect(puedeCancelar(pendiente, 'beto')).toBe(false);
    expect(puedeCancelar({ ...pendiente, estado: 'aprobado' }, 'ana')).toBe(false);
  });

  it('solo el aprobador decide, y solo pendiente', () => {
    expect(puedeDecidir(pendiente, 'beto')).toBe(true);
    expect(puedeDecidir(pendiente, 'ana')).toBe(false);
    expect(puedeDecidir({ ...pendiente, estado: 'rechazado' }, 'beto')).toBe(false);
  });

  it('no deja pedir dos veces el mismo tipo de equipo en curso', () => {
    expect(motivoDuplicado('celular', [{ tipo_equipo: 'celular', estado: 'pendiente_superior' }], [])).toMatch('esperando aprobación');
    expect(motivoDuplicado('celular', [], [{ tipo_equipo: 'celular', estado: 'aprobada' }])).toMatch('en curso');
    expect(motivoDuplicado('celular', [{ tipo_equipo: 'celular', estado: 'rechazado' }], [{ tipo_equipo: 'celular', estado: 'finalizada' }])).toBeNull();
    expect(motivoDuplicado('notebook', [{ tipo_equipo: 'celular', estado: 'pendiente_superior' }], [])).toBeNull();
  });

  describe('accionPendiente (recordatorios a los 2, 4 y 6 días; baja a los 7)', () => {
    const creado = new Date('2026-10-01T15:00:00Z');
    const dias = (d, h = 0) => new Date(creado.getTime() + (d * 24 + h) * 3600 * 1000);
    const pedido = (campos = {}) => ({
      estado: 'pendiente_superior', created_at: creado, vence_en: dias(7), recordatorios_enviados: 0, ultimo_recordatorio_en: null, ...campos
    });

    it('nada antes del día 2', () => {
      expect(accionPendiente(pedido(), dias(1, 23))).toBeNull();
    });

    it('recuerda en los días 2, 4 y 6 según cuántos se enviaron', () => {
      expect(accionPendiente(pedido(), dias(2))).toBe('recordar');
      expect(accionPendiente(pedido({ recordatorios_enviados: 1, ultimo_recordatorio_en: dias(2) }), dias(3))).toBeNull();
      expect(accionPendiente(pedido({ recordatorios_enviados: 1, ultimo_recordatorio_en: dias(2) }), dias(4))).toBe('recordar');
      expect(accionPendiente(pedido({ recordatorios_enviados: 2, ultimo_recordatorio_en: dias(4) }), dias(6, 1))).toBe('recordar');
      expect(accionPendiente(pedido({ recordatorios_enviados: 3, ultimo_recordatorio_en: dias(6) }), dias(6, 23))).toBeNull();
    });

    it('si el proceso estuvo parado no manda dos recordatorios seguidos', () => {
      // día 5: debería ir el segundo, pero el primero salió hace 2 horas
      expect(accionPendiente(pedido({ recordatorios_enviados: 1, ultimo_recordatorio_en: dias(4, 22) }), dias(5))).toBeNull();
    });

    it('al llegar a vence_en se da de baja, aunque falten recordatorios', () => {
      expect(accionPendiente(pedido({ recordatorios_enviados: 3 }), dias(7))).toBe('vencer');
      expect(accionPendiente(pedido(), dias(9))).toBe('vencer');
    });

    it('sin vence_en usa 7 días desde la creación', () => {
      expect(accionPendiente(pedido({ vence_en: null, recordatorios_enviados: 3 }), dias(7))).toBe('vencer');
    });

    it('los pedidos ya decididos no hacen nada', () => {
      for (const estado of ['aprobado', 'rechazado', 'cancelado', 'vencido']) {
        expect(accionPendiente(pedido({ estado }), dias(9))).toBeNull();
      }
    });
  });
});
