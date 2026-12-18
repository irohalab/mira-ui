import { adminRoutes } from './admin.routes';
import { AdminDashboardComponent } from './dashboard/admin-dashboard.component';
import { ListBangumi } from './list-bangumi/list-bangumi.component';
import { User } from '../entity/user';

describe('admin routes', () => {
    it('opens the dashboard at the admin root and keeps the Bangumi list at its own URL', () => {
        const children = adminRoutes[0].children || [];
        const landing = children.find(route => route.path === '');
        expect(landing?.component).toBe(AdminDashboardComponent);
        expect(landing?.pathMatch).toBe('full');
        expect(children.find(route => route.path === 'bangumi')?.component).toBe(ListBangumi);
    });

    it('requires SuperAdmin for dashboard and run detail', () => {
        const children = adminRoutes[0].children || [];
        const migrationRoutes = children.filter(route => route.path?.startsWith('storage-migration'));

        expect(migrationRoutes.length).toBe(2);
        expect(migrationRoutes.every(route => route.data?.['minRole'] === User.SUPER_ADMIN_ROLE)).toBeTrue();
        expect(migrationRoutes.every(route => (route.canActivate?.length || 0) > 0)).toBeTrue();
    });

    it('lazy-loads almanac editor routes and redirects legacy announce route', () => {
        const children = adminRoutes[0].children || [];
        const newRoute = children.find(route => route.path === 'almanac/new');
        const editRoute = children.find(route => route.path === 'almanac/:id/edit');
        const legacyAnnounceRoute = children.find(route => route.path === 'announce');

        expect(typeof newRoute?.loadComponent).toBe('function');
        expect(typeof editRoute?.loadComponent).toBe('function');
        expect(legacyAnnounceRoute?.redirectTo).toBe('almanac');
    });
});