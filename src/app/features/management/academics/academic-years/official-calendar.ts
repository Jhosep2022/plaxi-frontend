import { Periodo } from '../../../../core/models/academics.model';

// Calendario escolar del Subsistema de Educación Regular que publica el Ministerio de Educación cada enero.
// Agregar el año nuevo apenas salga su resolución: la gestión se crea con estas fechas sin escribirlas a mano.
export interface CalendarioOficial {
  norma: string;
  trimestres: [Periodo, Periodo, Periodo];
  descanso: { inicio: string; fin: string }; // descanso pedagógico de invierno, dentro del 2do trimestre
}

export const CALENDARIOS_OFICIALES: Record<number, CalendarioOficial> = {
  2026: {
    norma: 'RM 0001/2026',
    trimestres: [
      { nombre: '1er Trimestre', inicio: '2026-02-02', fin: '2026-05-08' },
      { nombre: '2do Trimestre', inicio: '2026-05-11', fin: '2026-08-31' },
      { nombre: '3er Trimestre', inicio: '2026-09-01', fin: '2026-12-02' },
    ],
    descanso: { inicio: '2026-07-06', fin: '2026-07-17' },
  },
};

export const calendarioOficial = (anio: number): CalendarioOficial | null => CALENDARIOS_OFICIALES[anio] ?? null;
