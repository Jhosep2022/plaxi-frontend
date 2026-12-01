import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { SessionService } from '../../../core/auth/session.service';
import type { Paralelo } from '../../../core/models/academics.model';
import { PeopleService } from '../../../services/people.service';
import { NotificationService } from '../../../shared/ui/notification.service';
import { AccessCardsComponent } from './access-cards.component';
import { SecretariesComponent } from './secretaries.component';
import { StudentsComponent } from './students.component';

describe('People pages', () => {
  const classGroups: Paralelo[] = [
    { id: 31, espacioId: 1, gestionId: 26, nivel: 'primaria', grado: 3, letra: 'A', turno: 'manana', aulaId: 0, capacidad: 30, estudiantes: 1 },
    { id: 41, espacioId: 1, gestionId: 26, nivel: 'secundaria', grado: 3, letra: 'A', turno: 'tarde', aulaId: 0, capacidad: 30, estudiantes: 1 },
  ];
  const students = [
    { id: 11, nombre: 'Ana de Primaria', ci: '1234567', fechaNacimiento: '2017-02-01', paraleloId: 31 },
    { id: 22, nombre: 'Luis de Secundaria', ci: '2345678', fechaNacimiento: '2012-02-01', paraleloId: 41 },
    { id: 33, nombre: 'Estudiante sin curso', ci: '3456789', fechaNacimiento: '2015-02-01', paraleloId: 0 },
  ];
  let generateCards: jasmine.Spy;

  beforeEach(() => {
    generateCards = jasmine.createSpy('accessCards').and.returnValue(of({
      paralelo: '3ro A', venceEl: '2026-12-31', tarjetas: [],
    }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { activeSpace: () => ({ id: 1, slug: 'colegio' }), roleRoute: () => ['/'] } },
        { provide: PeopleService, useValue: {
          classGroups: () => of(classGroups),
          estudiantes: () => of(students),
          padres: () => of([]),
          vinculos: () => of([]),
          cuentas: () => of(new Set<number>()),
          accessCards: generateCards,
        } },
        { provide: NotificationService, useValue: jasmine.createSpyObj('NotificationService', ['success', 'error']) },
      ],
    });
  });

  function openSelect<T>(fixture: ComponentFixture<T>, selector: string): HTMLButtonElement[] {
    const host: HTMLElement = fixture.nativeElement;
    host.querySelector<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
    return Array.from(host.querySelectorAll('[role="option"]'));
  }

  function selectOption<T>(fixture: ComponentFixture<T>, selector: string, label: string): void {
    openSelect(fixture, selector).find((option) => option.textContent?.trim() === label)!.click();
    fixture.detectChanges();
  }

  it('narrows both students and course options to the selected level', async () => {
    const fixture = TestBed.createComponent(StudentsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const rows = () => host.querySelector('tbody')?.textContent;
    const coursePicker = 'button[aria-label="Curso"]';
    const levelPicker = 'button[aria-label="Nivel"]';

    expect(rows()).toContain('Estudiante sin curso');
    selectOption(fixture, coursePicker, '3ro A · Primaria · Mañana');
    expect(rows()).toContain('Ana de Primaria');
    expect(rows()).not.toContain('Luis de Secundaria');
    selectOption(fixture, levelPicker, 'Secundaria');
    expect(host.querySelector(coursePicker)?.textContent).toContain('Todos los cursos');
    expect(rows()).toContain('Luis de Secundaria');
    expect(rows()).not.toContain('Ana de Primaria');
    expect(rows()).not.toContain('Estudiante sin curso');
    expect(openSelect(fixture, coursePicker).map((option) => option.textContent?.trim())).toEqual([
      'Todos los cursos', '3ro A · Secundaria · Tarde',
    ]);
  });

  it('shows the secretary avatar and a separate email column', async () => {
    const fixture = TestBed.createComponent(SecretariesComponent);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(environment.API_URL + '/espacios/colegio/secretarias').flush([
      { id: 1, nombre: 'Ana Pérez', correo: 'ana@example.test', avatar: 'zorro-01', activa: true, cuentaActivada: true },
      { id: 2, nombre: 'Rosa Quispe', correo: null, avatar: null, activa: false, cuentaActivada: false },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const [withEmail, withoutEmail] = host.querySelectorAll('tbody tr');

    expect(host.querySelector('thead th:nth-child(3)')?.textContent).toBe('Correo');
    expect(withEmail.querySelector('td:nth-child(3)')?.textContent).toBe('ana@example.test');
    expect(withEmail.querySelector('td:first-child')?.textContent).not.toContain('ana@example.test');
    expect(withEmail.querySelector('app-avatar img')?.getAttribute('src')).toContain('zorro-01');
    expect(withoutEmail.querySelector('td:nth-child(3)')?.textContent).toBe('Sin correo');
    expect(withoutEmail.querySelector('app-avatar span')?.textContent?.trim()).toBe('RQ');
    http.verify();
  });

  it('requires explicit selection of a parallel again after changing the card level', async () => {
    const fixture = TestBed.createComponent(AccessCardsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const generateButton = host.querySelector<HTMLButtonElement>('.tarjetas-elegir > button')!;

    expect(host.classList.contains('ui-pagina')).toBeTrue();
    expect(generateButton.disabled).toBeTrue();
    selectOption(fixture, '#tarjetas-paralelo', '3ro A · Primaria · Mañana');
    expect(generateButton.disabled).toBeFalse();
    selectOption(fixture, '#tarjetas-nivel', 'Secundaria');
    expect(generateButton.disabled).toBeTrue();
    expect(generateCards).not.toHaveBeenCalled();
    selectOption(fixture, '#tarjetas-paralelo', '3ro A · Secundaria · Tarde');
    generateButton.click();
    expect(generateCards).toHaveBeenCalledOnceWith(41);
    await fixture.whenStable();
  });
});
