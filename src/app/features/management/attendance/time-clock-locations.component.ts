import { ApiLoadStateComponent } from '../../../shared/ui/api-load-state.component';
import { Component, computed, inject, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  FormField,
  form,
  max,
  min,
  required,
  submit,
} from '@angular/forms/signals';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import {
  faCrosshairs,
  faDisplay,
  faLocationDot,
  faMapLocationDot,
  faPen,
  faPlus,
  faPrint,
  faQrcode,
  faTrash,
} from '@fortawesome/free-solid-svg-icons';
import { SessionService } from '../../../core/auth/session.service';
import {
  PuntoMarcacion,
  QrFijo,
  RADIO_POR_DEFECTO,
} from '../../../core/models/time-tracking.model';
import { TimeTrackingService } from '../../../services/time-tracking.service';
import { NotificationService } from '../../../shared/ui/notification.service';
import { DrawerComponent } from '../../../shared/ui/drawer.component';
import { EmptyStateComponent } from '../../../shared/ui/empty-state.component';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { QrComponent } from '../../../shared/ui/qr.component';
import { getErrorMessage } from '../academics/academics.ui';
import { enlaceMarcacion } from '../../../core/utils/time-tracking';

const PUNTO_VACIO = {
  nombre: '',
  latitud: 0,
  longitud: 0,
  radioM: RADIO_POR_DEFECTO,
  activo: true,
};

@Component({
  selector: 'app-time-clock-locations',
  host: { class: 'ui-pagina' },
  imports: [
    FaIconComponent,
    FormField,
    ApiLoadStateComponent,
    PageHeaderComponent,
    DrawerComponent,
    EmptyStateComponent,
    QrComponent,
  ],
  templateUrl: './time-clock-locations.component.html',
  styles: `
    .ubicar { display: grid; gap: 8px; }
    .hoja-qr { margin-top: 16px; display: grid; gap: 16px; }
    .hoja-qr .barra { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
    .hoja-qr .barra p { margin: 0; color: var(--muted); font-size: 13px; max-width: 60ch; }
    .hoja-qr .botones { display: flex; flex-wrap: wrap; gap: 8px; }
    .hoja { max-width: 720px; width: 100%; margin: 0 auto; padding: 40px 32px; border: 2px dashed var(--line); border-radius: 16px;
      background: #fff; text-align: center; display: grid; gap: 14px; justify-items: center; color: var(--dark-blue); }
    .hoja .colegio { margin: 0; font-size: 15px; color: var(--muted); }
    .hoja h2 { margin: 0; font-size: 34px; }
    .hoja .lugar { margin: 0; font-size: 20px; font-weight: bold; }
    .hoja app-qr { width: min(360px, 80%); padding: 14px; border: 8px solid var(--lime-green); border-radius: 18px; }
    .hoja ol { margin: 0; padding-left: 22px; text-align: left; font-size: 16px; line-height: 1.6; }
    .hoja .sin-camara { margin: 0; font-size: 14px; color: var(--muted); }
    .hoja .codigo { margin: 0; font-size: 44px; font-weight: 800; letter-spacing: 4px; }
    .hoja .pie { margin: 0; font-size: 12px; color: var(--muted); }
    @media print {
      .hoja { border: none; padding: 0; max-width: none; }
    }
    .aviso-ubicacion { margin: 0; padding: 10px 12px; border-radius: 10px; background: var(--cream-soft); color: var(--cream-strong); font-size: 13px; line-height: 1.5; }
    .ok-ubicacion { margin: 0; color: var(--lime-strong); font-size: 13px; }
    .mapa-punto { width: 100%; height: 220px; border: 1px solid var(--line); border-radius: 12px; }
    .ayuda-mapa { color: var(--muted); font-size: 12px; }
    .grilla {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
      gap: 14px;
    }
    .punto {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .punto.inactivo {
      opacity: 0.6;
    }
    .punto header {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .titulo {
      flex: 1;
      min-width: 0;
    }
    .titulo h3 {
      margin: 0;
      font-size: 16px;
    }
    .titulo small {
      color: var(--muted);
      font-size: 12px;
    }
    .datos {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .acciones {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      padding-top: 12px;
      border-top: 1px solid var(--line);
    }
    .acciones .ui-btn {
      height: 34px;
      font-size: 13px;
    }
    .derecha {
      margin-left: auto;
      display: flex;
      gap: 6px;
    }
    .check {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 14px;
    }
    .check input {
      width: 18px;
      height: 18px;
      accent-color: var(--dark-blue);
    }
  `,
})
export class TimeClockLocationsComponent {
  private readonly router = inject(Router);
  readonly displayLinks = signal<Record<number, string>>({});
  readonly displayBusy = signal(0);
  async enableScreen(point: PuntoMarcacion): Promise<void> {
    if (
      point.pantallaHabilitada &&
      !confirm(
        'Se generará un enlace nuevo y la pantalla anterior dejará de funcionar. ¿Continuar?',
      )
    )
      return;
    this.displayBusy.set(point.id);
    try {
      const screen = await firstValueFrom(
        this.marcacion.enableDisplay(point.id),
      );
      const link = this.router.serializeUrl(
        this.router.createUrlTree(
          this.session.spaceRoute('pantalla-marcacion', screen.token),
        ),
      );
      this.displayLinks.update((links) => ({ ...links, [point.id]: link }));
      this.puntos.reload();
      this.avisos.success(
        'Enlace privado generado. Abre la pantalla y guárdalo en el dispositivo de la entrada.',
      );
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.displayBusy.set(0);
    }
  }
  // QR fijo para imprimir: no cambia, así que se pega en la entrada. Lo que protege es la zona GPS.
  readonly qrFijo = signal<QrFijo | null>(null);
  readonly nombreColegio = computed(() => this.session.activeSpace()?.nombre ?? '');
  async openFixedQr(point: PuntoMarcacion): Promise<void> {
    this.displayBusy.set(point.id);
    try {
      this.qrFijo.set(await firstValueFrom(this.marcacion.getFixedQr(point.id)));
      setTimeout(() => document.getElementById('hoja-qr')?.scrollIntoView({ behavior: 'smooth' }));
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    } finally {
      this.displayBusy.set(0);
    }
  }
  async renewFixedQr(qr: QrFijo): Promise<void> {
    if (!confirm(`¿Generar un QR nuevo para "${qr.nombre}"? El QR impreso que ya tienen dejará de servir y habrá que imprimir el nuevo.`))
      return;
    try {
      this.qrFijo.set(await firstValueFrom(this.marcacion.renewFixedQr(qr.puntoId)));
      this.avisos.success('QR nuevo generado. Imprímelo y reemplaza el anterior.');
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    }
  }
  // El mismo enlace que la pantalla: la cámara del celular abre Aulix con el código puesto
  enlaceFijo(qr: QrFijo): string {
    return enlaceMarcacion(location.origin, this.session.activeSpace()?.slug ?? '', qr.puntoId, qr.codigo);
  }
  printFixedQr(): void {
    window.print();
  }
  codigoLegible(codigo: string): string {
    return `${codigo.slice(0, 3)} ${codigo.slice(3)}`;
  }
  async revokeScreen(point: PuntoMarcacion): Promise<void> {
    if (!confirm('¿Desactivar el enlace de esta pantalla de marcación?'))
      return;
    try {
      await firstValueFrom(this.marcacion.revokeDisplay(point.id));
      this.displayLinks.update((links) => {
        const copy = { ...links };
        delete copy[point.id];
        return copy;
      });
      this.puntos.reload();
      this.avisos.success('Pantalla desactivada.');
    } catch (error) {
      this.avisos.error(getErrorMessage(error));
    }
  }
  private marcacion = inject(TimeTrackingService);
  private avisos = inject(NotificationService);
  private sanitizer = inject(DomSanitizer);
  protected readonly session = inject(SessionService);
  private readonly espacioId = this.session.activeSpace()!.id;

