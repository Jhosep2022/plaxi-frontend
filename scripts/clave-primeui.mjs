// Pone la clave de PrimeUI en environment.prod.ts antes de compilar, si viene en la variable PRIMEUI_LICENSE.
// Lo usa cualquier compilación con "npm run build" (por ejemplo la de Cloudflare); GitHub Actions la pone en su propio paso.
// Sin la variable no cambia nada: compila igual y PrimeNG muestra su aviso.
import { readFileSync, writeFileSync } from 'node:fs';

const clave = process.env.PRIMEUI_LICENSE?.trim();
const archivo = 'src/environments/environment.prod.ts';
if (!clave) {
  console.warn('PRIMEUI_LICENSE no está definida: se compila sin la clave de PrimeUI.');
} else {
  const antes = readFileSync(archivo, 'utf8');
  const despues = antes.replace("PRIMEUI_LICENSE: ''", 'PRIMEUI_LICENSE: ' + JSON.stringify(clave));
  if (antes !== despues) writeFileSync(archivo, despues);
  console.log('Clave de PrimeUI lista para la compilación.');
}
