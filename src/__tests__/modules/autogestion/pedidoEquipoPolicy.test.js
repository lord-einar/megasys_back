// src/__tests__/modules/autogestion/pedidoEquipoPolicy.test.js
import { describe, it, expect } from '@jest/globals';
import { venceEn, puedeCancelar, puedeDecidir, motivoDuplicado } from '../../../modules/autogestion/services/pedidoEquipoPolicy.js';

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
});
