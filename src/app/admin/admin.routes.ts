import { Routes } from '@angular/router';
import { Admin } from './admin.component';
import { AdminDashboardComponent } from './dashboard/admin-dashboard.component';
import { BangumiDetail } from './bangumi-detail';
import { ListBangumi } from './list-bangumi/list-bangumi.component';
import { UserManager } from './user-manager/user-manager.component';
import { AdminAlmanacListComponent } from './almanac/almanac-list.component';
import { DownloadManagerComponent } from './download-manager/download-manager.component';
import { VideoProcessManagerComponent } from './video-process-manager/video-process-manager.component';
import { VideoProcessJobDetailComponent } from './video-process-job-detail/video-process-job-detail.component';
import { StorageMigrationDashboardComponent } from './storage-migration/storage-migration-dashboard.component';
import { StorageMigrationRunDetailComponent } from './storage-migration/storage-migration-run-detail.component';
import { roleGuard } from '../user-service/auth.guard';
import { User } from '../entity/user';


export const adminRoutes: Routes = [
    {
        path: '',
        component: Admin,
        children: [
            {
                path: 'bangumi/:id',
                component: BangumiDetail
            },
            {
                path: 'bangumi',
                component: ListBangumi
            },
            {
                path: 'download-manager',
                component: DownloadManagerComponent
            },
            {
                path: 'video-manager',
                component: VideoProcessManagerComponent
            },
            {
                path: 'video-manager/:id',
                component: VideoProcessJobDetailComponent
            },
            {
                path: 'user',
                component: UserManager
            },
            {
                path: 'almanac',
                component: AdminAlmanacListComponent
            },
            {
                path: 'almanac/new',
                loadComponent: () =>
                    import('./almanac/almanac-editor/almanac-editor.component').then(
                        (m) => m.AdminAlmanacEditorComponent
                    )
            },
            {
                path: 'almanac/:id/edit',
                loadComponent: () =>
                    import('./almanac/almanac-editor/almanac-editor.component').then(
                        (m) => m.AdminAlmanacEditorComponent
                    )
            },
            {
                path: 'announce',
                redirectTo: 'almanac',
                pathMatch: 'full'
            },
            {
                path: 'storage-migration',
                component: StorageMigrationDashboardComponent,
                canActivate: [roleGuard],
                data: {minRole: User.SUPER_ADMIN_ROLE}
            },
            {
                path: 'storage-migration/runs/:id',
                component: StorageMigrationRunDetailComponent,
                canActivate: [roleGuard],
                data: {minRole: User.SUPER_ADMIN_ROLE}
            },
            {
                path: '',
                component: AdminDashboardComponent,
                pathMatch: 'full'
            }
        ]
    }
];
