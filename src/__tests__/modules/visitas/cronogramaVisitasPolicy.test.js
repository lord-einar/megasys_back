// src/__tests__/modules/visitas/cronogramaVisitasPolicy.test.js
import { describe, it, expect } from '@jest/globals';
import {
    diasDeCampo,
    fechasDeAusencias,
    separarAlejadas,
    ordenarPorCercania,
    tamaniosParejos,
    planificarTanda,
    cronogramaDeTecnico,
    generarCronograma,
    visitasALimpiar
} from '../../../modules/visitas/services/cronogramaVisitasPolicy.js';

const sede = (id, lat, lng) => ({ id, nombre: id, lat, lng });
// Cuatro sedes en CABA a pocos km entre sí y una a ~60 km
const CENTRO_A = sede('A', -34.600, -58.380);
const CENTRO_B = sede('B', -34.602, -58.385);
const CENTRO_C = sede('C', -34.610, -58.420);
const CENTRO_D = sede('D', -34.612, -58.425);
const LEJANA = sede('L', -34.879, -58.017);

const contar = (visitas) => visitas.reduce((m, v) => ({ ...m, [v.sede_id]: (m[v.sede_id] || 0) + 1 }), {});

describe('diasDeCampo()', () => {
    it('devuelve solo los días de la semana indicados, sin feriados', () => {
        // Diciembre 2026 arranca martes. Martes y miércoles de la primera quincena:
        const dias = diasDeCampo({ desde: '2026-12-01', hasta: '2026-12-15', diasSemana: [2, 3], noLaborables: ['2026-12-08'] });
        expect(dias).toEqual(['2026-12-01', '2026-12-02', '2026-12-09', '2026-12-15']);
    });

    it('suma los días extra aunque no sean de su día de la semana, salvo feriados', () => {
        const dias = diasDeCampo({
            desde: '2026-12-01', hasta: '2026-12-10', diasSemana: [2],
            extras: ['2026-12-02', '2026-12-08', '2026-12-10'], noLaborables: ['2026-12-08']
        });
        expect(dias).toEqual(['2026-12-01', '2026-12-02', '2026-12-10']);
    });
});

describe('fechasDeAusencias()', () => {
    it('expande los rangos a fechas sueltas, sin repetir', () => {
        expect(fechasDeAusencias([
            { fecha_desde: '2027-01-04', fecha_hasta: '2027-01-06' },
            { fecha_desde: '2027-01-06', fecha_hasta: '2027-01-06' }
        ]).sort()).toEqual(['2027-01-04', '2027-01-05', '2027-01-06']);
    });
});

describe('separarAlejadas()', () => {
    it('marca como alejada la sede sin otra cerca; sin coordenadas no cuenta como alejada', () => {
        const sinUbicacion = { id: 'X', nombre: 'X' };
        const { alejadas, cercanas } = separarAlejadas([CENTRO_A, CENTRO_B, LEJANA, sinUbicacion], 15);
        expect(alejadas.map(s => s.id)).toEqual(['L']);
        expect(cercanas.map(s => s.id)).toEqual(['A', 'B', 'X']);
    });
});

describe('ordenarPorCercania()', () => {
    it('deja juntas a las sedes vecinas y las sin coordenadas al final', () => {
        const ruta = ordenarPorCercania([CENTRO_A, CENTRO_C, { id: 'X', nombre: 'X' }, CENTRO_B, CENTRO_D]).map(s => s.id);
        expect(ruta[4]).toBe('X');
        const posA = ruta.indexOf('A');
        expect(Math.abs(posA - ruta.indexOf('B'))).toBe(1);
        expect(Math.abs(ruta.indexOf('C') - ruta.indexOf('D'))).toBe(1);
    });
});

describe('tamaniosParejos()', () => {
    it('reparte con diferencia de a lo sumo uno', () => {
        expect(tamaniosParejos(8, 3)).toEqual([3, 3, 2]);
        expect(tamaniosParejos(2, 4)).toEqual([1, 1]);
        expect(tamaniosParejos(5, 0)).toEqual([]);
    });
});

