import { choquesDelParalelo, materiasParaAsignar } from './teacher-clashes';

describe('Choques de horario de un paralelo', () => {
  const paralelos = [
    { id: 1, turno: 'manana' as const },
    { id: 2, turno: 'manana' as const },
    { id: 3, turno: 'tarde' as const },
  ];
  const clases = [
    { paraleloId: 1, dia: 1, bloque: 0, materiaId: 10 },
    { paraleloId: 1, dia: 1, bloque: 1, materiaId: 11 },
    { paraleloId: 2, dia: 1, bloque: 0, materiaId: 20 },
    { paraleloId: 3, dia: 1, bloque: 1, materiaId: 30 },
  ];

  it('avisa si el docente ya dicta otra clase a la misma hora y en el mismo turno', () => {
    const asignaciones = [
      { paraleloId: 1, materiaId: 10, docenteId: 5 },
      { paraleloId: 2, materiaId: 20, docenteId: 5 },
    ];
    expect(choquesDelParalelo(1, paralelos, clases, asignaciones)).toEqual([
      { docenteId: 5, dia: 1, bloque: 0, materiaId: 10, otroParaleloId: 2, otraMateriaId: 20 },
    ]);
  });

  it('no cuenta el mismo periodo de otro turno ni las clases sin docente', () => {
    const asignaciones = [
      { paraleloId: 1, materiaId: 11, docenteId: 5 },
      { paraleloId: 3, materiaId: 30, docenteId: 5 },
    ];
    expect(choquesDelParalelo(1, paralelos, clases, asignaciones)).toEqual([]);
  });
});

describe('Materias que asigna el botón', () => {
  const filas = [
    { materia: { id: 1 }, docenteId: 0 },
    { materia: { id: 2 }, docenteId: 7 },
    { materia: { id: 3 }, docenteId: 5 },
  ];
  it('solo las que no tienen docente, salvo que se pida reemplazar', () => {
    expect(materiasParaAsignar(filas, 5, false)).toEqual([1]);
    expect(materiasParaAsignar(filas, 5, true)).toEqual([1, 2]);
  });
});
