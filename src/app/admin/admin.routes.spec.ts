import { adminRoutes } from './admin.routes';
import { User } from '../entity/user';

describe('admin storage migration routes', () => {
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