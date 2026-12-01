import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { AccountProfileService } from '../../services/account-profile.service';
import { MobileNavComponent } from './mobile-nav.component';

describe('Barra de navegación en celular', () => {
  const membresia = { espacio: { id: 1, slug: 'colegio-aurora', tipo: 'colegio', nombre: 'Colegio Aurora' }, rol: 'docente' };
  let signOut: jasmine.Spy;

  function montar(memberships = [membresia]) {
    signOut = jasmine.createSpy('signOut');
    TestBed.configureTestingModule({
      imports: [MobileNavComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: SessionService,
          useValue: {
            activeMembership: () => membresia,
            activeSpace: () => membresia.espacio,
            memberships: () => memberships,
            userId: () => 3,
            signOut,
          },
        },
        {
          provide: AccountProfileService,
          useValue: { version: signal(0), myProfile: () => of({ nombre: 'María', primerApellido: 'Fernández', avatar: null, imagenUrl: null }) },
        },
      ],
    });
    const fixture = TestBed.createComponent(MobileNavComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, el: fixture.nativeElement as HTMLElement };
  }

  const tabs = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('.abajo .tab')).map((b) => b.textContent!.trim());

  it('shows four sections and «Más» at the bottom', () => {
    const { el } = montar();
    expect(tabs(el)).toEqual(['Inicio', 'Mis clases', 'Horario', 'Marcación', 'Más']);
  });

  it('puts the rest, the account and sign out in «Más»', () => {
    const { el, fixture } = montar();
    el.querySelectorAll<HTMLButtonElement>('.abajo .tab')[4].click();
    fixture.detectChanges();
    const hoja = el.querySelector('.hoja')!.textContent!;
    expect(hoja).toContain('Comunicados');
    expect(hoja).toContain('Mi perfil');
    expect(hoja).toContain('Cerrar sesión');
    expect(hoja).not.toContain('Cambiar de colegio');
    (el.querySelector('.salir') as HTMLButtonElement).click();
    expect(signOut).toHaveBeenCalled();
  });

  it('offers to switch school only to people with more than one', () => {
    const { el, fixture } = montar([membresia, { ...membresia, espacio: { ...membresia.espacio, slug: 'otro' } }]);
    el.querySelectorAll<HTMLButtonElement>('.abajo .tab')[4].click();
    fixture.detectChanges();
    expect(el.querySelector('.hoja')!.textContent).toContain('Cambiar de colegio');
  });

  it('opens a one-page section directly and a section with several pages as a list', () => {
    const { el, fixture } = montar();
    const navegar = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    el.querySelectorAll<HTMLButtonElement>('.abajo .tab')[0].click(); // Inicio: una sola pantalla
    expect(navegar).toHaveBeenCalledWith('/colegio-aurora/docente/inicio');
    expect(el.querySelector('.hoja')).toBeNull();
    el.querySelectorAll<HTMLButtonElement>('.abajo .tab')[1].click(); // Mis clases: varias
    fixture.detectChanges();
    expect(el.querySelector('.hoja')!.textContent).toContain('Asistencia');
    (el.querySelector('.fondo') as HTMLElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.hoja')).toBeNull();
  });
});
