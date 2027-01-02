import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { DarkThemeService, LIGHT_THEME, SRC_GENERATOR_SERVICE, UIToast } from '@irohalab/deneb-ui';
import { DefaultComponent } from './default.component';
import { HomeService } from '../home.service';
import { AlmanacService } from '../../almanac/almanac.service';
import { PersistStorage, UserService } from '../../user-service';
import { Bangumi } from '../../entity/bangumi';
import { User } from '../../entity/user';
import { AlmanacHomeResponse } from '../../entity/almanac';
import { MultiFormatGenerateSrcService } from '../../MultiFormatGenerateSrcService';

describe('DefaultComponent (Almanac home showcase)', () => {
    let fixture: ComponentFixture<DefaultComponent>;
    let component: DefaultComponent;
    let userLoaded$: BehaviorSubject<boolean>;
    let userInfo$: BehaviorSubject<User>;
    let almanacServiceSpy: jasmine.SpyObj<AlmanacService>;
    let toastShowSpy: jasmine.Spy;

    const sampleHome: AlmanacHomeResponse = {
        textBanners: [
            { id: 't1', slug: 'notice-1', type: 'text_banner', title: 'Notice One', sortOrder: 0, updatedAt: '2026-12-15T00:00:00.000Z' },
            { id: 't2', slug: 'notice-2', type: 'text_banner', title: 'Notice Two', sortOrder: 1, updatedAt: '2026-12-15T00:00:00.000Z' },
        ],
        imageBanner: {
            id: 'i1',
            slug: 'winter-event',
            type: 'image_banner',
            title: 'Winter Event',
            bannerImageUrl: 'https://example.com/banner.webp',
            sortOrder: 0,
            updatedAt: '2026-12-15T00:00:00.000Z',
        },
        bangumiRecommends: [
            {
                id: 'r1',
                slug: 'rec-frieren',
                type: 'bangumi_recommend',
                title: '葬送的芙莉莲',
                content: '非常优秀的奇幻作品',
                bangumiId: 'bgm-1',
                bangumi: {
                    id: 'bgm-1',
                    name: 'Frieren',
                    nameCn: '葬送的芙莉莲',
                    coverImage: { url: 'https://example.com/cover.jpg', width: 600, height: 850, dominantColor: '#222' },
                } as any,
                sortOrder: 0,
                updatedAt: '2026-12-15T00:00:00.000Z',
            },
        ],
    };

    beforeEach(async () => {
        userLoaded$ = new BehaviorSubject<boolean>(true);
        userInfo$ = new BehaviorSubject<User>(new User(User.ID_INITIAL_USER, '', '', '', false));
        almanacServiceSpy = jasmine.createSpyObj('AlmanacService', ['getHomeShowcase', 'dismissEntry']);
        almanacServiceSpy.getHomeShowcase.and.returnValue(of(sampleHome));
        almanacServiceSpy.dismissEntry.and.returnValue(of(undefined));
        toastShowSpy = jasmine.createSpy('show');

        await TestBed.configureTestingModule({
            imports: [DefaultComponent],
            providers: [
                provideZoneChangeDetection(),
                provideRouter([]),
                {
                    provide: HomeService,
                    useValue: { onAir: () => of([]) },
                },
                { provide: AlmanacService, useValue: almanacServiceSpy },
                {
                    provide: PersistStorage,
                    useValue: { getItem: (_k: string, d: string) => d, setItem: () => {} },
                },
                {
                    provide: DarkThemeService,
                    useValue: { themeChange: new BehaviorSubject(LIGHT_THEME) },
                },
                {
                    provide: UserService,
                    useValue: { userLoaded: userLoaded$, userInfo: userInfo$ },
                },
                {
                    provide: UIToast,
                    useValue: { makeText: () => ({ show: toastShowSpy }) },
                },
                {
                    provide: SRC_GENERATOR_SERVICE,
                    useClass: MultiFormatGenerateSrcService,
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(DefaultComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('uses the original on-air title when the Chinese name is missing or empty', () => {
        const {coverImage} = sampleHome.bangumiRecommends[0].bangumi;
        component.onAirBangumi = [
            Object.assign(new Bangumi(), {id: 'missing', name: 'First', coverImage}),
            Object.assign(new Bangumi(), {id: 'empty', name: 'Second', nameCn: '', coverImage}),
            Object.assign(new Bangumi(), {id: 'translated', name: 'Third', nameCn: '第三部', coverImage}),
        ];
        fixture.detectChanges();

        const el: HTMLElement = fixture.nativeElement;
        const titles = el.querySelectorAll('.bangumi-card .content');
        expect(Array.from(titles, title => title.textContent.trim())).toEqual(['First', 'Second', '第三部']);
    });

    it('hides dismiss buttons for anonymous users and renders banners with internal links', () => {
        const el: HTMLElement = fixture.nativeElement;
        expect(component.isLoggedIn).toBeFalse();
        expect(el.querySelectorAll('.almanac-text-banner').length).toBe(2);
        expect(el.querySelectorAll('.banner-dismiss-btn, .image-banner-dismiss-btn, .recommend-dismiss-btn').length).toBe(0);

        const bannerLink = el.querySelector('.almanac-text-banner .banner-link') as HTMLAnchorElement;
        expect(bannerLink.getAttribute('href')).toBe('/almanac/notice-1');
        expect(el.querySelector('.recommend-text')?.textContent).toContain('非常优秀的奇幻作品');
    });

    it('shows dismiss buttons for logged-in users and persists dismissals via API', () => {
        userInfo$.next(new User('user-1', 'Alice', User.INVITED_ROLE, 'a@example.com', true));
        fixture.detectChanges();

        const el: HTMLElement = fixture.nativeElement;
        expect(component.isLoggedIn).toBeTrue();
        const dismissButtons = el.querySelectorAll('.banner-dismiss-btn');
        expect(dismissButtons.length).toBe(2);

        (dismissButtons[0] as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(almanacServiceSpy.dismissEntry).toHaveBeenCalledWith('t1');
        expect(component.textBanners.map((b) => b.id)).toEqual(['t2']);
    });

    it('restores dismissed banner when API fails', () => {
        userInfo$.next(new User('user-1', 'Alice', User.INVITED_ROLE, 'a@example.com', true));
        fixture.detectChanges();
        almanacServiceSpy.dismissEntry.and.returnValue(throwError(() => new Error('network')));

        component.dismissImageBanner(new Event('click'));
        expect(component.imageBanner?.id).toBe('i1');
        expect(toastShowSpy).toHaveBeenCalled();
    });

    it('renders bangumi_recommend without crashing when coverImage or bangumi is null', () => {
        component.bangumiRecommends = [
            {
                id: 'r-no-cover',
                slug: 'rec-no-cover',
                type: 'bangumi_recommend',
                title: '无封面番组',
                content: '简介内容',
                bangumiId: 'bgm-2',
                bangumi: {
                    id: 'bgm-2',
                    name: 'No Cover',
                    nameCn: '无封面番组',
                    coverImage: null,
                } as any,
                sortOrder: 0,
                updatedAt: '2026-12-15T00:00:00.000Z',
            },
            {
                id: 'r-no-bgm',
                slug: 'rec-no-bgm',
                type: 'bangumi_recommend',
                title: '缺失番组数据',
                content: '依然可以展示',
                bangumiId: 'bgm-3',
                bangumi: null as any,
                sortOrder: 1,
                updatedAt: '2026-12-15T00:00:00.000Z',
            },
        ];

        expect(() => fixture.detectChanges()).not.toThrow();
        const el: HTMLElement = fixture.nativeElement;
        expect(el.querySelectorAll('.recommend-card').length).toBe(2);
        expect(el.querySelectorAll('.recommend-cover').length).toBe(0);
    });

    it('only restores the failed item on concurrent dismissals without resurrecting a succeeded dismissal', () => {
        userInfo$.next(new User('user-1', 'Alice', User.INVITED_ROLE, 'a@example.com', true));
        fixture.detectChanges();

        const first$ = new Subject<void>();
        const second$ = new Subject<void>();
        almanacServiceSpy.dismissEntry.and.callFake((id: string) =>
            id === 't1' ? first$.asObservable() : second$.asObservable()
        );

        const [b1, b2] = component.textBanners;
        component.dismissTextBanner(b1, new Event('click'));
        component.dismissTextBanner(b2, new Event('click'));
        expect(component.textBanners.length).toBe(0);

        // First succeeds, second fails
        first$.next();
        first$.complete();
        second$.error(new Error('network'));

        expect(component.textBanners.map((b) => b.id)).toEqual(['t2']);
        expect(toastShowSpy).toHaveBeenCalled();
    });
});
