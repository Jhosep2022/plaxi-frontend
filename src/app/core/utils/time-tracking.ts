// Distancia en metros entre dos coordenadas (fórmula de haversine)
export function distanciaMetros(
  a: { latitud: number; longitud: number },
  b: { latitud: number; longitud: number },
): number {
  const R = 6371000;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.latitud - a.latitud);
  const dLon = rad(b.longitud - a.longitud);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitud)) *
      Math.cos(rad(b.latitud)) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

export function distanciaLabel(metros: number): string {
  return metros < 1000
    ? `${metros} m`
    : `${(metros / 1000).toFixed(1).replace('.', ',')} km`;
}

// Enlace que lleva el QR de la pantalla: la cámara normal de cualquier celular (también iPhone) lo abre
// en Aulix con el punto y el código ya puestos.
export function enlaceMarcacion(
  origen: string,
  slug: string,
  puntoId: number,
  codigo: string,
): string {
  return `${origen}/marcar/${encodeURIComponent(slug)}?p=${puntoId}&c=${codigo}`;
}

// Punto y código válidos de un enlace de marcación (los parámetros p y c)
export function puntoYCodigo(
  p: string | null,
  c: string | null,
): { puntoId: number; codigo: string } | null {
  const puntoId = Number(p);
  return Number.isInteger(puntoId) && puntoId > 0 && /^\d{6}$/.test(c ?? '')
    ? { puntoId, codigo: c! }
    : null;
}

// Lee el contenido de un QR de marcación (null si no es de Aulix): el enlace actual o el formato anterior
// aulix-marcacion:punto:código (y el prefijo viejo quizwiz-, por si una pantalla quedó abierta).
export function leerQr(
  texto: string,
): { puntoId: number; codigo: string } | null {
  const limpio = texto.trim();
  const m = /^(?:aulix|quizwiz)-marcacion:(\d+):(\d{6})$/.exec(limpio);
  if (m) return { puntoId: Number(m[1]), codigo: m[2] };
  try {
    const url = new URL(limpio);
    if (!/^\/marcar\/[^/]+\/?$/.test(url.pathname)) return null;
    return puntoYCodigo(url.searchParams.get('p'), url.searchParams.get('c'));
  } catch {
    return null;
  }
}
