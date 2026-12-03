// src/__tests__/modules/puestos/puestoPolicy.test.js
import { describe, it, expect } from '@jest/globals';
import { generaCiclo, primerSuperiorOcupado, construirArbol } from '../../../modules/puestos/services/puestoPolicy.js';

// Regional <- Gerente <- Coordinador <- Vendedor ; Otro suelto
const superiorDe = new Map([
  ['regional', null],
  ['gerente', 'regional'],
  ['coordinador', 'gerente'],
  ['vendedor', 'coordinador'],
  ['otro', null]
]);

describe('generaCiclo', () => {
  it('detecta poner un puesto debajo de sí mismo o de un subordinado', () => {
    expect(generaCiclo('gerente', 'gerente', superiorDe)).toBe(true);
    expect(generaCiclo('gerente', 'vendedor', superiorDe)).toBe(true);
  });

  it('acepta superiores válidos o ninguno', () => {
    expect(generaCiclo('vendedor', 'regional', superiorDe)).toBe(false);
    expect(generaCiclo('otro', 'coordinador', superiorDe)).toBe(false);
    expect(generaCiclo('gerente', null, superiorDe)).toBe(false);
  });

  it('no se cuelga con un ciclo previo en los datos', () => {
    const roto = new Map([['a', 'b'], ['b', 'a'], ['c', null]]);
    expect(generaCiclo('c', 'a', roto)).toBe(true);
  });
});

describe('primerSuperiorOcupado', () => {
  const ana = { id: 'ana' };
  const beto = { id: 'beto' };

  it('devuelve el superior directo si está ocupado', () => {
    const ocupantes = new Map([['coordinador', [ana]], ['gerente', [beto]]]);
    expect(primerSuperiorOcupado('vendedor', superiorDe, ocupantes)).toEqual({ puestoId: 'coordinador', ocupantes: [ana], saltos: 1 });
  });

  it('si está vacante escala al superior del superior', () => {
    const ocupantes = new Map([['regional', [beto]]]);
    expect(primerSuperiorOcupado('vendedor', superiorDe, ocupantes)).toEqual({ puestoId: 'regional', ocupantes: [beto], saltos: 3 });
  });

  it('sin nadie en la cadena, sin superior o sin puesto devuelve null', () => {
    expect(primerSuperiorOcupado('vendedor', superiorDe, new Map())).toBeNull();
    expect(primerSuperiorOcupado('regional', superiorDe, new Map([['regional', [ana]]]))).toBeNull();
    expect(primerSuperiorOcupado(null, superiorDe, new Map())).toBeNull();
  });

  it('no se cuelga con un ciclo en los datos', () => {
    const roto = new Map([['a', 'b'], ['b', 'a']]);
    expect(primerSuperiorOcupado('a', roto, new Map())).toBeNull();
  });
});

describe('construirArbol', () => {
  it('anida por superior y ordena por nombre', () => {
    const arbol = construirArbol([
      { id: 'g', nombre: 'Gerente', puesto_superior_id: 'r' },
      { id: 'r', nombre: 'Regional', puesto_superior_id: null },
      { id: 'c2', nombre: 'Coord. B', puesto_superior_id: 'g' },
      { id: 'c1', nombre: 'Coord. A', puesto_superior_id: 'g' }
    ]);
    expect(arbol.map(n => n.id)).toEqual(['r']);
    expect(arbol[0].subordinados[0].subordinados.map(n => n.id)).toEqual(['c1', 'c2']);
  });

  it('un superior ausente o un ciclo dejan el nodo como raíz', () => {
    const arbol = construirArbol([
      { id: 'x', nombre: 'Huérfano', puesto_superior_id: 'no-existe' },
      { id: 'a', nombre: 'A', puesto_superior_id: 'b' },
      { id: 'b', nombre: 'B', puesto_superior_id: 'a' }
    ]);
    expect(arbol.map(n => n.id).sort()).toEqual(['a', 'b', 'x']);
  });
});
