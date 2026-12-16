import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { SessionService } from '../core/auth/session.service';

export type EstadoPermiso = 'pendiente' | 'aprobado' | 'rechazado';

// A permission of the staff (teacher or secretary): whole days, or some hours of one day
export interface Permiso {
  id: number;
  personaId: number;
  desde: string;
  hasta: string;
  horaDesde: string | null;
  horaHasta: string | null;
  motivo: string;
  archivo: string;
  archivoId: number | null;
  estado: EstadoPermiso;
  respuesta: string;
  creado: string;
  persona: { id: number; nombre: string; tipo: string };
  reemplazo: { id: number; nombre: string } | null;
  choquesReemplazo: number; // classes the replacement cannot cover (they have their own at that time)
}

export interface PedidoPermiso {
  personaId?: number;
  desde: string;
  hasta: string;
  horaDesde?: string | null;
  horaHasta?: string | null;
  motivo: string;
  archivoId?: number | null;
  reemplazoId?: number | null;
}

// Staff permissions: teachers and the secretary ask; the direction approves and names a replacement (API)
@Injectable({ providedIn: 'root' })
export class StaffLeaveService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);

  private get url(): string {
    return `${environment.API_URL}/espacios/${encodeURIComponent(this.session.activeSpace()!.slug)}/permisos`;
  }

  all(): Observable<Permiso[]> {
    return this.http.get<Permiso[]>(this.url);
  }

  mine(): Observable<Permiso[]> {
    return this.http.get<Permiso[]>(`${this.url}/mios`);
  }

  request(pedido: PedidoPermiso): Observable<Permiso> {
    return this.http.post<Permiso>(this.url, pedido);
  }

  respond(id: number, estado: 'aprobado' | 'rechazado', respuesta: string, reemplazoId: number | null): Observable<Permiso> {
    return this.http.post<Permiso>(`${this.url}/${id}/respuesta`, { estado, respuesta, reemplazoId });
  }
}

// "16/12/2026", "16/12 al 18/12/2026" or "16/12/2026 · 08:00 a 10:00"
export function rangoPermiso(p: Pick<Permiso, 'desde' | 'hasta' | 'horaDesde' | 'horaHasta'>): string {
  const fecha = (f: string) => f.split('-').reverse().join('/');
  if (p.horaDesde && p.horaHasta) return `${fecha(p.desde)} · ${p.horaDesde} a ${p.horaHasta}`;
  return p.desde === p.hasta ? fecha(p.desde) : `${fecha(p.desde)} al ${fecha(p.hasta)}`;
}

export const ESTADO_PERMISO: Record<EstadoPermiso, { label: string; tono: string }> = {
  pendiente: { label: 'Pendiente', tono: 'tono-crema' },
  aprobado: { label: 'Aprobado', tono: 'tono-lima' },
  rechazado: { label: 'Rechazado', tono: 'rechazado' },
};
