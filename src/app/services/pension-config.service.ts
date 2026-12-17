import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { SessionService } from '../core/auth/session.service';
import type { Nivel } from '../core/models/academics.model';

export type PensionPaymentMethod = 'efectivo' | 'qr' | 'transferencia';

export interface PensionConfigValues {
  levelAmountsCents: Record<Nivel, number>;
  courseAmountsCents: Record<string, number>;
  installmentCount: number;
  firstMonth: number;
  dueDay: number;
  enrollmentFeeCents: number;
  siblingDiscountPercent: number;
  annualDiscountPercent: number;
  paymentMethods: PensionPaymentMethod[];
  qrFileId: number | null;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
}

export type PensionConfig = PensionConfigValues & { gestionId: number; configured: boolean };

@Injectable({ providedIn: 'root' })
export class PensionConfigService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);

  private get url(): string {
    return `${environment.API_URL}/espacios/${encodeURIComponent(this.session.activeSpace()!.slug)}/pensiones/config`;
  }

  get(yearId: number) {
    return this.http.get<PensionConfig>(`${this.url}/${yearId}`);
  }

  save(yearId: number, values: PensionConfigValues) {
    return this.http.put<PensionConfig>(`${this.url}/${yearId}`, values);
  }
}