describe('planificarTanda()', () => {
    it('con más grupos que días junta los más cercanos, no los que quedan seguidos', () => {
        const sur = [sede('S1', -34.79, -58.39), sede('S2', -34.76, -58.40)];
        const oeste = [sede('O1', -34.61, -58.42), sede('O2', -34.60, -58.42), sede('O3', -34.60, -58.41)];
        const microA = [sede('M1', -34.604, -58.372), sede('M2', -34.616, -58.366)];
        const microB = [sede('M3', -34.599, -58.375), sede('M4', -34.602, -58.379)];
        const { dias, avisos } = planificarTanda({
            dias: ['2027-02-01', '2027-02-02', '2027-02-04'], ruta: [], alejadas: [],
            fijos: [oeste, sur, microA, microB], maxPorDia: 3
        });
        expect(dias.map(d => d.sedes.map(s => s.id).sort().join('+')).sort())
            .toEqual(['M1+M2+M3+M4', 'O1+O2+O3', 'S1+S2']);
        expect(avisos).toHaveLength(1);
    });

    it('la sede alejada va sola y el resto se agrupa en los días que quedan', () => {
        const { dias, avisos } = planificarTanda({
            dias: ['2026-12-01', '2026-12-02', '2026-12-03'],
            ruta: ordenarPorCercania([CENTRO_A, CENTRO_B, CENTRO_C, CENTRO_D]),
            alejadas: [LEJANA],
            maxPorDia: 3
        });
        expect(avisos).toEqual([]);
        expect(dias).toHaveLength(3);
        expect(dias.find(d => d.sedes.some(s => s.id === 'L')).sedes).toHaveLength(1);
        const grupos = dias.filter(d => !d.sedes.some(s => s.id === 'L')).map(d => d.sedes.map(s => s.id).sort().join(''));
        expect(grupos.sort()).toEqual(['AB', 'CD']);
    });

    it('avisa si hay que poner más sedes por día que el máximo', () => {
        const { avisos } = planificarTanda({
            dias: ['2026-12-01'],
            ruta: [CENTRO_A, CENTRO_B, CENTRO_C, CENTRO_D],
            alejadas: [],
            maxPorDia: 3
        });
        expect(avisos[0]).toMatch(/más de 3 sedes/);
    });
});

