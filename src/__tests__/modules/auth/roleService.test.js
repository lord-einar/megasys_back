// src/__tests__/modules/auth/roleService.test.js
import { jest, describe, it, expect } from '@jest/globals';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

await jest.unstable_mockModule(resolve(__dirname, '../../../shared/utils/logger.js'), () => ({
  default: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }
}));

const { default: roleService } = await import(resolve(__dirname, '../../../modules/auth/services/roleService.js'));

describe('roleService.grupoArea', () => {
  it('devuelve el área del usuario', () => {
    expect(roleService.grupoArea({ hasInfraestructura: true })).toBe('infraestructura');
    expect(roleService.grupoArea({ hasRRHH: true })).toBe('rrhh');
    expect(roleService.grupoArea({ hasCompras: true })).toBe('compras');
  });

  it('con varios grupos prioriza Infraestructura > RRHH > Compras', () => {
    expect(roleService.grupoArea({ hasCompras: true, hasRRHH: true })).toBe('rrhh');
    expect(roleService.grupoArea({ hasCompras: true, hasRRHH: true, hasInfraestructura: true })).toBe('infraestructura');
  });

  it('devuelve null sin área o sin análisis', () => {
    expect(roleService.grupoArea({ hasSoporte: true })).toBeNull();
    expect(roleService.grupoArea(undefined)).toBeNull();
  });
});
