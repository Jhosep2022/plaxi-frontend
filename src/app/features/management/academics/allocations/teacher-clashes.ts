import type { Asignacion, ClaseHorario, Paralelo } from '../../../../core/models/academics.model';

// Choque de horario: el docente de una clase de este paralelo ya dicta otra clase, en otro paralelo del mismo
// turno, el mismo día y en el mismo periodo. Los periodos se cuentan dentro de cada turno, así que solo
// chocan clases del mismo turno.
export interface ChoqueHorario {
  docenteId: number;
  dia: number;
  bloque: number;
  materiaId: number; // la de este paralelo
  otroParaleloId: number;
  otraMateriaId: number;
}

export function choquesDelParalelo(
  paraleloId: number,
  paralelos: Pick<Paralelo, 'id' | 'turno'>[],
  clases: Pick<ClaseHorario, 'paraleloId' | 'dia' | 'bloque' | 'materiaId'>[],
  asignaciones: Pick<Asignacion, 'paraleloId' | 'materiaId' | 'docenteId'>[],
): ChoqueHorario[] {
  const turno = new Map(paralelos.map((p) => [p.id, p.turno]));
  const docente = new Map(asignaciones.map((a) => [`${a.paraleloId}:${a.materiaId}`, a.docenteId]));
  const docenteDe = (c: { paraleloId: number; materiaId: number }) => docente.get(`${c.paraleloId}:${c.materiaId}`) ?? 0;
  const choques: ChoqueHorario[] = [];
  for (const propia of clases.filter((c) => c.paraleloId === paraleloId)) {
    const docenteId = docenteDe(propia);
    if (!docenteId) continue;
    for (const otra of clases) {
      if (
        otra.paraleloId !== paraleloId &&
        otra.dia === propia.dia &&
        otra.bloque === propia.bloque &&
        turno.get(otra.paraleloId) === turno.get(paraleloId) &&
        docenteDe(otra) === docenteId
      )
        choques.push({ docenteId, dia: propia.dia, bloque: propia.bloque, materiaId: propia.materiaId, otroParaleloId: otra.paraleloId, otraMateriaId: otra.materiaId });
    }
  }
  return choques.sort((a, b) => a.dia - b.dia || a.bloque - b.bloque);
}

// Materias que el botón «Asignar todas» cambia: las que no tienen docente, o todas si se pide reemplazar
export function materiasParaAsignar(
  filas: { materia: { id: number }; docenteId: number }[],
  docenteId: number,
  reemplazar: boolean,
): number[] {
  return filas.filter((f) => f.docenteId !== docenteId && (reemplazar || !f.docenteId)).map((f) => f.materia.id);
}
