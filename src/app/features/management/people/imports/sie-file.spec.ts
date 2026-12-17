import { readSieFile, sieToWorkbook } from './sie-file';

describe('archivo del SIE', () => {
  const archivo = {
    formato: 'aulix-sie',
    version: 1,
    sie: '80000001',
    gestion: 2026,
    unidadEducativa: 'COLEGIO DE PRUEBA',
    cursos: [
      {
        nivel: 'primaria',
        grado: 1,
        paralelo: 'A',
        turno: 'manana',
        estudiantes: [
          { rude: '8000000120261234', ci: '1234567', paterno: 'PEREZ', materno: 'MAMANI', nombres: 'ANA LUCIA', fechaNacimiento: '2019-03-07', estado: 'EFECTIVO' },
          { rude: '8000000120261235', ci: '', paterno: '', materno: 'QUISPE', nombres: 'JUAN', fechaNacimiento: '', estado: 'EFECTIVO' },
          { rude: '8000000120261236', ci: '7777777', paterno: 'ROJAS', materno: '', nombres: 'LUIS', fechaNacimiento: '', estado: 'RETIRADO TRASLADO' },
        ],
        materias: [],
      },
      { nivel: 'primaria', grado: 2, paralelo: 'A', turno: 'manana', estudiantes: [], materias: [] },
      { nivel: 'universidad', grado: 1, paralelo: 'A', turno: 'manana', estudiantes: [], materias: [] },
    ],
    docentes: [
      { ci: '7654321', paterno: 'CONDORI', materno: 'LIMA', nombres: 'ROSA MARIA', cargo: 'MAESTRO/A', vigente: true },
      { ci: '5555555', paterno: 'LAZARO', materno: '', nombres: 'ANA', cargo: 'DIRECTOR/A', vigente: true },
      { ci: '1111111', paterno: 'ROJAS', materno: '', nombres: 'PEDRO', cargo: 'MAESTRO/A', vigente: false },
    ],
  };

  it('rechaza un archivo que no es de la extensión', () => {
    expect(() => readSieFile('{"hola":1}')).toThrowError(/no es el de la extensión/);
    expect(() => readSieFile('no es json')).toThrowError(/no se pudo leer/);
  });

  it('convierte estudiantes y docentes en las filas de la carga', () => {
    const sie = readSieFile(JSON.stringify(archivo));
    expect(sie.cursos.length).toBe(2);
    const carga = sieToWorkbook(sie, 9, [{ nivel: 'primaria', grado: 1, letra: 'A', turno: 'manana', capacidad: 30, estudiantes: 0 }]);
    expect(carga.workbook.students).toEqual([
      { _row: 2, nombres: 'Ana Lucia', primerApellido: 'Perez', segundoApellido: 'Mamani', ci: '1234567', rude: '8000000120261234', fechaNacimiento: '2019-03-07', curso: '1° Primaria A · Mañana' },
      { _row: 3, nombres: 'Juan', primerApellido: 'Quispe', segundoApellido: '', ci: '', rude: '8000000120261235', fechaNacimiento: '', curso: '1° Primaria A · Mañana' },
    ]);
    expect(carga.workbook.teachers).toEqual([{ _row: 2, nombres: 'Rosa Maria', primerApellido: 'Condori', segundoApellido: 'Lima', ci: '7654321' }]);
    expect(carga.leftOut).toBe(3);
    expect(carga.missingCourses.map((c) => `${c.grado}${c.paralelo}`)).toEqual(['2A']);
  });
});
