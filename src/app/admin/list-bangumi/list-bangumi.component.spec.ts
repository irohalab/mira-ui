import { EventEmitter } from '@angular/core';
import { of, Subject } from 'rxjs';
import { BangumiList } from '../../home/bangumi-list/bangumi-list.component';
import { BangumiListService } from '../../home/bangumi-list/bangumi-list.service';
import { ListBangumi } from './list-bangumi.component';
import { ListBangumiService } from './list-bangumi.service';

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
