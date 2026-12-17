// "Aulix" panel shown on the SIE pages. On each page it offers what can be read there and keeps what was read
// (in this browser only) until the director downloads the file for Aulix.
(() => {
  const S = globalThis.AulixSie;
  const CLAVE = 'aulixSie';
  const PAUSA_MS = 250; // between requests, to treat the SIE gently
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  const pedir = async (url) => {
    const respuesta = await fetch(url, { credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' }, redirect: 'manual' });
    if (respuesta.type === 'opaqueredirect' || respuesta.status === 401 || respuesta.status === 403)
      throw new Error('La sesión del SIE se cerró. Vuelve a entrar y repite este paso.');
    if (!respuesta.ok) throw new Error(`El SIE respondió con un error (${respuesta.status}). Intenta de nuevo en un momento.`);
    return respuesta.text();
  };

  const vacio = () => ({ formato: 'aulix-sie', version: 1, sie: '', gestion: 0, unidadEducativa: '', cursos: {}, docentes: [], leido: {} });
  const leer = () => new Promise((r) => chrome.storage.local.get(CLAVE, (d) => r(d[CLAVE] ?? vacio())));
  const guardar = (datos) => new Promise((r) => chrome.storage.local.set({ [CLAVE]: datos }, r));
  const claveCurso = (c) => `${c.nivel}|${c.grado}|${c.paralelo}|${c.turno}`;
  const unidad = () => /Instituci[oó]n Educativa:\s*([^\n]+)/.exec(document.body.innerText)?.[1]?.trim() ?? '';
  const codigoSie = () => /SIE\s*:\s*(\d{8})/.exec(document.body.innerText)?.[1] ?? '';

  // ---------- What can be read on this page ----------
  const paginas = [
    {
      es: () => location.pathname.startsWith('/sie/infoEstudiante') && document.querySelector('a[onclick^="seeStudents"]'),
      boton: () => `Leer estudiantes (${document.querySelectorAll('a[onclick^="seeStudents"]').length} cursos)`,
      leer: leerEstudiantes,
    },
    {
      es: () => location.pathname.startsWith('/acceso/infoMaestro') && S.docentesDeDocumento(document).length,
      boton: () => `Leer docentes (${S.docentesDeDocumento(document).length})`,
      leer: leerDocentes,
    },
    {
      es: () => location.pathname.startsWith('/sie/maestroAsignacion') && document.querySelector('input[name="form[info]"]'),
      boton: () => 'Leer materias y docentes de cada curso',
      leer: leerAsignaciones,
    },
  ];

  async function leerEstudiantes(avance) {
    const datos = await leer();
    const enlaces = [...document.querySelectorAll('a[onclick^="seeStudents"]')];
    const idioma = document.getElementById('idiomasList')?.value ?? '';
    let total = 0;
    for (const [i, enlace] of enlaces.entries()) {
      const serializado = /seeStudents\('([\s\S]*)'\)/.exec(enlace.getAttribute('onclick'))?.[1] ?? '';
      const curso = S.cursoDeEnlace(serializado);
      if (!curso.nivel || !curso.grado || !curso.paralelo) continue;
      avance(`Curso ${i + 1} de ${enlaces.length}…`);
      const html = await pedir(`/sie/infoEstudiante/sie/seestudents/?${new URLSearchParams({ infoUe: serializado, idiomaId: idioma })}`);
      const estudiantes = S.estudiantesDeHtml(html);
      total += estudiantes.length;
      const clave = claveCurso(curso);
      datos.cursos[clave] = { ...(datos.cursos[clave] ?? { materias: [] }), nivel: curso.nivel, grado: curso.grado, paralelo: curso.paralelo, turno: curso.turno, estudiantes };
      datos.sie ||= curso.sie;
      datos.gestion ||= curso.gestion;
      await esperar(PAUSA_MS);
    }
    datos.unidadEducativa ||= unidad();
    datos.leido.estudiantes = new Date().toISOString();
    await guardar(datos);
    return `${total} estudiantes en ${enlaces.length} cursos.`;
  }

  async function leerDocentes() {
    const datos = await leer();
    datos.docentes = S.docentesDeDocumento(document);
    datos.sie ||= codigoSie();
    datos.unidadEducativa ||= unidad();
    datos.leido.docentes = new Date().toISOString();
    await guardar(datos);
    return `${datos.docentes.length} docentes y personal.`;
  }

  async function leerAsignaciones(avance) {
    const datos = await leer();
    const info = document.querySelector('input[name="form[info]"]').value;
    try {
      const { sie, gestion } = JSON.parse(atob(info));
      datos.sie ||= String(sie);
      datos.gestion ||= Number(gestion);
    } catch {
      /* the codes also come from the other pages */
    }
    const base = '/sie/maestroAsignacion/asignar/materia/lista/';
    const turnos = [...document.querySelectorAll('select[name="form[turno]"] option')].filter((o) => o.value);
    let cursos = 0;
    let materias = 0;
    for (const turno of turnos) {
      const niveles = S.opcionesDe(await pedir(`${base}nivel?${new URLSearchParams({ info, turno: turno.value })}`), 'niveles');
      for (const nivel of niveles) {
        const grados = S.opcionesDe(await pedir(`${base}grado_asignatura?${new URLSearchParams({ info, turno: turno.value, nivel: nivel.id })}`), 'grados');
        for (const grado of grados) {
          const paralelos = S.opcionesDe(await pedir(`${base}paralelo?${new URLSearchParams({ info, turno: turno.value, nivel: nivel.id, grado: grado.id })}`), 'paralelos');
          for (const paralelo of paralelos) {
            const curso = { nivel: S.nivelDe(nivel.nombre), grado: S.gradoDe(grado.nombre), paralelo: paralelo.nombre.toUpperCase(), turno: S.turnoDe(turno.textContent) };
            avance(`${grado.nombre} ${curso.paralelo} de ${nivel.nombre}…`);
            const lista = S.materiasDeHtml(await pedir(`${base}asignatura_curso?${new URLSearchParams({ info, turno: turno.value, nivel: nivel.id, grado: grado.id, paralelo: paralelo.id })}`));
            const conDocente = [];
            for (const materia of lista) {
              let asignacion = { docente: '', horasMes: null };
              if (materia.codigo) {
                await esperar(PAUSA_MS);
                asignacion = S.asignacionDeHtml(await pedir(`/sie/maestroAsignacion/asignar/materia/formulario?${new URLSearchParams({ val: materia.codigo, info })}`));
              }
              conDocente.push({ nombre: materia.nombre, docente: asignacion.docente, horasMes: asignacion.horasMes });
            }
            const clave = claveCurso(curso);
            datos.cursos[clave] = { estudiantes: [], ...(datos.cursos[clave] ?? {}), ...curso, materias: conDocente };
            cursos++;
            materias += conDocente.length;
            await esperar(PAUSA_MS);
          }
        }
      }
    }
    datos.leido.asignaciones = new Date().toISOString();
    await guardar(datos);
    return `${materias} materias en ${cursos} cursos.`;
  }

  // ---------- File for Aulix ----------
  async function descargar() {
    const datos = await leer();
    const archivo = { ...datos, cursos: Object.values(datos.cursos), generado: new Date().toISOString() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(archivo, null, 1)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `aulix-sie-${datos.sie || 'colegio'}-${datos.gestion || ''}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  // ---------- Panel ----------
  const panel = document.createElement('aside');
  panel.className = 'aulix-sie';
  panel.setAttribute('aria-label', 'Aulix: traer datos del SIE');
  document.body.append(panel);
  let abierto = true;

  async function pintar(mensaje = '', error = false) {
    const datos = await leer();
    const cursos = Object.values(datos.cursos);
    const estudiantes = cursos.reduce((s, c) => s + (c.estudiantes?.length ?? 0), 0);
    const materias = cursos.reduce((s, c) => s + (c.materias?.length ?? 0), 0);
    const pagina = paginas.find((p) => p.es());
    const paso = (hecho, texto, donde) => `<li class="${hecho ? 'hecho' : ''}"><span>${hecho ? '✓' : '○'}</span><div><strong>${texto}</strong><small>${donde}</small></div></li>`;
    panel.innerHTML = `
      <header><strong>Aulix</strong><span>Traer datos del SIE</span><button type="button" data-accion="plegar" aria-label="${abierto ? 'Plegar' : 'Abrir'}">${abierto ? '–' : '+'}</button></header>
      ${
        abierto
          ? `<ol>
          ${paso(datos.leido.estudiantes, `Estudiantes${estudiantes ? `: ${estudiantes} en ${cursos.filter((c) => c.estudiantes?.length).length} cursos` : ''}`, 'Recibidos → U.E. Regular → Estudiantes')}
          ${paso(datos.leido.docentes, `Docentes${datos.docentes.length ? `: ${datos.docentes.length}` : ''}`, 'Recibidos → U.E. Regular → Personal Docente')}
          ${paso(datos.leido.asignaciones, `Materias y docentes${materias ? `: ${materias}` : ''}`, 'Gestión Personal U.E. → Asignación Docente')}
        </ol>
        ${pagina ? `<button type="button" class="principal" data-accion="leer">${pagina.boton()}</button>` : '<p class="ayuda">Abre una de las pantallas de la lista para leerla.</p>'}
        ${mensaje ? `<p class="${error ? 'error' : 'mensaje'}" role="status">${mensaje}</p>` : ''}
        <button type="button" data-accion="descargar" ${cursos.length || datos.docentes.length ? '' : 'disabled'}>Descargar archivo para Aulix</button>
        <button type="button" class="enlace" data-accion="borrar">Borrar lo leído</button>
        <p class="nota">Solo lee lo que ves en el SIE. No guarda ni cambia nada allí. Sube el archivo en Aulix → Personas → Cargar desde Excel.</p>`
          : ''
      }`;
  }

  panel.addEventListener('click', async (evento) => {
    const accion = evento.target.closest('[data-accion]')?.dataset.accion;
    if (!accion) return;
    if (accion === 'plegar') {
      abierto = !abierto;
      return pintar();
    }
    if (accion === 'descargar') return descargar();
    if (accion === 'borrar') {
      if (!confirm('¿Borrar lo que se leyó del SIE en este navegador?')) return;
      await guardar(vacio());
      return pintar('Listo, se borró.');
    }
    if (accion === 'leer') {
      const pagina = paginas.find((p) => p.es());
      if (!pagina) return;
      panel.querySelectorAll('button').forEach((b) => (b.disabled = true));
      try {
        const resultado = await pagina.leer((texto) => {
          const estado = panel.querySelector('[data-accion="leer"]');
          if (estado) estado.textContent = texto;
        });
        await pintar(`Leído: ${resultado}`);
      } catch (error) {
        await pintar(error instanceof Error ? error.message : 'No se pudo leer esta pantalla.', true);
      }
    }
  });

  pintar();
})();
