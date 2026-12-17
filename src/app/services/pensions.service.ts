import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { SessionService } from '../core/auth/session.service';
import type { PensionPaymentMethod } from './pension-config.service';

export type EstadoCuota = 'pagada' | 'parcial' | 'vencida' | 'por_vencer' | 'cancelada';

export interface CuotaPension {
  id: number;
  nombre: string;
  concepto: 'matricula' | 'pension';
  vence: string;
  montoCents: number;
  descuentoCents: number;
  netoCents: number;
  pagadoCents: number;
  estado: EstadoCuota;
}

export interface TotalesPension {
  totalCents: number;
  pagadoCents: number;
  vencidoCents: number;
  porVencerCents: number;
  saldoAFavorCents: number;
  mesesAtraso: number;
  cuotasVencidas: number;
  cuotasPendientes: number;
}

export interface DetalleRecibo {
  cuotaId: number;
  concepto: string;
  montoCents: number;
}

export interface PagoPension {
  id: number;
  recibo: number;
  fecha: string;
  montoCents: number;
  forma: PensionPaymentMethod;
  nota: string;
  archivoId: number | null;
  detalle: DetalleRecibo[];
  registradoPor: string;
  anulado: boolean;
  motivoAnulacion: string | null;
  anuladoPor: string;
  anuladoEl: string | null;
}

export interface ReportePension {
  id: number;
  montoCents: number;
  forma: PensionPaymentMethod;
  fecha: string;
  nota: string;
  archivoId: number | null;
  estado: 'pendiente' | 'confirmado' | 'rechazado';
  respuesta: string | null;
  creado: string;
}

export interface EstadoDeCuenta {
  gestionId: number;
  estudiante: {
    id: number;
    nombre: string;
    ci: string;
    curso: string;
    retirado: boolean;
    retiradoEl: string | null;
  };
  totales: TotalesPension;
  cuotas: CuotaPension[];
  pagos: PagoPension[];
  beca: {
    porcentaje: number;
    montoCents: number;
    motivo: string;
    aprobadoPor: string;
  } | null;
  reportes: ReportePension[];
}

export interface ResumenPensiones {
  cobradoMesCents: number;
  porCobrarCents: number;
  enMoraCents: number;
  cobranza: number;
  reportesPendientes: number;
  becas: number;
  descuentosCents: number;
  niveles: {
    nivel: string;
    nombre: string;
    porCobrarCents: number;
    enMoraCents: number;
    cobranza: number;
  }[];
  cursos: {
    paraleloId: number;
    nombre: string;
    nivel: string;
    porCobrarCents: number;
    enMoraCents: number;
    cobranza: number;
  }[];
  ingresosPorMes: { mes: string; montoCents: number }[];
  ingresosPorForma: { forma: PensionPaymentMethod; montoCents: number }[];
}

export interface FilaEstudiantePension extends TotalesPension {
  estudianteId: number;
  nombre: string;
  ci: string;
  paraleloId: number;
  curso: string;
  retirado: boolean;
}

export interface ListaEstudiantesPension {
  total: number;
  pagina: number;
  porPagina: number;
  filas: FilaEstudiantePension[];
}

export interface FiltroEstudiantes {
  q?: string;
  paraleloId?: number | null;
  estado?: 'todos' | 'deudores' | 'al_dia';
  minMeses?: number;
  pagina?: number;
  porPagina?: number;
}

export interface Recibo {
  colegio: string;
  recibo: number;
  fecha: string;
  estudiante: string;
  ci: string;
  curso: string;
  montoCents: number;
  forma: PensionPaymentMethod;
  nota: string;
  detalle: DetalleRecibo[];
  registradoPor: string;
  anulado: boolean;
  motivoAnulacion: string | null;
  anuladoPor: string;
}

export interface CierreDeCaja {
  fecha: string;
  totalCents: number;
  porForma: { nombre: PensionPaymentMethod; montoCents: number }[];
  porUsuario: { nombre: string; montoCents: number }[];
  pagos: {
    id: number;
    recibo: number;
    estudiante: string;
    montoCents: number;
    forma: PensionPaymentMethod;
    anulado: boolean;
    motivoAnulacion: string | null;
    registradoPor: string;
  }[];
}

export interface ReporteParaCaja extends ReportePension {
  estudianteId: number;
  estudiante: string;
  reportadoPorNombre: string;
}

export interface PensionesDelPadre {
  configurada: boolean;
  gestionId: number | null;
  metodos: {
    formas: PensionPaymentMethod[];
    qrFileId: number | null;
    banco: string;
    titular: string;
    cuenta: string;
  } | null;
  hijos: EstadoDeCuenta[];
}

export interface NuevoPago {
  estudianteId: number;
  montoCents: number;
  forma: PensionPaymentMethod;
  fecha: string;
  nota?: string;
  archivoId?: number;
  anual?: boolean;
}

// Student pensions (school fees the parents pay): control, cashier and the parent's view
@Injectable({ providedIn: 'root' })
export class PensionsService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);

  private get url(): string {
    return `${environment.API_URL}/espacios/${encodeURIComponent(this.session.activeSpace()!.slug)}/pensiones`;
  }

  summary(gestionId: number) {
    return this.http.get<ResumenPensiones>(`${this.url}/gestiones/${gestionId}/resumen`);
  }

  students(gestionId: number, filtro: FiltroEstudiantes) {
    const params: Record<string, string> = {};
    for (const [clave, valor] of Object.entries(filtro)) if (valor !== undefined && valor !== null && valor !== '') params[clave] = String(valor);
    return this.http.get<ListaEstudiantesPension>(`${this.url}/gestiones/${gestionId}/estudiantes`, { params });
  }

  account(gestionId: number, estudianteId: number) {
    return this.http.get<EstadoDeCuenta>(`${this.url}/gestiones/${gestionId}/estudiantes/${estudianteId}`);
  }

  saveScholarship(gestionId: number, estudianteId: number, beca: { porcentaje: number; montoCents: number; motivo: string }) {
    return this.http.put<EstadoDeCuenta>(`${this.url}/gestiones/${gestionId}/estudiantes/${estudianteId}/beca`, beca);
  }

  pay(gestionId: number, pago: NuevoPago) {
    return this.http.post<PagoPension>(`${this.url}/gestiones/${gestionId}/pagos`, pago);
  }

  annul(pagoId: number, motivo: string) {
    return this.http.post<EstadoDeCuenta>(`${this.url}/pagos/${pagoId}/anular`, { motivo });
  }

  receipt(pagoId: number) {
    return this.http.get<Recibo>(`${this.url}/pagos/${pagoId}/recibo`);
  }

  cashClose(fecha: string) {
    return this.http.get<CierreDeCaja>(`${this.url}/caja`, {
      params: { fecha },
    });
  }

  reports(gestionId: number, estado: 'pendiente' | 'todos') {
    return this.http.get<ReporteParaCaja[]>(`${this.url}/gestiones/${gestionId}/reportes`, { params: { estado } });
  }

  answerReport(reporteId: number, aceptar: boolean, respuesta: string) {
    return this.http.post<void>(`${this.url}/reportes/${reporteId}/respuesta`, {
      aceptar,
      respuesta,
    });
  }

  forParent() {
    return this.http.get<PensionesDelPadre>(`${this.url}/padre`);
  }

  report(reporte: { estudianteId: number; montoCents: number; forma: PensionPaymentMethod; fecha: string; nota?: string; archivoId: number }) {
    return this.http.post<void>(`${this.url}/padre/reportes`, reporte);
  }
}
