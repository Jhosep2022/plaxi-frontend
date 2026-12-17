# Aulix · Traer datos del SIE (extensión de Chrome)

La dirección del colegio entra al SIE (academico.sie.gob.bo) con su propia cuenta y la extensión lee lo que ya ve allí:

1. **Estudiantes:** Recibidos → U.E. Regular → Estudiantes → «Leer estudiantes». Lee el RUDE, el CI, los apellidos, los nombres, la fecha de nacimiento y el estado de cada curso.
2. **Docentes:** Recibidos → U.E. Regular → Personal Docente → «Leer docentes».
3. **Materias y docentes de cada curso:** Gestión Personal U.E. → Asignación Docente → «Leer materias y docentes».
4. **«Descargar archivo para Aulix»** deja `aulix-sie-<código SIE>-<gestión>.json`.

En Aulix, ese archivo se sube en Personas → Carga desde Excel. Aulix crea los cursos que falten y revisa a cada persona antes de guardar, igual que con la plantilla de Excel.

La extensión **solo hace las mismas consultas de lectura que hacen las pantallas del SIE**. No envía ni guarda nada en el SIE. Lo leído queda solo en este navegador hasta que se borra con «Borrar lo leído».

## Instalar mientras no esté en la Chrome Web Store

1. Abre `chrome://extensions` y activa el «Modo de desarrollador».
2. Pulsa «Cargar descomprimida» y elige esta carpeta (`extension-sie`).

## Pruebas

`prueba/prueba.html` prueba el lector con HTML igual al del SIE y datos inventados. Para abrirlo, sirve la carpeta con `python -m http.server` y entra a `/prueba/prueba.html`. `prueba/panel.html` muestra el panel fuera de Chrome.
