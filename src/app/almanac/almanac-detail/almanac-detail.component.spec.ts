import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { DarkThemeService, LIGHT_THEME } from '@irohalab/deneb-ui';
import { AlmanacDetailComponent } from './almanac-detail.component';
import { AlmanacService } from '../almanac.service';
import { UserService } from '../../user-service';
import { User } from '../../entity/user';

describe('AlmanacDetailComponent', () => {
    let fixture: ComponentFixture<AlmanacDetailComponent>;
    let almanacServiceSpy: jasmine.SpyObj<AlmanacService>;

    function setupWithResponse(obs: any) {
        almanacServiceSpy = jasmine.createSpyObj('AlmanacService', ['getEntry']);
        almanacServiceSpy.getEntry.and.returnValue(obs);

        return TestBed.configureTestingModule({
            imports: [AlmanacDetailComponent],
            providers: [
                provideZoneChangeDetection(),
                provideRouter([]),
                {
                    provide: ActivatedRoute,
                    useValue: { paramMap: of(convertToParamMap({ slug: 'secret-doc' })) },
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

    it('renders NotFoundComponent when backend returns 404 for restricted or missing content', async () => {
        await setupWithResponse(throwError(() => ({ status: 404, message: 'Content not found' })));
        fixture = TestBed.createComponent(AlmanacDetailComponent);
        fixture.detectChanges();

        const el: HTMLElement = fixture.nativeElement;
        expect(fixture.componentInstance.notFound).toBeTrue();
        expect(el.querySelector('app-not-found')).not.toBeNull();
    });

    it('renders Markdown content when entry is accessible', async () => {
        await setupWithResponse(
            of({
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
            })
        );
        fixture = TestBed.createComponent(AlmanacDetailComponent);
        fixture.detectChanges();
        for (let i = 0; i < 40 && fixture.componentInstance.loading; i++) {
            await new Promise((resolve) => setTimeout(resolve, 25));
        }
        fixture.detectChanges();

        const el: HTMLElement = fixture.nativeElement;
        expect(fixture.componentInstance.notFound).toBeFalse();
        expect(el.querySelector('h1')?.textContent).toContain('Public Article');
        expect(el.querySelector('.almanac-markdown-body h2')?.textContent).toContain('Hello World');
    });
});
