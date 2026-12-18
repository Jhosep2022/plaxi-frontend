import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AdminSidebarComponent } from './admin-sidebar.component';

// Pantallas de la plataforma (superadmin): el menú en árbol a la izquierda y la página a la derecha
@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, AdminSidebarComponent],
  template: `
    <app-admin-sidebar />
    <main><router-outlet /></main>
  `,
  styleUrl: './admin.css',
})
export class AdminLayoutComponent {}
