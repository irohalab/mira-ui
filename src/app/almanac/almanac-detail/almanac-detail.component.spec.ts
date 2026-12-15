import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { ActivatedRoute, ParamMap, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { DarkThemeService, LIGHT_THEME } from '@irohalab/deneb-ui';
import { AlmanacDetailComponent } from './almanac-detail.component';
import { AlmanacService } from '../almanac.service';
import { UserService } from '../../user-service';
import { User } from '../../entity/user';
import { AlmanacEntryDetail } from '../../entity/almanac';
import { environment } from '../../../environments/environment';

describe('AlmanacDetailComponent', () => {
    let fixture: ComponentFixture<AlmanacDetailComponent>;
    let almanacServiceSpy: jasmine.SpyObj<AlmanacService>;
    let paramMap$: BehaviorSubject<ParamMap>;

    function makeEntry(overrides: Partial<AlmanacEntryDetail> = {}): AlmanacEntryDetail {
        return {
            id: 'id-1',
            slug: 'secret-doc',
            type: 'article',
            title: 'Public Article',
            content: '## Hello World',
            minRole: 'Public',
            bannerImageUrl: null,
            bangumiId: null,
            bangumi: null,
            sortOrder: 0,
            startTime: null,
            endTime: null,
            createdAt: '2026-12-15T00:00:00.000Z',
            updatedAt: '2026-12-15T00:00:00.000Z',
            ...overrides,
        };
    }

    function setupWithGetEntry(impl: (slug: string) => any, initialSlug = 'secret-doc') {
        paramMap$ = new BehaviorSubject<ParamMap>(convertToParamMap({ slug: initialSlug }));
        almanacServiceSpy = jasmine.createSpyObj('AlmanacService', ['getEntry']);
        almanacServiceSpy.getEntry.and.callFake(impl);

        return TestBed.configureTestingModule({
            imports: [AlmanacDetailComponent],
            providers: [
                provideZoneChangeDetection(),
                provideRouter([]),
                {
                    provide: ActivatedRoute,
                    useValue: { paramMap: paramMap$.asObservable() },
                },
                { provide: AlmanacService, useValue: almanacServiceSpy },
                {
                    provide: UserService,
                    useValue: {
                        userLoaded: new BehaviorSubject(true),
                        userInfo: new BehaviorSubject(new User(User.ID_INITIAL_USER, '', '', '', false)),
                    },
                },
                {
                    provide: DarkThemeService,
                    useValue: { themeChange: new BehaviorSubject(LIGHT_THEME) },
                },
            ],
        }).compileComponents();
    }

    async function waitForLoaded(compFixture: ComponentFixture<AlmanacDetailComponent>) {
        for (let i = 0; i < 40 && compFixture.componentInstance.loading; i++) {
            await new Promise((resolve) => setTimeout(resolve, 25));
        }
        compFixture.detectChanges();
    }

    it('renders NotFoundComponent when backend returns 404 for restricted or missing content', async () => {
        await setupWithGetEntry(() => throwError(() => ({ status: 404, message: 'Content not found' })));
        fixture = TestBed.createComponent(AlmanacDetailComponent);
        fixture.detectChanges();

        const el: HTMLElement = fixture.nativeElement;
        expect(fixture.componentInstance.notFound).toBeTrue();
        expect(el.querySelector('app-not-found')).not.toBeNull();
    });

    it('renders Markdown content and substitutes {{siteTitle}} when entry is accessible', async () => {
        await setupWithGetEntry(() =>
            of(
                makeEntry({
                    content: '## Hello {{siteTitle}}',
                })
            )
        );
        fixture = TestBed.createComponent(AlmanacDetailComponent);
        fixture.detectChanges();
        await waitForLoaded(fixture);

        const el: HTMLElement = fixture.nativeElement;
        expect(fixture.componentInstance.notFound).toBeFalse();
        expect(el.querySelector('h1')?.textContent).toContain('Public Article');
        expect(el.querySelector('.almanac-markdown-body h2')?.textContent).toContain(`Hello ${environment.siteTitle}`);
    });

    it('ignores stale out-of-order getEntry responses when slug changes', async () => {
        const first$ = new Subject<AlmanacEntryDetail>();
        const second$ = new Subject<AlmanacEntryDetail>();

        await setupWithGetEntry((slug) => (slug === 'first-slug' ? first$.asObservable() : second$.asObservable()), 'first-slug');
        fixture = TestBed.createComponent(AlmanacDetailComponent);
        fixture.detectChanges();

        // Navigate to second slug before first response arrives
        paramMap$.next(convertToParamMap({ slug: 'second-slug' }));
        fixture.detectChanges();

        // Newer slug responds first
        second$.next(makeEntry({ id: 'id-2', slug: 'second-slug', title: 'Second Title', content: 'Second Body' }));
        second$.complete();
        await waitForLoaded(fixture);

        // Stale response arrives late (should be ignored because subscription was cancelled and seq changed)
        first$.next(makeEntry({ id: 'id-1', slug: 'first-slug', title: 'First Title', content: 'First Body' }));
        first$.complete();
        await new Promise((resolve) => setTimeout(resolve, 30));
        fixture.detectChanges();

        const el: HTMLElement = fixture.nativeElement;
        expect(fixture.componentInstance.entry?.slug).toBe('second-slug');
        expect(el.querySelector('h1')?.textContent).toContain('Second Title');
        expect(el.querySelector('.almanac-markdown-body')?.textContent).toContain('Second Body');
    });
});