  readonly faPlus = faPlus;
  readonly faPen = faPen;
  readonly faTrash = faTrash;
  readonly faQrcode = faQrcode;
  readonly faPrint = faPrint;
  readonly faDisplay = faDisplay;
  readonly faLocationDot = faLocationDot;
  readonly faCrosshairs = faCrosshairs;
  readonly faMapLocationDot = faMapLocationDot;

  readonly puntos = rxResource({
    stream: () => this.marcacion.getLocations(this.espacioId),
    defaultValue: [],
  });

  readonly drawerAbierto = signal(false);
  readonly editandoId = signal(0);
  readonly guardando = signal(false);
  readonly modelo = signal({ ...PUNTO_VACIO });
  readonly formulario = form(this.modelo, (s) => {
    required(s.nombre, { message: 'Escribe el nombre del punto.' });
    min(s.latitud, -90, { message: 'Latitud no válida.' });
    max(s.latitud, 90, { message: 'Latitud no válida.' });
    min(s.longitud, -180, { message: 'Longitud no válida.' });
    max(s.longitud, 180, { message: 'Longitud no válida.' });
    min(s.radioM, 10, { message: 'El radio mínimo es 10 m.' });
    max(s.radioM, 1000, { message: 'El radio máximo es 1000 m.' });
  });

  nuevo(): void {
    this.abrir(0, { ...PUNTO_VACIO });
  }