describe('cronogramaDeTecnico()', () => {
    const tecnico = {
        id: 't1', nombre: 'Nahuel', diasSemana: [2, 3],
        sedes: [CENTRO_A, CENTRO_B, CENTRO_C, CENTRO_D, LEJANA], ausencias: []
    };

    it('programa 2 visitas por sede en el mes, solo en días de campo', () => {
        const { visitas, avisos } = cronogramaDeTecnico({
            tecnico, desde: '2026-12-01', hasta: '2026-12-31', feriados: ['2026-12-08']
        });
        expect(avisos).toEqual([]);
        expect(contar(visitas)).toEqual({ A: 2, B: 2, C: 2, D: 2, L: 2 });
        for (const v of visitas) {
            expect([2, 3]).toContain(new Date(`${v.fecha}T00:00:00Z`).getUTCDay());
            expect(v.fecha).not.toBe('2026-12-08');
        }
    });

    it('separa las dos visitas de una sede en mitades distintas del mes', () => {
        const { visitas } = cronogramaDeTecnico({ tecnico, desde: '2026-12-01', hasta: '2026-12-31' });
        const fechasA = visitas.filter(v => v.sede_id === 'A').map(v => v.fecha).sort();
        const dias = (a, b) => (new Date(b) - new Date(a)) / 86400000;
        expect(dias(fechasA[0], fechasA[1])).toBeGreaterThanOrEqual(10);
    });

    it('no programa en días de ausencia del técnico', () => {
        const ausencias = fechasDeAusencias([{ fecha_desde: '2026-12-01', fecha_hasta: '2026-12-09' }]);
        const { visitas } = cronogramaDeTecnico({ tecnico: { ...tecnico, ausencias }, desde: '2026-12-01', hasta: '2026-12-31' });
        expect(visitas.every(v => v.fecha > '2026-12-09')).toBe(true);
    });

    it('al regenerar tras una ausencia, solo repone lo cancelado (sin tercera visita en el mes)', () => {
        const mes = { desde: '2026-12-01', hasta: '2026-12-31' };
        const { visitas } = cronogramaDeTecnico({ tecnico, ...mes });
        // Se ausenta el 15 y 16: esas visitas se cancelan y el resto queda vigente
        const ausencias = ['2026-12-15', '2026-12-16'];
        const vigentes = visitas.filter(v => !ausencias.includes(v.fecha));
        const repuestas = cronogramaDeTecnico({ tecnico: { ...tecnico, ausencias }, ...mes, existentes: vigentes }).visitas;

        expect(repuestas.map(v => v.sede_id).sort())
            .toEqual(visitas.filter(v => ausencias.includes(v.fecha)).map(v => v.sede_id).sort());
        expect(repuestas.every(v => !ausencias.includes(v.fecha))).toBe(true);
        expect(Object.values(contar([...vigentes, ...repuestas])).every(n => n === 2)).toBe(true);
    });

    it('generar desde mitad de mes respeta las visitas ya hechas ese mes', () => {
        const { visitas } = cronogramaDeTecnico({ tecnico, desde: '2026-12-01', hasta: '2026-12-31' });
        const hechas = visitas.filter(v => v.fecha < '2026-12-10');
        const nuevas = cronogramaDeTecnico({ tecnico, desde: '2026-12-10', hasta: '2026-12-31', existentes: hechas }).visitas;

        expect(nuevas.every(v => v.fecha >= '2026-12-10')).toBe(true);
        expect(Object.values(contar([...hechas, ...nuevas])).every(n => n === 2)).toBe(true);
    });

    it('los grupos fijos van juntos y solos ese día, aunque no sean los más cercanos', () => {
        // A y C no son vecinas: por cercanía irían A+B y C+D
        const { visitas } = cronogramaDeTecnico({
            tecnico: { ...tecnico, grupos: [['A', 'C']] }, desde: '2026-12-01', hasta: '2026-12-31'
        });
        const porDia = {}
        visitas.forEach(v => (porDia[v.fecha] ??= []).push(v.sede_id))
        const diasConA = Object.values(porDia).filter(s => s.includes('A'))
        expect(diasConA).toHaveLength(2)
        diasConA.forEach(s => expect(s.sort()).toEqual(['A', 'C']))
        expect(contar(visitas)).toEqual({ A: 2, B: 2, C: 2, D: 2, L: 2 })
    });

    it('con más grupos que días comparte días sin perder sedes', () => {
        const { visitas, avisos } = cronogramaDeTecnico({
            tecnico: { ...tecnico, diasSemana: [2], grupos: [['A'], ['B'], ['C'], ['D']] },
            desde: '2026-12-01', hasta: '2026-12-31'
        });
        expect(contar(visitas)).toEqual({ A: 2, B: 2, C: 2, D: 2, L: 2 });
        // La lejana no se suma a otras: comparten día las cercanas, y avisa que se pasa
        const diasDeL = visitas.filter(v => v.sede_id === 'L').map(v => v.fecha);
        expect(visitas.filter(v => diasDeL.includes(v.fecha)).map(v => v.sede_id)).toEqual(['L', 'L']);
        expect(avisos[0]).toContain('más de 3 sedes');
    });

    it('si el rango arranca a mitad de mes, reparte las dos mitades sobre los días que quedan', () => {
        // Desde el 9/12 (después del feriado del 8): martes y miércoles hasta fin de mes
        const { visitas, avisos } = cronogramaDeTecnico({
            tecnico, desde: '2026-12-09', hasta: '2026-12-31', feriados: ['2026-12-08', '2026-12-24', '2026-12-31']
        });
        expect(avisos).toEqual([]);
        expect(visitas.every(v => v.fecha >= '2026-12-09')).toBe(true);
        expect(contar(visitas)).toEqual({ A: 2, B: 2, C: 2, D: 2, L: 2 });
        const porDia = contar(visitas.map(v => ({ sede_id: v.fecha })));
        expect(Math.max(...Object.values(porDia))).toBeLessThanOrEqual(3);
    });

    it('regenerar con otro inicio no agrega una tercera visita en el mes', () => {
        const { visitas } = cronogramaDeTecnico({ tecnico, desde: '2026-12-09', hasta: '2026-12-31' });
        const otra = cronogramaDeTecnico({ tecnico, desde: '2026-12-20', hasta: '2026-12-31', existentes: visitas }).visitas;
        expect(otra).toEqual([]);
    });

    it('no repite una sede que ya tiene visita en esa mitad del mes', () => {
        const { visitas } = cronogramaDeTecnico({
            tecnico, desde: '2026-12-01', hasta: '2026-12-31',
            existentes: [{ sede_id: 'A', fecha: '2026-12-02' }]
        });
        expect(contar(visitas).A).toBe(1);
    });
});

