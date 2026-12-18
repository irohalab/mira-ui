import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { getDebugNode, provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { DARK_THEME, DarkThemeService, SRC_GENERATOR_SERVICE, UIResponsiveImageWrapper } from '@irohalab/deneb-ui';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MultiFormatGenerateSrcService } from '../../MultiFormatGenerateSrcService';
import { appRoutes } from '../../app.routes';
import { MaintainerAlerts } from '../../entity/admin/AdminDashboard';
import { User } from '../../entity/user';
import { UserService } from '../../user-service';

describe('Admin dashboard', () => {
    const baseUrl = `${environment.resourceProvider}/admin`;
    const group = {
        id: 'group-1', name: 'Group A', alertThresholdDay: 2,
        firstEpisode: 2.5, firstAirdate: '2026-08-01', episodeCount: 3,
    };
    let http: HttpTestingController;
    let harness: RouterTestingHarness;
    let page: HTMLElement;
    let onAir: TestRequest;
    let overdue: TestRequest;
    let audit: TestRequest;

    beforeEach(async () => {
        const admin = new User('admin-id', 'Admin', User.ADMIN_ROLE, '', true);
        TestBed.configureTestingModule({
            providers: [
                provideZoneChangeDetection(),
                provideRouter(appRoutes),
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                {provide: UserService, useValue: {userLoaded: of(true), userInfo: of(admin)}},
                {provide: DarkThemeService, useValue: {themeChange: of(DARK_THEME)}},
                {provide: SRC_GENERATOR_SERVICE, useClass: MultiFormatGenerateSrcService},
            ],
        });
        http = TestBed.inject(HttpTestingController);
        harness = await RouterTestingHarness.create('/admin');
        page = harness.routeNativeElement;
        onAir = http.expectOne({method: 'GET', url: `${baseUrl}/dashboard/on-air?type=anime`});
        overdue = http.expectOne({method: 'GET', url: `${baseUrl}/dashboard/overdue`});
        audit = http.expectOne(req => req.method === 'GET' && req.url === `${baseUrl}/audit`);
    });

    afterEach(() => http.verify());

    function clickButton(label: string): void {
        Array.from(page.querySelectorAll('button')).find(button => button.textContent.trim().startsWith(label)).click();
        harness.detectChanges();
    }

    function openPreview(): HTMLElement {
        clickButton('预览');
        TestBed.tick();
        return document.querySelector('ui-dialog-container [role="dialog"]');
    }

    it('lands on /admin, filters provider titles locally and links only to local IDs', () => {
        onAir.flush({data: [
            {itemId: 'provider-1', name: 'Added', bangumiId: 'local-1'},
            {itemId: 'provider-2', name: 'Missing', bangumiId: null},
        ]});
        overdue.flush({data: []});
        audit.flush({data: [], total: 0});
        harness.detectChanges();

        expect(TestBed.inject(Router).url).toBe('/admin');
        expect(page.querySelector('aside a[href="/admin/bangumi"]')).not.toBeNull();
        const titles = page.querySelector('[aria-label="在播番组"]');
        expect(titles.querySelectorAll('a').length).toBe(1);
        expect(titles.querySelector('a').getAttribute('href')).toBe('/admin/bangumi/local-1');
        expect(titles.textContent).toContain('已添加');
        expect(titles.textContent).toContain('未添加');
        expect(titles.querySelectorAll('button').length).toBe(1);
        expect(titles.querySelector('button').getAttribute('aria-label')).toContain('Missing');
        clickButton('未添加');
        expect(titles.textContent).toContain('Missing');
        expect(titles.textContent).not.toContain('Added');
        clickButton('已添加');
        expect(titles.textContent).toContain('Added');
        expect(titles.textContent).not.toContain('Missing');
    });

    it('previews the exact provider title and opens the editor using the ID returned by a single confirmed add', async () => {
        const router = TestBed.inject(Router);
        const coverUrl = '/assets/icon/favicon-32x32.png';
        onAir.flush({data: [{
            itemId: 'provider-2', name: 'Original', nameCn: '中文标题', bangumiId: null,
            airDate: '2026-10-01', summary: 'Full synopsis', coverImage: {url: coverUrl, width: 32, height: 32},
        }]});
        overdue.flush({data: []});
        audit.flush({data: [], total: 0});
        harness.detectChanges();
        const titles = page.querySelector('[aria-label="在播番组"]');
        expect(titles.textContent).toContain('中文标题');
        expect(titles.textContent).toContain('Original');
        expect(titles.textContent).toContain('2026-10-01');
        expect(titles.querySelector('ui-responsive-image img').getAttribute('src')).toContain(coverUrl);
        const metadata = titles.querySelector('.air-info');
        expect(metadata.textContent).toMatch(/未添加\s*放送开始：2026-10-01/);
        const status = metadata.querySelector('.label').getBoundingClientRect();
        const date = metadata.querySelector('small').getBoundingClientRect();
        expect(status.right).toBeLessThan(date.left);
        expect(Math.max(status.top, date.top)).toBeLessThan(Math.min(status.bottom, date.bottom));
        expect(titles.querySelector('button').getBoundingClientRect().right).toBeLessThan(titles.getBoundingClientRect().right);

        const dialog = openPreview();
        const cover = getDebugNode(dialog.querySelector('ui-responsive-image')).injector.get(UIResponsiveImageWrapper);
        expect(cover.src).toBe(coverUrl);
        expect(dialog.querySelector<HTMLInputElement>('#preview-name').value).toBe('Original');
        expect(dialog.querySelector<HTMLInputElement>('#preview-name-cn').value).toBe('中文标题');
        expect(dialog.querySelector('textarea').value).toBe('Full synopsis');
        expect(dialog.querySelector<HTMLInputElement>('#preview-air-date').value).toBe('2026-10-01');
        http.expectNone(req => req.method === 'POST');
        const add = dialog.querySelector<HTMLButtonElement>('button.primary');
        add.click();
        add.click();
        TestBed.tick();
        expect(add.disabled).toBeTrue();
        expect(router.url).toBe('/admin');
        const request = http.expectOne({method: 'POST', url: `${baseUrl}/bangumi?itemId=provider-2`});
        expect(request.request.body).toBeNull();
        request.flush({id: 'new-local-id'});
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(router.url).toBe('/admin/bangumi/new-local-id');
        expect(dialog.isConnected).toBeFalse();
        http.expectOne(req => req.url === `${baseUrl}/account`).flush({data: [], total: 0});
        http.expectOne(`${baseUrl}/bangumi/new-local-id`).flush({
            id: 'new-local-id', itemId: 'provider-2', name: 'Original', nameCn: '中文标题', status: 1,
        });
        http.expectOne(req => req.url === `${baseUrl}/almanac/entries`).flush({data: [], total: 0});
        harness.detectChanges();
        expect(page.querySelector<HTMLInputElement>('#bangumi-name-cn').value).toBe('中文标题');
    });

    it('keeps the preview open on add failure and closes it on cancel without navigating', () => {
        const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
        onAir.flush({data: [{itemId: 'provider-3', name: 'No cover', bangumiId: null, coverImage: null, airDate: null}]});
        overdue.flush({data: []});
        audit.flush({data: [], total: 0});
        harness.detectChanges();
        expect(page.querySelector('[aria-label="暂无封面"]')).not.toBeNull();
        expect(page.textContent).toContain('未定');

        const dialog = openPreview();
        expect(dialog.querySelector('img')).toBeNull();
        const add = dialog.querySelector<HTMLButtonElement>('button.primary');
        add.click();
        http.expectOne(`${baseUrl}/bangumi?itemId=provider-3`).flush(
            {message: 'Cover image is missing.'}, {status: 400, statusText: 'Bad Request'}
        );
        TestBed.tick();
        expect(dialog.querySelector('[role="alert"]').textContent).toContain('Cover image is missing.');
        expect(add.disabled).toBeFalse();
        dialog.querySelector<HTMLButtonElement>('[aria-label="关闭预览"]').click();
        expect(dialog.isConnected).toBeFalse();
        expect(navigate).not.toHaveBeenCalled();
    });

    it('tabs count titles, not resource groups, and keep unresolved maintainer IDs out of System', () => {
        const alerts: MaintainerAlerts[] = [
            {uid: 'admin-id', nickName: 'Morgan', bangumi: [
                {id: 'a', name: 'First', groups: [group, {...group, id: 'group-2', name: 'Group B'}]},
            ]},
            {uid: null, nickName: null, bangumi: [{id: 'b', name: 'Unassigned', groups: [group]}]},
            {uid: 'unknown-uid', nickName: null, bangumi: [{id: 'c', name: 'Third', groups: [group]}]},
        ];
        overdue.flush({data: alerts});
        onAir.flush({data: []});
        audit.flush({data: [], total: 0});
        harness.detectChanges();

        expect(page.querySelector('#overdue-title').textContent).toContain('3 部');
        const tabs = page.querySelectorAll<HTMLButtonElement>('[role="tab"]');
        expect(tabs[0].textContent).toContain('有维护者（2）');
        expect(tabs[1].textContent).toContain('无维护者（1）');
        expect(tabs[0].getAttribute('aria-selected')).toBe('true');
        const maintainers = page.querySelectorAll('details');
        expect(maintainers.length).toBe(2);
        expect(maintainers[0].textContent).toContain('Morgan');
        expect(maintainers[0].textContent).toContain('Group A');
        expect(maintainers[0].textContent).toContain('Group B');
        expect(maintainers[0].textContent).toContain('3 集超时');
        expect(maintainers[0].textContent).toContain('#2.5（2026-08-01）');
        expect(maintainers[0].textContent).toContain('阈值 2 天');
        expect(maintainers[1].textContent).toContain('unknown-uid');
        const panel = page.querySelector('[role="tabpanel"]');
        expect(panel.textContent).not.toContain('Unassigned');

        tabs[1].click();
        harness.detectChanges();
        expect(tabs[1].getAttribute('aria-selected')).toBe('true');
        expect(panel.textContent).toContain('System（无维护者）');
        expect(panel.textContent).not.toContain('Morgan');
        expect(panel.textContent).not.toContain('unknown-uid');
        expect(panel.querySelector('a').getAttribute('href')).toBe('/admin/bangumi/b');

        tabs[1].dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowLeft', bubbles: true}));
        harness.detectChanges();
        expect(document.activeElement).toBe(tabs[0]);
        expect(panel.textContent).toContain('Morgan');
        expect(panel.textContent).not.toContain('Unassigned');
    });

    it('cancels the previous type and keeps the latest global audit summaries visible during a provider retry', () => {
        clickButton('电视剧');
        expect(onAir.cancelled).toBeTrue();
        const real = http.expectOne(`${baseUrl}/dashboard/on-air?type=real`);
        real.flush({message: 'Provider unavailable'}, {status: 502, statusText: 'Bad Gateway'});
        overdue.flush({data: []});
        const params = audit.request.params;
        expect(params.has('bangumiId')).toBeFalse();
        expect(params.get('sort')).toBe('desc');
        expect(params.get('offset')).toBe('0');
        expect(params.get('limit')).toBe('10');
        expect(params.get('includeDetails')).toBe('false');
        audit.flush({data: [{
            id: 'log', timestamp: '2026-12-01T12:00:00Z', accountId: 'admin-id', actor: null,
            action: 'account.update', summary: 'Account updated',
        }], total: 500});
        harness.detectChanges();

        expect(page.querySelector('[role="alert"]').textContent).toContain('Provider unavailable');
        expect(page.textContent).not.toContain('暂无在播番组');
        expect(page.textContent).toContain('暂无超时番组');
        expect(page.textContent).toContain('更新账号');
        expect(page.querySelector('ui-pagination')).toBeNull();
        clickButton('重试');
        http.expectOne(`${baseUrl}/dashboard/on-air?type=real`).flush({data: []});
        harness.detectChanges();
        expect(page.textContent).toContain('暂无在播番组');
        expect(page.textContent).toContain('Account updated');
    });
});
