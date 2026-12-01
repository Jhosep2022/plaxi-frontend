// Lector de QR para la cámara del celular.
// Usa el lector que trae el navegador (BarcodeDetector: Chrome en Android) y, donde no existe
// (iPhone, computadoras), uno propio con la librería jsQR, que se carga solo cuando hace falta.

export interface LectorQr {
  detect(fuente: CanvasImageSource): Promise<{ rawValue: string }[]>;
}

declare const BarcodeDetector:
  | { new (opciones: { formats: string[] }): LectorQr }
  | undefined;

// La foto se achica a este ancho antes de buscar el QR: más rápido en celulares y alcanza para leerlo
const ANCHO_MAXIMO = 640;

// Hay cámara si el navegador la puede pedir (en iPhone hace falta HTTPS, como en producción)
export const hayCamara = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function';

export async function crearLectorQr(): Promise<LectorQr> {
  if (typeof BarcodeDetector !== 'undefined') return new BarcodeDetector({ formats: ['qr_code'] });
  const { default: jsQR } = await import('jsqr');
  const lienzo = document.createElement('canvas');
  const contexto = lienzo.getContext('2d', { willReadFrequently: true });
  return {
    async detect(fuente: CanvasImageSource): Promise<{ rawValue: string }[]> {
      const { ancho, alto } = medidas(fuente);
      if (!contexto || !ancho || !alto) return [];
      const escala = Math.min(1, ANCHO_MAXIMO / ancho);
      lienzo.width = Math.round(ancho * escala);
      lienzo.height = Math.round(alto * escala);
      contexto.drawImage(fuente, 0, 0, lienzo.width, lienzo.height);
      const imagen = contexto.getImageData(0, 0, lienzo.width, lienzo.height);
      const leido = jsQR(imagen.data, imagen.width, imagen.height, { inversionAttempts: 'dontInvert' });
      return leido?.data ? [{ rawValue: leido.data }] : [];
    },
  };
}

function medidas(fuente: CanvasImageSource): { ancho: number; alto: number } {
  if (fuente instanceof HTMLVideoElement) return { ancho: fuente.videoWidth, alto: fuente.videoHeight };
  if (fuente instanceof HTMLImageElement) return { ancho: fuente.naturalWidth, alto: fuente.naturalHeight };
  const { width, height } = fuente as { width: number | { baseVal: { value: number } }; height: number | { baseVal: { value: number } } };
  const valor = (v: number | { baseVal: { value: number } }) => (typeof v === 'number' ? v : v.baseVal.value);
  return { ancho: valor(width), alto: valor(height) };
}
