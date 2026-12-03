// src/__tests__/modules/visitas/visitaEdicionPolicy.test.js
import { describe, it, expect } from '@jest/globals';
import { prepararEdicion } from '../../../modules/visitas/services/visitaEdicionPolicy.js';

const pendiente = { estado: 'programada', fecha: '2026-12-10' };

describe('prepararEdicion()', () => {
    it('solo toma los campos del formulario', () => {
        const { cambios } = prepararEdicion(pendiente, {
            motivo: 'Revisar wifi', observaciones: 'x', casos_tickets: ['C1'],
            estado: 'realizada', token_feedback: 'abc', creado_por_id: 'otro', id: 'otro-id'
        });
        expect(cambios).toEqual({ motivo: 'Revisar wifi', observaciones: 'x', casos_tickets: ['C1'] });
    });

    it('rechaza editar una visita realizada o cancelada', () => {
        expect(() => prepararEdicion({ ...pendiente, estado: 'realizada' }, { motivo: 'x' })).toThrow('realizada');
        expect(() => prepararEdicion({ ...pendiente, estado: 'cancelada' }, { fecha: '2026-12-11' })).toThrow('cancelada');
        try {
            prepararEdicion({ ...pendiente, estado: 'cancelada' }, {});
        } catch (err) {
            expect(err.status).toBe(400);
        }
    });

    it('cambiar la fecha tras el recordatorio vuelve la visita a programada', () => {
        const { cambios } = prepararEdicion({ estado: 'recordatorio_enviado', fecha: '2026-12-10' }, { fecha: '2026-12-11T00:00:00.000Z' });
        expect(cambios).toEqual({ fecha: '2026-12-11', estado: 'programada' });
    });

    it('la misma fecha no cambia el estado', () => {
        const { cambios } = prepararEdicion({ estado: 'recordatorio_enviado', fecha: '2026-12-10' }, { fecha: '2026-12-10', motivo: 'x' });
        expect(cambios).toEqual({ fecha: '2026-12-10', motivo: 'x' });
    });

    it('a la serie no se le propaga la fecha ni los tickets', () => {
        const { cambiosSerie } = prepararEdicion(pendiente, { fecha: '2026-12-11', casos_tickets: ['C1'], motivo: 'm', tecnico_asignado_id: 't' });
        expect(cambiosSerie).toEqual({ motivo: 'm', tecnico_asignado_id: 't' });
    });
});
