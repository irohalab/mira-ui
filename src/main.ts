import { enableProdMode, ErrorHandler, provideZoneChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';

import { environment } from './environments/environment';
import { createSentryErrorHandler, initSentry, reportError } from './helpers/error-reporting';
import { DeviceDetectorService } from './helpers/browser-detect';
import { AnalyticsService } from './app/analytics.service';
import { NavigationService } from './app/navigation.service';
import { RouteReuseStrategy, provideRouter } from '@angular/router';
import { RefreshSameRouteStrategy } from './app/RefreshSameRouteStrategy';
import { provideHttpClient, withFetch, withInterceptorsFromDi } from '@angular/common/http';
import { provideOAuthClient, OAuthStorage } from 'angular-oauth2-oidc';
import { storageAPI } from './helpers/localstorage';
import { provideApi } from '@irohalab/mira-sdk-angular';
import { SRC_GENERATOR_SERVICE } from '@irohalab/deneb-ui';
import { provideAnimations } from '@angular/platform-browser/animations';
import { LayoutService } from '@swimlane/ngx-graph';
import { appRoutes } from './app/app.routes';
import { App } from './app/app.component';
import { MultiFormatGenerateSrcService } from './app/MultiFormatGenerateSrcService';

if (environment.production) {
  enableProdMode();
}

initSentry({
    dsn: environment.sentryDsn,
    environment: environment.sentryEnvironment,
    release: environment.sentryRelease,
});

bootstrapApplication(App, {
    providers: [
        provideZoneChangeDetection(),
        {
            provide: ErrorHandler,
            useValue: createSentryErrorHandler(),
        },
        provideApi(environment.bgmProviderBaseURL + '/api'),
        provideAnimations(),
        DeviceDetectorService,
        AnalyticsService,
        NavigationService,
        {
            provide: RouteReuseStrategy,
            useClass: RefreshSameRouteStrategy
        },
        provideHttpClient(withFetch(), withInterceptorsFromDi()),
        provideOAuthClient({
            resourceServer: {
                allowedUrls: [environment.resourceProvider, environment.bgmProviderBaseURL],
                sendAccessToken: true
            }
        }),
        { provide: OAuthStorage, useFactory: () => storageAPI },
        { provide: SRC_GENERATOR_SERVICE, useClass: MultiFormatGenerateSrcService },
        LayoutService,
        provideRouter(appRoutes)
    ]
})
  .catch(err => reportError(err, { context: 'bootstrapApplication' }));
