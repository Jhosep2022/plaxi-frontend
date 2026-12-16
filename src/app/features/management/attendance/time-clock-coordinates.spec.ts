import { coordenadasDe } from './time-clock-locations.component';

describe('Coordenadas pegadas para un punto de marcación', () => {
  it('lee «latitud, longitud» y los enlaces de Google Maps y OpenStreetMap', () => {
    expect(coordenadasDe('-16.504512, -68.129834')).toEqual({ latitud: -16.504512, longitud: -68.129834 });
    expect(coordenadasDe('https://www.google.com/maps/place/Colegio/@-16.5045123,-68.1298345,17z')).toEqual({ latitud: -16.504512, longitud: -68.129835 });
    expect(coordenadasDe('https://maps.google.com/?q=-16.5,-68.15')).toEqual({ latitud: -16.5, longitud: -68.15 });
    expect(coordenadasDe('https://www.openstreetmap.org/?mlat=-16.5&mlon=-68.15#map=18')).toEqual({ latitud: -16.5, longitud: -68.15 });
  });

  it('rechaza lo que no son coordenadas', () => {
    expect(coordenadasDe('Colegio San José')).toBeNull();
    expect(coordenadasDe('200, 300')).toBeNull();
  });
});
