import { EventEmitter, provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DarkThemeService, LIGHT_THEME, UIDialogRef } from '@irohalab/deneb-ui';
import { of, Subject } from 'rxjs';
import { BangumiList } from '../../home/bangumi-list/bangumi-list.component';
import { BangumiListService } from '../../home/bangumi-list/bangumi-list.service';
import { AdminService } from '../admin.service';
import { SearchBangumi } from '../search-bangumi';
import { ListBangumi } from './list-bangumi.component';
import { ListBangumiService } from './list-bangumi.service';

describe('Bangumi search preview', () => {
    it('keeps the slide viewport fixed when the preview takes focus and returns to search on Escape', () => {
        const close = jasmine.createSpy('close');
        TestBed.configureTestingModule({
            imports: [SearchBangumi],
            providers: [
                provideZoneChangeDetection(),
                {provide: AdminService, useValue: {}},
                {provide: UIDialogRef, useValue: {close}},
                {provide: DarkThemeService, useValue: {themeChange: of(LIGHT_THEME)}},
            ],
        });
        const fixture = TestBed.createComponent(SearchBangumi);
        fixture.detectChanges();
        const element: HTMLElement = fixture.nativeElement;
        const modal = element.querySelector<HTMLElement>('.search-bangumi-modal');
        const detail = element.querySelector<HTMLElement>('.result-detail');
        const search = element.querySelector<HTMLInputElement>('.search-bar input');
        search.value = 'Original search';
        search.focus();
        expect(detail.getBoundingClientRect().left).toBeCloseTo(modal.getBoundingClientRect().right, 0);
        fixture.componentInstance.viewDetail({itemId: 'provider-id', bgmId: 1, type: 'anime'});
        fixture.detectChanges();
        TestBed.tick();
        expect(document.activeElement).toBe(detail.querySelector('.back-button'));
        expect(modal.scrollLeft).toBe(0);

        detail.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
        fixture.detectChanges();

        expect(close).not.toHaveBeenCalled();
        expect(modal.scrollLeft).toBe(0);
        expect(element.querySelector('.search-list[inert]')).toBeNull();
        expect(element.querySelector<HTMLInputElement>('.search-bar input').value).toBe('Original search');
    });
});

describe('Bangumi keyword search relevance ordering', () => {
    it('BangumiList.searchBangumi requests orderBy=relevance', () => {
        const listCalls: any[] = [];
        const homeService = {
            childRouteChanges: new EventEmitter<any>(),
            listBangumi: (params: any) => {
                listCalls.push(params);
                return of({ data: [], total: 0 });
            }
        } as any;
        const darkThemeService = { themeChange: new Subject<string>() } as any;
        const home = { sidebarToggle: new Subject<string>() } as any;
        const activatedRoute = { params: new Subject<any>() } as any;
        const bangumiListService = new BangumiListService();
        const toastService = { makeText: () => ({ show: () => {} }) } as any;

        const component = new BangumiList(
            homeService,
            darkThemeService,
            home,
            activatedRoute,
            bangumiListService,
            toastService
        );
        component.name = '葬送的芙莉莲';
        component.searchBangumi();

        expect(listCalls.length).toBe(1);
        expect(listCalls[0]).toEqual({
            keyword: '葬送的芙莉莲',
            offset: 0,
            limit: 100,
            orderBy: 'relevance',
            sort: 'desc'
        });
        component.ngOnDestroy();
    });

    it('ListBangumi defaults keyword filter to relevance and preserves timeline orderBy when cleared', () => {
        const listCalls: any[] = [];
        const timelineCalls: any[] = [];
        const adminService = {
            listBangumi: (params: any) => {
                listCalls.push(params);
                return of({ data: [], total: 0 });
            },
            getTimeline: (params: any) => {
                timelineCalls.push(params);
                return of([]);
            }
        } as any;
        const listBangumiService = new ListBangumiService();
        const darkThemeService = { themeChange: new Subject<string>() } as any;
        const toastService = { makeText: () => ({ show: () => {} }) } as any;
        const titleService = { setTitle: () => {} } as any;

        const component = new ListBangumi(
            adminService,
            {} as any,
            {} as any,
            listBangumiService,
            darkThemeService,
            toastService,
            titleService
        );
        component.searchBox = { nativeElement: { value: '进击 巨人' } } as any;

        component.onFilterAction();
        expect(listCalls.length).toBe(1);
        expect(listCalls[0].orderBy).toBe('relevance');
        expect(listCalls[0].sort).toBe('desc');
        expect(listCalls[0].keyword).toBe('进击 巨人');

        // Switching order while searching updates searchOrderBy without mutating timeline orderBy
        component.onOrderChange('airDate', false);
        expect(listCalls.length).toBe(2);
        expect(listCalls[1].orderBy).toBe('airDate');
        expect(listBangumiService.orderBy).toBe('createTime');

        // Clearing search returns to timeline using the preserved timeline orderBy (never 'relevance')
        component.searchBox.nativeElement.value = '   ';
        component.onFilterAction();
        expect(timelineCalls.length).toBe(1);
        expect(timelineCalls[0].orderBy).toBe('createTime');
        component.ngOnDestroy();
    });
});
