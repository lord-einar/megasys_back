// src/__tests__/modules/sedes/responsableSedePolicy.test.js
import { describe, it, expect } from '@jest/globals';
import { esRolTecnico } from '../../../modules/sedes/services/responsableSedePolicy.js';

describe('esRolTecnico()', () => {
    it('acepta los roles de técnico, sin importar mayúsculas ni tildes', () => {
        expect(esRolTecnico('Tecnico sede')).toBe(true);
        expect(esRolTecnico('Técnico Sede')).toBe(true);
        expect(esRolTecnico('Sistemas')).toBe(true);
        expect(esRolTecnico('soporte tecnico')).toBe(true);
    });

    it('rechaza otros roles o vacío', () => {
        expect(esRolTecnico('Coordinador de Venta')).toBe(false);
        expect(esRolTecnico('')).toBe(false);
        expect(esRolTecnico(undefined)).toBe(false);
    });
});
