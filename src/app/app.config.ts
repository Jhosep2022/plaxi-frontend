import { ApplicationConfig, ErrorHandler, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { environment } from '../environments/environment';
import { firstValueFrom } from 'rxjs';
import { RouteReuseStrategy, TitleStrategy, provideRouter, withComponentInputBinding, withNavigationErrorHandler, withRouterConfig } from '@angular/router';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideSignalFormsConfig } from '@angular/forms/signals';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import AuraBase from '@primeuix/themes/aura/base';
import AuraPopover from '@primeuix/themes/aura/popover';
import AuraToast from '@primeuix/themes/aura/toast';
import AuraTooltip from '@primeuix/themes/aura/tooltip';

import { routes } from './app.routes';
import { AulixTitleStrategy, RecrearConParametrosStrategy } from './core/routing/router-strategies';
import { apiAuthInterceptor } from './core/api/api-auth.interceptor';
import { ReportingErrorHandler } from './core/errors/reporting-error-handler';
import { handleNavigationError } from './core/routing/navigation-errors';
import { SessionService } from './core/auth/session.service';

// Configuración global de la app (reemplaza a app.module.ts y app-routing.module.ts)
// La app es zoneless (por defecto en Angular 22): la vista se actualiza cuando cambia
// un signal leído en la plantilla, un evento del template o una navegación; no usa zone.js.
export const appConfig: ApplicationConfig = {
  providers: [
    // Reporta errores no capturados (sin zone.js no se interceptan automáticamente)
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: ReportingErrorHandler },
    provideAppInitializer(() => firstValueFrom(inject(SessionService).restoreSession())),
    provideAnimationsAsync(),
    // These are the only PrimeNG visuals in use (toasts, tooltips and the notices popover); include each so it keeps its theme.
    providePrimeNG({ license: environment.PRIMEUI_LICENSE || undefined, theme: { preset: { ...AuraBase, components: { popover: AuraPopover, toast: AuraToast, tooltip: AuraTooltip } }, options: { darkModeSelector: false } } }),
    MessageService,
    // Every field the person already touched and is invalid gets a red border (.ui-invalido in ui.css)
    provideSignalFormsConfig({ classes: { 'ui-invalido': (field) => field.state().invalid() && field.state().touched() } }),
    provideRouter(
      routes,
      // Los parámetros de la ruta (:cursoId, :leccionId…) llegan como input() del componente
      withComponentInputBinding(),
      // Las rutas hijas también reciben los parámetros de sus padres
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
      // A page that cannot open shows the no-connection, too-many-requests or server-error page
      withNavigationErrorHandler(handleNavigationError)
    ),
    { provide: TitleStrategy, useClass: AulixTitleStrategy },
    { provide: RouteReuseStrategy, useClass: RecrearConParametrosStrategy },
    // withXhr: mantiene el backend XHR, necesario para el progreso de subida de archivos
    provideHttpClient(withXhr(), withInterceptors([apiAuthInterceptor])),
  ],
};
