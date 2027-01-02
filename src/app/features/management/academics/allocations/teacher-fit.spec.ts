import { ajusteDocente } from './teacher-fit';

const m = (nombre: string, nivel = 'secundaria') => ({ nombre, nivel });

describe('ajusteDocente', () => {
  it('reconoce la materia de su especialidad', () => {
    expect(ajusteDocente('Matemática', m('Matemática'))).toBe('si');
    expect(ajusteDocente('Física y química', m('Química'))).toBe('si');
    expect(ajusteDocente('Inglés', m('Lengua extranjera: inglés'))).toBe('si');
    expect(ajusteDocente('Educación física', m('Educación física y deportes'))).toBe('si');
    expect(ajusteDocente('Matemática, Artes plásticas', m('Artes plásticas y visuales'))).toBe('si');
  });

  it('rechaza las de otra área', () => {
    expect(ajusteDocente('Matemática', m('Artes plásticas y visuales'))).toBe('no');
    expect(ajusteDocente('Física y química', m('Educación física y deportes'))).toBe('no');
    expect(ajusteDocente('Educación física', m('Física'))).toBe('no');
  });

  it('el profesor de aula dicta todo, y el de primaria o inicial solo su nivel', () => {
    expect(ajusteDocente('Profesor de aula (todas las materias)', m('Química'))).toBe('si');
    expect(ajusteDocente('Educación primaria · 3.º grado', m('Ciencias naturales', 'primaria'))).toBe('si');
    expect(ajusteDocente('Educación primaria · 3.º grado', m('Física'))).toBe('no');
    expect(ajusteDocente('Educación inicial', m('Cosmos y Pensamiento', 'inicial'))).toBe('si');
  });

  it('sin especialidad no decide', () => {
    expect(ajusteDocente('', m('Matemática'))).toBe('sin-dato');
  });
});
