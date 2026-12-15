import { Routes } from '@angular/router';
import { StaticContentComponent } from './static-content.component';
import { StaticAlmanacPageComponent } from './static-almanac-page/static-almanac-page.component';

export const staticContentRoutes: Routes = [
    {
        path: 'about',
        component: StaticContentComponent,
        children: [
            {
                path: 'tos',
                component: StaticAlmanacPageComponent,
                data: {
                    slug: 'tos',
                },
            },
            {
                path: 'privacy',
                component: StaticAlmanacPageComponent,
                data: {
                    slug: 'privacy',
                },
            },
            {
                path: 'developers',
                component: StaticAlmanacPageComponent,
                data: {
                    slug: 'developers',
                },
            },
            {
                path: 'apps',
                component: StaticAlmanacPageComponent,
                data: {
                    slug: 'apps',
                },
            },
        ],
    },
];