describe('generarCronograma()', () => {
    it('rechaza un rango invertido', () => {
        expect(() => generarCronograma({ tecnicos: [], desde: '2027-01-01', hasta: '2026-12-01' })).toThrow('inválido');
    });

    it('ordena por fecha las visitas de todos los técnicos', () => {
        const { visitas } = generarCronograma({
            tecnicos: [
                { id: 't1', nombre: 'Uno', diasSemana: [2], sedes: [CENTRO_A], ausencias: [] },
                { id: 't2', nombre: 'Dos', diasSemana: [1], sedes: [CENTRO_C], ausencias: [] }
            ],
            desde: '2026-12-01', hasta: '2026-12-31'
        });
        const fechas = visitas.map(v => v.fecha);
        expect(fechas).toEqual([...fechas].sort());
        expect(new Set(visitas.map(v => v.tecnico_id))).toEqual(new Set(['t1', 't2']));
    });
});

describe('visitasALimpiar()', () => {
    const MOTIVO = 'Visita programada (cronograma)';
    const visita = (fecha, extra = {}) => ({ fecha, tipo: 'programada', estado: 'programada', motivo: MOTIVO, es_recurrente: false, ...extra });
    const rango = { desde: '2026-12-01', hasta: '2027-02-28', hoy: '2026-12-03', motivo: MOTIVO };

    it('toma solo las del cronograma sin tocar, desde mañana y dentro del rango', () => {
        const limpiables = visitasALimpiar([
            visita('2026-12-04'),
            visita('2027-02-28'),
            visita('2026-12-03'),                                   // hoy
            visita('2026-12-02'),                                   // pasada
            visita('2027-03-01'),                                   // fuera del rango
            visita('2026-12-10', { estado: 'recordatorio_enviado' }),
            visita('2026-12-10', { estado: 'realizada' }),
            visita('2026-12-10', { estado: 'cancelada' }),
            visita('2026-12-10', { motivo: 'Revisar wifi' }),       // editada o cargada a mano
            visita('2026-12-10', { tipo: 'urgente' }),
            visita('2026-12-10', { es_recurrente: true })
        ], rango);
        expect(limpiables.map(v => v.fecha)).toEqual(['2026-12-04', '2027-02-28']);
    });

    it('respeta un desde posterior a hoy', () => {
        const limpiables = visitasALimpiar([visita('2026-12-10'), visita('2027-01-04')], { ...rango, desde: '2027-01-01' });
        expect(limpiables.map(v => v.fecha)).toEqual(['2027-01-04']);
    });
});
