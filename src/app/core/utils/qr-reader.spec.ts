import { toCanvas } from 'qrcode';
import { crearLectorQr, hayCamara } from './qr-reader';
import { enlaceMarcacion, leerQr } from './time-tracking';

describe('Lector de QR propio (iPhone y computadoras)', () => {
  let original: unknown;

  beforeEach(() => {
    // Simula un navegador sin lector propio, como Safari en iPhone
    original = (window as unknown as Record<string, unknown>)['BarcodeDetector'];
    delete (window as unknown as Record<string, unknown>)['BarcodeDetector'];
  });

  afterEach(() => {
    if (original !== undefined) (window as unknown as Record<string, unknown>)['BarcodeDetector'] = original;
  });

  it('reads the time-clock link from a real QR with jsQR', async () => {
    const enlace = enlaceMarcacion('https://aulix.alclick.dev', 'aurora-andina', 7, '589221');
    const lienzo = document.createElement('canvas');
    await toCanvas(lienzo, enlace, { width: 360, margin: 4 });
    const lector = await crearLectorQr();
    const [leido] = await lector.detect(lienzo);
    expect(leido?.rawValue).toBe(enlace);
    expect(leerQr(leido!.rawValue)).toEqual({ puntoId: 7, codigo: '589221' });
  });

  it('finds nothing in a frame without a QR', async () => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 200;
    lienzo.height = 200;
    const lector = await crearLectorQr();
    expect(await lector.detect(lienzo)).toEqual([]);
  });

  it('offers the scanner wherever the browser can use the camera', () => {
    expect(hayCamara()).toBe(typeof navigator.mediaDevices?.getUserMedia === 'function');
  });
});
