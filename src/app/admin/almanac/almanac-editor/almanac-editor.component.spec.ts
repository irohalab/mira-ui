import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { DarkThemeService, LIGHT_THEME, SRC_GENERATOR_SERVICE, UIToast } from '@irohalab/deneb-ui';
import { AdminAlmanacEditorComponent } from './almanac-editor.component';
import { AlmanacAdminService } from '../almanac-admin.service';
import { AdminService } from '../../admin.service';
import { UserService } from '../../../user-service';
import { User } from '../../../entity/user';
import { NavigationService } from '../../../navigation.service';
import { MultiFormatGenerateSrcService } from '../../../MultiFormatGenerateSrcService';

describe('AdminAlmanacEditorComponent', () => {
    let fixture: ComponentFixture<AdminAlmanacEditorComponent>;
    let component: AdminAlmanacEditorComponent;
    let paramMap$: BehaviorSubject<ParamMap>;
    let userInfo$: BehaviorSubject<User>;
    let almanacAdminServiceSpy: jasmine.SpyObj<AlmanacAdminService>;
    let adminServiceSpy: jasmine.SpyObj<AdminService>;
    let router: Router;
    let toastShowSpy: jasmine.Spy;

    beforeEach(async () => {
        paramMap$ = new BehaviorSubject<ParamMap>(convertToParamMap({}));
        userInfo$ = new BehaviorSubject<User>(new User('admin-1', 'Admin', User.ADMIN_ROLE, 'admin@example.com', true));
        almanacAdminServiceSpy = jasmine.createSpyObj('AlmanacAdminService', [
            'getEntry',
            'createEntry',
            'updateEntry',
            'uploadImage',
        ]);
        almanacAdminServiceSpy.createEntry.and.returnValue(of({} as any));
        almanacAdminServiceSpy.updateEntry.and.returnValue(of({} as any));

        adminServiceSpy = jasmine.createSpyObj('AdminService', ['listBangumi', 'getBangumi']);
        adminServiceSpy.listBangumi.and.returnValue(of({ data: [], total: 0 } as any));
        toastShowSpy = jasmine.createSpy('show');

        await TestBed.configureTestingModule({
            imports: [AdminAlmanacEditorComponent],
            providers: [
                provideZoneChangeDetection(),
                provideRouter([]),
                {
                    provide: ActivatedRoute,
                    useValue: {
                        paramMap: paramMap$.asObservable(),
                        snapshot: {
                            paramMap: convertToParamMap({}),
                            queryParamMap: convertToParamMap({}),
                        },
                    },
                },
                { provide: AlmanacAdminService, useValue: almanacAdminServiceSpy },
                { provide: AdminService, useValue: adminServiceSpy },
                { provide: UserService, useValue: { userInfo: userInfo$ } },
                { provide: DarkThemeService, useValue: { themeChange: new BehaviorSubject(LIGHT_THEME) } },
                { provide: UIToast, useValue: { makeText: () => ({ show: toastShowSpy }) } },
                { provide: NavigationService, useValue: { goBack: () => {} } },
                { provide: SRC_GENERATOR_SERVICE, useClass: MultiFormatGenerateSrcService },
            ],
        }).compileComponents();

        router = TestBed.inject(Router);
        spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

        fixture = TestBed.createComponent(AdminAlmanacEditorComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('clears hidden startTime and endTime when saving a non-showcase article', () => {
        component.type = 'article';
        component.title = 'Technical Article';
        component.content = 'Article body';
        // Even with invalid/reversed hidden showcase dates, article should ignore and null them
        component.startTimeLocal = '2026-12-20T12:00';
        component.endTimeLocal = '2026-12-10T12:00';

        component.save();

        expect(almanacAdminServiceSpy.createEntry).toHaveBeenCalledTimes(1);
        const payload = almanacAdminServiceSpy.createEntry.calls.mostRecent().args[0];
        expect(payload.startTime).toBeNull();
        expect(payload.endTime).toBeNull();
    });

    it('falls back to selectedBangumi.nameCn when title is blank on bangumi_recommend', () => {
        component.type = 'bangumi_recommend';
        component.bangumiId = 'bgm-1';
        component.selectedBangumi = { id: 'bgm-1', name: 'Frieren', nameCn: '葬送的芙莉莲' } as any;
        component.title = '   ';
        component.content = '值得一看';

        component.save();

        expect(almanacAdminServiceSpy.createEntry).toHaveBeenCalledTimes(1);
        const payload = almanacAdminServiceSpy.createEntry.calls.mostRecent().args[0];
        expect(payload.title).toBe('葬送的芙莉莲');
    });

    it('includes SuperAdmin in availableMinRoles for Admin in read-only mode', () => {
        component.currentUserRole = User.ADMIN_ROLE;
        component.minRole = 'SuperAdmin';
        component.canEdit = true;
        expect(component.availableMinRoles).not.toContain('SuperAdmin');

        component.canEdit = false;
        expect(component.availableMinRoles).toContain('SuperAdmin');
    });

    it('pressing Enter on bangumiKeyword calls searchBangumi without submitting save()', () => {
        component.type = 'bangumi_recommend';
        component.bangumiKeyword = '芙莉莲';
        fixture.detectChanges();

        const searchSpy = spyOn(component, 'searchBangumi').and.callThrough();
        const saveSpy = spyOn(component, 'save');

        const input: HTMLInputElement | null = fixture.nativeElement.querySelector('input[name="bangumiKeyword"]');
        expect(input).not.toBeNull();

        const keydownEvent = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        input!.dispatchEvent(keydownEvent);
        fixture.detectChanges();

        expect(keydownEvent.defaultPrevented).toBeTrue();
        expect(searchSpy).toHaveBeenCalledTimes(1);
        expect(saveSpy).not.toHaveBeenCalled();
    });
});
