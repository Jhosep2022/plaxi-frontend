import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { MobileNavComponent } from '../../components/mobile-nav/mobile-nav.component';
import { SidebarComponent } from '../../components/sidebar/sidebar.component';

// Layout de las pantallas con sesión dentro de un espacio: sidebar + contenido.
// En celular (hasta 768 px) el sidebar se cambia por una barra arriba y otra abajo, y el contenido usa todo el ancho.
@Component({
  selector: 'app-app-layout',
  imports: [SidebarComponent, MobileNavComponent, RouterOutlet],
  styles: `
    :host { display: flex; height: 100vh; }
    .main { flex: 1; min-width: 0; overflow-y: auto; }
    @media (max-width: 768px) {
      :host { flex-direction: column; height: 100dvh; }
      app-sidebar { display: none; }
      /* Espacio para la barra de abajo */
      .main { padding-bottom: calc(72px + env(safe-area-inset-bottom, 0px)); }
    }
  `,
  template: `
    <app-sidebar />
    <app-mobile-nav />
    <main id="app" class="main">
      <router-outlet />
    </main>
  `,
})
export class AppLayoutComponent {}
