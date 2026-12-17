// Helpers for the report card in the layout of the Ministry's libreta escolar (RM 0190/2024):
// areas grouped by campo, annual average in figures and in words, qualitative level and final result.

const UNIDADES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];

// Whole number from 0 to 100 in words, as the libreta writes the annual average ("noventa y ocho")
export function numeroEnLetras(valor: number): string {
  const n = Math.round(valor);
  if (n < 0 || n > 100) return String(n);
  if (n === 100) return 'cien';
  if (n < 30) return UNIDADES[n];
  const unidad = n % 10;
  return unidad ? `${DECENAS[Math.floor(n / 10)]} y ${UNIDADES[unidad]}` : DECENAS[n / 10];
}

export interface Valoracion {
  sigla: 'DP' | 'DO' | 'DA' | 'ED';
  nombre: string;
}

// Qualitative level of a grade (on a 100 scale; other scales are converted first)
export function valoracionDe(nota: number, notaMaxima = 100): Valoracion {
  const sobre100 = notaMaxima === 100 ? nota : (nota * 100) / notaMaxima;
  if (sobre100 >= 85) return { sigla: 'DP', nombre: 'Desarrollo pleno' };
  if (sobre100 >= 69) return { sigla: 'DO', nombre: 'Desarrollo óptimo' };
  if (sobre100 >= 51) return { sigla: 'DA', nombre: 'Desarrollo aceptable' };
  return { sigla: 'ED', nombre: 'En desarrollo' };
}

export const ESCALA_VALORACION = [
  { sigla: 'ED', nombre: 'En desarrollo', rango: 'hasta 50' },
  { sigla: 'DA', nombre: 'Desarrollo aceptable', rango: '51 a 68' },
  { sigla: 'DO', nombre: 'Desarrollo óptimo', rango: '69 a 84' },
  { sigla: 'DP', nombre: 'Desarrollo pleno', rango: '85 a 100' },
] as const;

// Rows grouped by campo, in the order the API sends them; the school's own subjects go under "Otras materias"
export function agruparPorCampo<T extends { campo?: string | null }>(filas: T[]): { campo: string; filas: T[] }[] {
  const grupos: { campo: string; filas: T[] }[] = [];
  for (const fila of filas) {
    const campo = fila.campo || 'Otras materias';
    const grupo = grupos.find((g) => g.campo === campo);
    if (grupo) grupo.filas.push(fila);
    else grupos.push({ campo, filas: [fila] });
  }
  return grupos;
}

export type Resultado = 'promovido' | 'retenido' | 'en-curso';

// Promoted when every area with grades has an annual average at or above the pass mark, once all periods are closed
export function resultadoFinal(filas: { anual: number | null }[], notaAprobacion: number, periodosCerrados: number, periodos: number): Resultado {
  if (periodosCerrados < periodos) return 'en-curso';
  return filas.some((f) => f.anual !== null && f.anual < notaAprobacion) ? 'retenido' : 'promovido';
}

const GRADOS = ['Primero', 'Segundo', 'Tercero', 'Cuarto', 'Quinto', 'Sexto'];
const NIVELES: Record<string, string> = { inicial: 'Inicial', primaria: 'Primaria', secundaria: 'Secundaria' };
const TURNOS: Record<string, string> = { manana: 'Mañana', tarde: 'Tarde', noche: 'Noche' };

// "Tercero de Secundaria", as the libreta names the año de escolaridad
export const anioDeEscolaridad = (curso: { nivel: string; grado: number }) => `${GRADOS[curso.grado - 1] ?? curso.grado + '°'} de ${NIVELES[curso.nivel] ?? curso.nivel}`;
export const turnoLegible = (turno: string) => TURNOS[turno] ?? turno;
export const dependenciaLegible = (dependencia: string) => ({ fiscal: 'Fiscal', particular: 'Privada', convenio: 'De convenio' })[dependencia] ?? dependencia;
