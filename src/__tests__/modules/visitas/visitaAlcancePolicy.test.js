// src/__tests__/modules/visitas/visitaAlcancePolicy.test.js
import { describe, it, expect } from '@jest/globals';
import {
    resolverAlcance,
    visitaDentroDeAlcance,
    puedeOperarEnSede
} from '../../../modules/visitas/services/visitaAlcancePolicy.js';

const YO = 'tec-1';

describe('visitaAlcancePolicy', () => {
    describe('resolverAlcance()', () => {
        it('super_admin sin pedir filtro ve todo aunque tenga sedes', () => {
            expect(resolverAlcance({ rol: 'super_admin', personalId: YO, sedeIds: ['s1'] })).toBeNull();
        });

        it('super_admin con sedes puede pedir solo las suyas (no forzado)', () => {
            expect(resolverAlcance({ rol: 'super_admin', personalId: YO, sedeIds: ['s1'], soloMisSedes: true }))
                .toEqual({ sedeIds: ['s1'], tecnicoId: YO, forzado: false });
        });

        it('super_admin sin sedes ignora el filtro', () => {
            expect(resolverAlcance({ rol: 'super_admin', personalId: YO, sedeIds: [], soloMisSedes: true })).toBeNull();
        });

        it('helpdesk sin sedes ve todo', () => {
            expect(resolverAlcance({ rol: 'helpdesk', personalId: YO })).toBeNull();
        });

        it('helpdesk con sedes queda restringido a ellas', () => {
            expect(resolverAlcance({ rol: 'helpdesk', personalId: YO, sedeIds: ['s1'] }))
                .toEqual({ sedeIds: ['s1'], tecnicoId: YO, forzado: true });
        });

        it('support con sedes queda restringido y no puede desactivarlo', () => {
            expect(resolverAlcance({ rol: 'support', personalId: YO, sedeIds: ['s1', 's2', 's1'], soloMisSedes: false }))
                .toEqual({ sedeIds: ['s1', 's2'], tecnicoId: YO, forzado: true });
        });

        it('support sin sedes solo ve lo asignado a su nombre', () => {
            expect(resolverAlcance({ rol: 'support', personalId: YO, sedeIds: [] }))
                .toEqual({ sedeIds: [], tecnicoId: YO, forzado: true });
        });
    });

    describe('visitaDentroDeAlcance()', () => {
        const alcance = { sedeIds: ['s1'], tecnicoId: YO, forzado: true };

        it('sin alcance todo está permitido', () => {
            expect(visitaDentroDeAlcance(null, { sede_id: 'otra', tecnico_asignado_id: 'otro' })).toBe(true);
        });

        it('visita de una sede propia', () => {
            expect(visitaDentroDeAlcance(alcance, { sede_id: 's1', tecnico_asignado_id: 'otro' })).toBe(true);
        });

        it('cobertura: visita asignada al usuario en una sede ajena', () => {
            expect(visitaDentroDeAlcance(alcance, { sede_id: 's9', tecnico_asignado_id: YO })).toBe(true);
        });

        it('visita ajena en sede ajena', () => {
            expect(visitaDentroDeAlcance(alcance, { sede_id: 's9', tecnico_asignado_id: 'otro' })).toBe(false);
        });
    });

    describe('puedeOperarEnSede()', () => {
        it('sin alcance cualquier sede', () => {
            expect(puedeOperarEnSede(null, 's9')).toBe(true);
        });

        it('solo sedes propias con alcance', () => {
            const alcance = { sedeIds: ['s1'], tecnicoId: YO, forzado: true };
            expect(puedeOperarEnSede(alcance, 's1')).toBe(true);
            expect(puedeOperarEnSede(alcance, 's9')).toBe(false);
        });
    });
});
