import { agruparPorCampo, anioDeEscolaridad, numeroEnLetras, resultadoFinal, valoracionDe } from './official-report-card';

describe('libreta en formato oficial', () => {
  it('escribe el promedio en letras', () => {
    expect([0, 1, 15, 16, 21, 29, 30, 51, 54, 98, 100].map(numeroEnLetras)).toEqual([
      'cero',
      'uno',
      'quince',
      'dieciséis',
      'veintiuno',
      'veintinueve',
      'treinta',
      'cincuenta y uno',
      'cincuenta y cuatro',
      'noventa y ocho',
      'cien',
    ]);
  });

  it('da la valoración cualitativa de la RM 0190/2024', () => {
    expect([50, 51, 68, 69, 84, 85, 100].map((n) => valoracionDe(n).sigla)).toEqual(['ED', 'DA', 'DA', 'DO', 'DO', 'DP', 'DP']);
    expect(valoracionDe(17, 20).sigla).toBe('DP');
  });

  it('agrupa por campo y deja las materias propias al final', () => {
    const grupos = agruparPorCampo([
      { n: 'Lengua', campo: 'Comunidad y Sociedad' },
      { n: 'Matemática', campo: 'Ciencia, Tecnología y Producción' },
      { n: 'Robótica', campo: null },
    ]);
    expect(grupos.map((g) => g.campo)).toEqual(['Comunidad y Sociedad', 'Ciencia, Tecnología y Producción', 'Otras materias']);
  });

  it('decide promovido o retenido solo con la gestión cerrada', () => {
    const filas = [{ anual: 70 }, { anual: 50 }, { anual: null }];
    expect(resultadoFinal(filas, 51, 2, 3)).toBe('en-curso');
    expect(resultadoFinal(filas, 51, 3, 3)).toBe('retenido');
    expect(resultadoFinal([{ anual: 51 }], 51, 3, 3)).toBe('promovido');
  });

  it('nombra el año de escolaridad', () => {
    expect(anioDeEscolaridad({ nivel: 'secundaria', grado: 3 })).toBe('Tercero de Secundaria');
  });
});
