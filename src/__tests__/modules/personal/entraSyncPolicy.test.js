// src/__tests__/modules/personal/entraSyncPolicy.test.js
import { describe, it, expect } from '@jest/globals';
import {
  nombreSedeDeGrupo,
  variantesNombreSede,
  sedeUnica,
  limpiarNombre,
  limpiarTelefono,
  nombreYApellido,
  resolverRolId
} from '../../../modules/personal/services/entraSyncPolicy.js';

describe('nombreSedeDeGrupo', () => {
  it('toma la parte media del grupo, con espacios', () => {
    expect(nombreSedeDeGrupo('Megacore_Palermo_Gerentes')).toBe('Palermo');
    expect(nombreSedeDeGrupo('Megacore_Fiter_Belgrano_Gerentes')).toBe('Fiter Belgrano');
  });

  it('aplica las excepciones, con espacios o con guion bajo', () => {
    expect(nombreSedeDeGrupo('Megacore_Madero_Gerentes')).toBe('Puerto Madero');
    expect(nombreSedeDeGrupo('Megacore_Fiter_Mansilla_Gerentes')).toBe('Fiter Barrio Norte');
    expect(nombreSedeDeGrupo('Megacore_Martinez_2_Gerentes')).toBe('Martínez II');
  });

  it('devuelve null si el grupo no tiene el formato y vacío si la sede está vacía', () => {
    expect(nombreSedeDeGrupo('Megacore_Gerentes')).toBeNull();
    expect(nombreSedeDeGrupo('Megacore__Gerentes')).toBe('');
  });
});

describe('variantesNombreSede', () => {
  it('genera la versión separada por mayúsculas y la versión sin espacios', () => {
    expect(variantesNombreSede('BarrioNorte')).toEqual({ exacto: 'BarrioNorte', separado: 'Barrio Norte', sinEspacios: 'BarrioNorte' });
    expect(variantesNombreSede('La Imprenta')).toEqual({ exacto: 'La Imprenta', separado: 'La  Imprenta', sinEspacios: 'LaImprenta' });
  });
});

describe('sedeUnica', () => {
  it('una sede -> esa; ninguna o varias -> null', () => {
    expect(sedeUnica(new Set(['s1']))).toBe('s1');
    expect(sedeUnica(new Set())).toBeNull();
    expect(sedeUnica(new Set(['s1', 's2']))).toBeNull();
  });
});

describe('limpieza de datos', () => {
  it('limpiarNombre deja letras y espacios y repara la ñ', () => {
    expect(limpiarNombre(' Mu�oz-Pérez 2 ')).toBe('MuñozPérez');
    expect(limpiarNombre(null)).toBe('');
  });

  it('limpiarTelefono toma el primero y descarta formatos inválidos', () => {
    expect(limpiarTelefono('+54 11 1234-5678 / 11 9999')).toBe('+54 11 1234-5678');
    expect(limpiarTelefono('int. 123')).toBe('123');
    // Sin dígitos devuelve null para no pisar el teléfono existente
    expect(limpiarTelefono('sin numero')).toBeNull();
    expect(limpiarTelefono(' - ')).toBeNull();
    expect(limpiarTelefono(null)).toBeNull();
  });
});

describe('nombreYApellido', () => {
  it('usa givenName y surname', () => {
    expect(nombreYApellido({ givenName: 'Ana', surname: 'Gómez', displayName: 'X' })).toEqual({ nombre: 'Ana', apellido: 'Gómez' });
  });

  it('si faltan, parte el displayName', () => {
    expect(nombreYApellido({ displayName: 'Ana María Gómez' })).toEqual({ nombre: 'Ana', apellido: 'María Gómez' });
    expect(nombreYApellido({ displayName: 'Ana' })).toEqual({ nombre: 'Ana', apellido: 'Sin Apellido' });
  });

  it('con givenName y surname no necesita displayName', () => {
    expect(nombreYApellido({ givenName: 'Ana', surname: 'Gómez' })).toEqual({ nombre: 'Ana', apellido: 'Gómez' });
  });

  it('si la limpieza deja vacío, usa valores por defecto', () => {
    expect(nombreYApellido({ givenName: '123', surname: '***', displayName: 'x' })).toEqual({ nombre: 'Usuario', apellido: 'EntraID' });
  });
});

describe('resolverRolId', () => {
  const roles = [
    { id: 'r-gerentes', nombre: 'Gerentes' },
    { id: 'r-club', nombre: 'Club Manager' },
    { id: 'r-venta', nombre: 'Coordinador de venta' },
    { id: 'r-pileta', nombre: 'Coordinador de pileta' },
    { id: 'r-sistemas', nombre: 'Sistemas' }
  ];
  const base = { roles, rolPorDefectoId: 'r-gerentes' };

  it('coincide por nombre exacto o contenido en el título', () => {
    expect(resolverRolId({ ...base, jobTitle: 'Club Manager' })).toBe('r-club');
    expect(resolverRolId({ ...base, jobTitle: 'Club Manager Sede Palermo' })).toBe('r-club');
  });

  it('usa los alias de coordinadores', () => {
    expect(resolverRolId({ ...base, jobTitle: 'Coord. Ventas' })).toBe('r-venta');
    expect(resolverRolId({ ...base, jobTitle: 'Responsable Pileta' })).toBe('r-pileta');
  });

  it('sin coincidencia o sin título usa el rol por defecto', () => {
    expect(resolverRolId({ ...base, jobTitle: 'Recepcionista' })).toBe('r-gerentes');
    expect(resolverRolId({ ...base, jobTitle: undefined })).toBe('r-gerentes');
  });

  it('conserva los roles protegidos de la persona', () => {
    expect(resolverRolId({ ...base, jobTitle: 'Club Manager', rolActualId: 'r-sistemas' })).toBe('r-sistemas');
    expect(resolverRolId({ ...base, jobTitle: 'Club Manager', rolActualId: 'r-venta' })).toBe('r-club');
  });
});
