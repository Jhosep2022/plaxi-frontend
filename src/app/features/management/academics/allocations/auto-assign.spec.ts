import { proponerAsignaciones, type DatosAsignacion } from './auto-assign';

const P = (id: number, nivel: 'inicial' | 'primaria' | 'secundaria', grado: number) =>
  ({ id, nivel, grado, letra: 'A', turno: 'manana', espacioId: 1, gestionId: 1, aulaId: 0, capacidad: 30, estudiantes: 20 }) as DatosAsignacion['paralelos'][number];
const M = (id: number, nivel: string, nombre: string, horasSemanales: number) => ({ id, nivel, nombre, horasSemanales }) as DatosAsignacion['materias'][number];
const D = (id: number, nombre: string, especialidad: string) => ({ id, nombre, especialidad, activo: true });

function datos(extra: Partial<DatosAsignacion> = {}): DatosAsignacion {
  const paralelos = [P(1, 'primaria', 3), P(2, 'primaria', 5), P(3, 'secundaria', 1), P(4, 'secundaria', 2)];
  return {
    paralelos,
    todosLosParalelos: paralelos,
    materias: [
      M(10, 'primaria', 'Matemática', 4),
      M(11, 'primaria', 'Comunicación y lenguajes', 4),
      M(12, 'primaria', 'Educación física y deportes', 2),
      M(13, 'primaria', 'Artes plásticas y visuales', 1),
      M(20, 'secundaria', 'Matemática', 3),
      M(21, 'secundaria', 'Física', 1),
      M(22, 'secundaria', 'Educación musical', 1),
    ],
    docentes: [
      D(1, 'Ana', 'Educación primaria · 3.º grado'),
      D(2, 'Beto', 'Educación primaria · 5.º grado'),
      D(3, 'Carla', 'Educación física'),
      D(4, 'Dora', 'Matemática'),
      D(5, 'Eva', 'Física y química'),
      D(6, 'Fito', 'Artes plásticas'),
    ],
    asignaciones: [],
    clases: [],
    horasMaximas: 40,
    ...extra,
  };
}

const docenteDe = (r: ReturnType<typeof proponerAsignaciones>, paraleloId: number, materiaId: number) =>
  r.propuestas.find((p) => p.paraleloId === paraleloId && p.materiaId === materiaId)?.docenteId;

describe('proponerAsignaciones', () => {
  it('da las troncales de primaria al profesor de aula de ese grado y las especiales al especialista', () => {
    const r = proponerAsignaciones(datos());
    expect(docenteDe(r, 1, 10)).toBe(1);
    expect(docenteDe(r, 1, 11)).toBe(1);
    expect(docenteDe(r, 2, 10)).toBe(2);
    expect(docenteDe(r, 1, 12)).toBe(3);
    expect(docenteDe(r, 2, 13)).toBe(6);
  });

  it('en secundaria pone al especialista y nunca a alguien de otra área', () => {
    const r = proponerAsignaciones(datos());
    expect(docenteDe(r, 3, 20)).toBe(4);
    expect(docenteDe(r, 4, 21)).toBe(5);
    expect(docenteDe(r, 3, 22)).toBeUndefined();
    expect(r.faltantes).toContain({ paraleloId: 3, materiaId: 22, motivo: 'sin-especialidad' });
  });

  it('no toca lo que ya tiene docente', () => {
    const r = proponerAsignaciones(datos({ asignaciones: [{ paraleloId: 1, materiaId: 10, docenteId: 4 }] }));
    expect(docenteDe(r, 1, 10)).toBeUndefined();
  });

  it('respeta la carga completa y avisa si no hay quién', () => {
    const r = proponerAsignaciones(datos({ horasMaximas: 3 }));
    expect(r.propuestas.filter((x) => x.materiaId === 20).length).toBe(1); // Dora entra en uno solo
    expect(r.faltantes.some((f) => f.materiaId === 20 && f.motivo === 'sin-horas')).toBeTrue();
  });

  it('no asigna a quien ya tiene clase a esa hora', () => {
    const r = proponerAsignaciones(
      datos({
        docentes: [D(4, 'Dora', 'Matemática'), D(7, 'Gus', 'Matemática')],
        clases: [
          { paraleloId: 3, materiaId: 20, dia: 1, bloque: 0 },
          { paraleloId: 4, materiaId: 20, dia: 1, bloque: 0 },
        ],
      }),
    );
    expect(docenteDe(r, 3, 20)).not.toBe(docenteDe(r, 4, 20));
  });

  it('si falta el profesor de aula de un grado lo dice', () => {
    const r = proponerAsignaciones(datos({ docentes: [D(2, 'Beto', 'Educación primaria · 5.º grado')] }));
    expect(r.faltantes).toContain({ paraleloId: 1, materiaId: 10, motivo: 'sin-profesor-de-grado' });
  });
});
