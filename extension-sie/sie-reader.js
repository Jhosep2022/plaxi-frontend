// Reads what the school's director already sees in the SIE (academico.sie.gob.bo) and turns it into plain data
// for Aulix. It only makes the same GET requests the SIE pages make; it never sends or saves anything in the SIE.
(() => {
  const plain = (text) =>
    String(text ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

  const GRADOS = { primero: 1, segundo: 2, tercero: 3, cuarto: 4, quinto: 5, sexto: 6 };
  const nivelDe = (texto) => {
    const t = plain(texto);
    if (t.startsWith('inicial')) return 'inicial';
    if (t.startsWith('primaria')) return 'primaria';
    if (t.startsWith('secundaria')) return 'secundaria';
    return '';
  };
  const gradoDe = (texto) => GRADOS[plain(texto)] ?? (Number.parseInt(texto, 10) || 0);
  const turnoDe = (texto) => {
    const t = plain(texto);
    if (t.startsWith('man')) return 'manana';
    if (t.startsWith('tar')) return 'tarde';
    if (t.startsWith('noc')) return 'noche';
    return '';
  };
  // "07-03-2016" -> "2016-03-07"
  const fechaIso = (texto) => {
    const m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(clean(texto));
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
  };

  // The serialized course data the SIE puts in seeStudents('...'): level, grade, parallel, shift, SIE code and year
  function cursoDeEnlace(serializado) {
    const valor = (clave) => {
      const m = new RegExp(`"${clave}";(?:s:\\d+:"([^"]*)"|i:(\\d+))`).exec(serializado);
      return m ? (m[1] ?? m[2]) : '';
    };
    return {
      nivel: nivelDe(valor('nivel')),
      grado: gradoDe(valor('grado')),
      paralelo: clean(valor('paralelo')).toUpperCase(),
      turno: turnoDe(valor('turno')),
      sie: valor('sie'),
      gestion: Number(valor('gestion')) || 0,
    };
  }

  // A table read by its header names, so a column added or moved by the Ministry does not break it
  function filasDeTabla(tabla) {
    const filas = [...tabla.querySelectorAll('tr')];
    if (!filas.length) return [];
    const cabecera = [...filas[0].cells].map((c) => plain(c.textContent));
    return filas.slice(1).map((fila) => {
      const celdas = [...fila.cells].map((c) => clean(c.textContent));
      return (nombre) => {
        const i = cabecera.findIndex((h) => h === nombre || h.startsWith(nombre));
        return i >= 0 ? (celdas[i] ?? '') : '';
      };
    });
  }

  // Students of one course (the "Lista de Inscritos" of the SIE)
  function estudiantesDeHtml(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const tabla = doc.querySelector('table');
    if (!tabla) return [];
    return filasDeTabla(tabla)
      .map((celda) => ({
        rude: celda('codigo rude').replace(/\s/g, ''),
        ci: celda('c.i.') || celda('ci'),
        paterno: celda('paterno'),
        materno: celda('materno'),
        nombres: celda('nombre'),
        fechaNacimiento: fechaIso(celda('fecha nac')),
        estado: celda('estado de matricula'),
      }))
      .filter((e) => e.nombres && (e.paterno || e.materno));
  }

  // Teachers and staff of the school ("Personal Docente")
  function docentesDeDocumento(doc) {
    const tabla = [...doc.querySelectorAll('table')].find((t) => plain(t.textContent).includes('carnet de identidad'));
    if (!tabla) return [];
    return filasDeTabla(tabla)
      .map((celda) => ({
        ci: celda('carnet de identidad'),
        paterno: celda('paterno'),
        materno: celda('materno'),
        nombres: celda('nombre'),
        cargo: celda('cargo'),
        vigente: !plain(celda('es vigente')).startsWith('no'),
      }))
      .filter((d) => d.nombres && (d.paterno || d.materno));
  }

  // Subjects of one course with the code that opens their teacher form
  function materiasDeHtml(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return [...doc.querySelectorAll('tr')]
      .map((fila) => {
        const nombre = clean(fila.querySelector('[data-title="Asignatura"]')?.textContent);
        const boton = fila.querySelector('[onclick*="formulario("]');
        const codigo = /formulario\(\s*["']([^"']+)["']/.exec(boton?.getAttribute('onclick') ?? '')?.[1] ?? '';
        return { nombre, codigo };
      })
      .filter((m) => m.nombre);
  }

  // The teacher form of a subject: who teaches it and how many hours a month
  function asignacionDeHtml(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const select = doc.querySelector('select[name="form[maestro]"]');
    const opcion = select?.selectedOptions?.[0] ?? select?.querySelector('option[selected]');
    const docente = opcion && opcion.value ? clean(opcion.textContent) : '';
    const etiqueta = [...doc.querySelectorAll('label')].find((l) => plain(l.textContent).startsWith('horas'));
    const campo = etiqueta?.getAttribute('for') ? doc.getElementById(etiqueta.getAttribute('for')) : etiqueta?.parentElement?.querySelector('input');
    const horasMes = Number.parseInt(campo?.getAttribute('value') ?? '', 10) || null;
    return { docente, horasMes };
  }

  // Lists the SIE returns as JSON ({niveles:[{id,nivel}]}, {grados:[...]}, ...) or as <option> elements
  function opcionesDe(texto, clave) {
    try {
      const datos = JSON.parse(texto);
      const lista = Array.isArray(datos) ? datos : (datos[clave] ?? Object.values(datos).find(Array.isArray) ?? []);
      return lista.map((o) => ({ id: String(o.id ?? o.value ?? ''), nombre: clean(o[clave.replace(/s$/, '')] ?? o.nombre ?? o.text ?? o.paralelo ?? Object.values(o).find((v) => typeof v === 'string') ?? '') }));
    } catch {
      const doc = new DOMParser().parseFromString(`<select>${texto}</select>`, 'text/html');
      return [...doc.querySelectorAll('option')].filter((o) => o.value).map((o) => ({ id: o.value, nombre: clean(o.textContent) }));
    }
  }

  globalThis.AulixSie = { plain, nivelDe, gradoDe, turnoDe, fechaIso, cursoDeEnlace, estudiantesDeHtml, docentesDeDocumento, materiasDeHtml, asignacionDeHtml, opcionesDe };
})();
