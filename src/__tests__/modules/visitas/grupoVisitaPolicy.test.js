// src/__tests__/modules/visitas/grupoVisitaPolicy.test.js
import { describe, it, expect } from '@jest/globals';
import { validarGrupo, nombrePorDefecto } from '../../../modules/visitas/services/grupoVisitaPolicy.js';

const responsablePorSede = { s1: 'jose', s2: 'jose', s3: 'jose', s4: 'jose', s5: 'lucas', s6: null };
const nombrePorSede = { s1: 'Center', s2: 'Fiter Center', s5: 'Olivos', s6: 'Huérfana' };

describe('validarGrupo()', () => {
    it('acepta 2 o 3 sedes del mismo técnico que no están en otro grupo', () => {
        expect(validarGrupo({ sedeIds: ['s1', 's2', 's3'], maxPorDia: 3, responsablePorSede })).toEqual([]);
    });

    it('rechaza grupos de una sede o de más sedes que las de un día', () => {
        expect(validarGrupo({ sedeIds: ['s1'], maxPorDia: 3, responsablePorSede })[0]).toMatch(/al menos 2/);
        expect(validarGrupo({ sedeIds: ['s1', 's2', 's3', 's4'], maxPorDia: 3, responsablePorSede })[0]).toMatch(/hasta 3/);
    });

    it('rechaza mezclar técnicos, sedes sin responsable o inexistentes', () => {
        expect(validarGrupo({ sedeIds: ['s1', 's5'], maxPorDia: 3, responsablePorSede })).toContain('Las sedes de un grupo tienen que ser del mismo técnico');
        expect(validarGrupo({ sedeIds: ['s1', 's6'], maxPorDia: 3, responsablePorSede, nombrePorSede })).toContain('Sin técnico responsable: Huérfana');
        expect(validarGrupo({ sedeIds: ['s1', 'x'], maxPorDia: 3, responsablePorSede })).toContain('Sedes inexistentes: x');
    });

    it('rechaza una sede que ya está en otro grupo, diciendo cuál', () => {
        const errores = validarGrupo({
            sedeIds: ['s1', 's2'], maxPorDia: 3, responsablePorSede, nombrePorSede,
            grupoActualPorSede: { s2: 'Microcentro' }
        });
        expect(errores).toEqual(['Ya están en otro grupo: Fiter Center (Microcentro)']);
    });

    it('no cuenta sedes repetidas dos veces', () => {
        expect(validarGrupo({ sedeIds: ['s1', 's1'], maxPorDia: 3, responsablePorSede })[0]).toMatch(/al menos 2/);
    });
});

describe('nombrePorDefecto()', () => {
    it('une los nombres ordenados', () => {
        expect(nombrePorDefecto(['Puerto Madero', 'Barracas'])).toBe('Barracas + Puerto Madero');
    });
});