  editar(p: PuntoMarcacion): void {
    this.abrir(p.id, {
      nombre: p.nombre,
      latitud: p.latitud,
      longitud: p.longitud,
      radioM: p.radioM,
      activo: p.activo,
    });
  }

  // Carga la ubicación actual del dispositivo (pensado para hacerlo parado en el punto, con el celular).
  // A computer without GPS places itself by its internet connection and can be off by hundreds of metres:
  // the point would be saved in the wrong place and every teacher would be "far" from it.
  readonly precisionUbicacion = signal<number | null>(null);
  readonly buscandoUbicacion = signal(false);

  usarMiUbicacion(): void {
    if (!('geolocation' in navigator)) {
      this.avisos.error('Tu navegador no permite obtener la ubicación.');
      return;
    }
    this.buscandoUbicacion.set(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.buscandoUbicacion.set(false);
        this.precisionUbicacion.set(Math.round(pos.coords.accuracy));
        this.modelo.update((m) => ({
          ...m,
          latitud: +pos.coords.latitude.toFixed(6),
          longitud: +pos.coords.longitude.toFixed(6),
        }));
      },
      () => {
        this.buscandoUbicacion.set(false);
        this.avisos.error('No pudimos obtener tu ubicación. Revisa el permiso del navegador.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  // Paste "-16.500000, -68.150000" or a Google Maps / OpenStreetMap link and take its coordinates
  pegarCoordenadas(texto: string): void {
    const coordenadas = coordenadasDe(texto);
    if (!coordenadas) {
      this.avisos.error('No encontramos coordenadas en ese texto. Copia el enlace del lugar en Google Maps o «latitud, longitud».');
      return;
    }
    this.precisionUbicacion.set(null);
    this.modelo.update((m) => ({ ...m, ...coordenadas }));
  }

  // Map of the chosen place, to check that the pin is really on the school
  readonly vistaMapa = computed(() => {
    const { latitud, longitud } = this.modelo();
    if (!latitud && !longitud) return null;
    const d = 0.0025;
    const url =
      `https://www.openstreetmap.org/export/embed.html?bbox=${longitud - d},${latitud - d},${longitud + d},${latitud + d}` +
      `&layer=mapnik&marker=${latitud},${longitud}`;
    return this.sanitizer.bypassSecurityTrustResourceUrl(url);
  });

  guardar(): void {
    submit(this.formulario, async () => {
      this.guardando.set(true);
      try {
        await firstValueFrom(
          this.marcacion.saveLocation({
            ...this.modelo(),
            id: this.editandoId() || undefined,
            espacioId: this.espacioId,
          }),
        );
        this.avisos.success(
          this.editandoId()
            ? 'Punto de marcación actualizado.'
            : 'Punto de marcación creado.',
        );
        this.drawerAbierto.set(false);
        this.puntos.reload();
      } catch (error) {
        this.avisos.error(getErrorMessage(error));
      } finally {
        this.guardando.set(false);
      }
    });
  }

  async eliminar(p: PuntoMarcacion): Promise<void> {
    if (
      !confirm(
        `¿Eliminar el punto "${p.nombre}"? Su pantalla de QR dejará de funcionar.`,
      )
    )
      return;
    await firstValueFrom(this.marcacion.deleteLocation(p.id));
    this.avisos.success('Punto de marcación eliminado.');
    this.puntos.reload();
  }

  mapa(p: PuntoMarcacion): string {
    return `https://www.openstreetmap.org/?mlat=${p.latitud}&mlon=${p.longitud}#map=18/${p.latitud}/${p.longitud}`;
  }

  private abrir(id: number, valores: typeof PUNTO_VACIO): void {
    this.editandoId.set(id);
    this.modelo.set(valores);
    this.formulario().reset();
    this.drawerAbierto.set(true);
  }
  readonly loadResources = [this.puntos];
  readonly hasLoadError = computed(() =>
    this.loadResources.some((resource) => !!resource.error()),
  );
}

// "-16.5, -68.15", "-16.5 -68.15", a Google Maps link (@-16.5,-68.15 or ?q=-16.5,-68.15) or an OpenStreetMap one
export function coordenadasDe(texto: string): { latitud: number; longitud: number } | null {
  const limpio = texto.trim();
  const patrones = [/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /mlat=(-?\d+(?:\.\d+)?)&mlon=(-?\d+(?:\.\d+)?)/, /^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/];
  for (const patron of patrones) {
    const m = limpio.match(patron);
    if (!m) continue;
    const latitud = +Number(m[1]).toFixed(6);
    const longitud = +Number(m[2]).toFixed(6);
    if (Math.abs(latitud) <= 90 && Math.abs(longitud) <= 180) return { latitud, longitud };
  }
  return null;
}
