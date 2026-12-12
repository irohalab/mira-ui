import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { DARK_THEME, DarkThemeService, UIPopoverRef } from '@irohalab/deneb-ui';
import { of } from 'rxjs';
import { Message } from '../../../entity/Message';
import { MessageContentType } from '../../../entity/MessageContentType';
import { ThreadType } from '../../../entity/ThreadType';
import { NotificationListPanelComponent } from './notification-list-panel.component';

function buildMessage(overrides: Partial<Message>): Message {
    return Object.assign(new Message(), {
        id: 'msg-1',
        threadType: ThreadType.Message,
        contentType: MessageContentType.Html,
        content: '<p>Short body</p>',
        read: false,
        createdTime: '2026-12-12T10:30:00.000Z',
        ...overrides,
    });
}

describe('NotificationListPanelComponent', () => {
    let component: NotificationListPanelComponent;
    let fixture: ComponentFixture<NotificationListPanelComponent>;
    let popoverRef: jasmine.SpyObj<UIPopoverRef<NotificationListPanelComponent>>;
    let router: Router;
    let anchor: HTMLButtonElement;

    beforeEach(async () => {
        popoverRef = jasmine.createSpyObj('UIPopoverRef', ['close', 'updatePosition']);
        await TestBed.configureTestingModule({
            imports: [NotificationListPanelComponent],
            providers: [
                provideRouter([]),
                {provide: UIPopoverRef, useValue: popoverRef},
                {provide: DarkThemeService, useValue: {themeChange: of(DARK_THEME)}},
            ]
        }).compileComponents();

        router = TestBed.inject(Router);
        fixture = TestBed.createComponent(NotificationListPanelComponent);
        component = fixture.componentInstance;
        anchor = document.createElement('button');
        document.body.appendChild(anchor);
        component.anchorElement = anchor;
    });

    afterEach(() => {
        anchor.remove();
    });

    it('renders title and abstract in stage 1 including legacy download status alert fallback', () => {
        const explicitMsg = buildMessage({
            id: 'msg-explicit',
            threadTitle: 'Download Status Alert',
            abstract: '2 bangumi have episodes behind schedule (4 episodes).',
            content: '<p>Full HTML content that should not appear in stage 1</p>',
        });
        const legacyOosHtml = `
            <tr><td class="content">
              <p>Hello Admin,</p>
              <p>We inform you because you are the maintainer of the following resource group which has some episodes resources updating behind schedule.</p>
              <li><a href="${window.location.origin}/admin/bangumi/b1">Bangumi One</a><table><tbody><tr><td># 1</td><td>2026-01-01</td></tr></tbody></table></li>
              <li><a href="${window.location.origin}/admin/bangumi/b2">Bangumi Two</a><table><tbody><tr><td># 2</td><td>2026-01-02</td></tr><tr><td># 3</td><td>2026-01-09</td></tr></tbody></table></li>
            </td></tr>`;
        const legacyMsg = buildMessage({
            id: 'msg-legacy',
            content: legacyOosHtml,
        });

        component.updateMessages([explicitMsg, legacyMsg]);
        fixture.detectChanges();

        const items = Array.from(fixture.nativeElement.querySelectorAll('.notification-item')) as HTMLElement[];
        expect(items.length).toBe(2);
        expect(items[0].querySelector('.message-title')?.textContent?.trim()).toBe('Download Status Alert');
        expect(items[0].querySelector('.message-abstract')?.textContent?.trim()).toBe('2 bangumi have episodes behind schedule (4 episodes).');
        expect(items[0].textContent).not.toContain('Full HTML content that should not appear in stage 1');

        expect(items[1].querySelector('.message-title')?.textContent?.trim()).toBe('Download Status Alert');
        expect(items[1].querySelector('.message-abstract')?.textContent?.trim()).toBe('2 bangumi have episodes behind schedule (3 episodes).');
    });

    it('transitions to stage 2 on message click, truncates tall content with Show more, and returns to stage 1 on Back', fakeAsync(() => {
        const rows = Array.from({length: 30}, (_, idx) => `<tr><td># ${idx + 1}</td><td>2026-01-${String((idx % 28) + 1).padStart(2, '0')}</td></tr>`).join('');
        const tallMsg = buildMessage({
            id: 'msg-tall',
            threadTitle: 'Download Status Alert',
            abstract: '1 bangumi has episodes behind schedule (30 episodes).',
            content: `<div><p>Detailed alert list</p><table><thead><tr><th>ep</th><th>date</th></tr></thead><tbody>${rows}</tbody></table></div>`,
            read: false,
        });
        const clickSpy = spyOn(component.messageClick, 'emit');

        component.updateMessages([tallMsg]);
        fixture.detectChanges();

        const dropdownEl = fixture.nativeElement.querySelector('.message-notification-list-dropdown') as HTMLElement;
        const stageOneHeight = dropdownEl.getBoundingClientRect().height;
        expect(stageOneHeight).toBeGreaterThan(0);

        const firstItem = fixture.nativeElement.querySelector('.notification-item') as HTMLElement;
        firstItem.click();
        fixture.detectChanges();
        tick(10);
        fixture.detectChanges();

        expect(dropdownEl.getBoundingClientRect().height).toBe(stageOneHeight);
        expect(component.selectedMessage?.id).toBe('msg-tall');
        expect(tallMsg.read).toBeTrue();
        expect(clickSpy).toHaveBeenCalledOnceWith('msg-tall');
        expect(popoverRef.close).not.toHaveBeenCalled();

        const centerLink = fixture.nativeElement.querySelector('.message-center-link') as HTMLAnchorElement;
        expect(centerLink.getAttribute('href')).toBe('/message?id=msg-tall');

        const detailContent = fixture.nativeElement.querySelector('.detail-content') as HTMLElement;
        expect(detailContent.classList.contains('truncated-height')).toBeTrue();

        const showMoreBtn = fixture.nativeElement.querySelector('.show-more-button') as HTMLButtonElement;
        expect(showMoreBtn).toBeTruthy();

        showMoreBtn.click();
        fixture.detectChanges();
        tick(10);

        expect(dropdownEl.getBoundingClientRect().height).toBe(stageOneHeight);
        expect(component.showFullMessage).toBeTrue();
        expect(detailContent.classList.contains('truncated-height')).toBeFalse();
        expect(fixture.nativeElement.querySelector('.show-more-button')).toBeNull();
        expect(popoverRef.close).not.toHaveBeenCalled();

        const backBtn = fixture.nativeElement.querySelector('.back-button') as HTMLButtonElement;
        backBtn.click();
        fixture.detectChanges();
        tick(10);

        expect(component.selectedMessage).toBeNull();
        expect(fixture.nativeElement.querySelectorAll('.notification-item').length).toBe(1);
        expect(popoverRef.close).not.toHaveBeenCalled();
    }));

    it('navigates internal links via Router in stage 2 and closes the popover while leaving external links alone', fakeAsync(() => {
        const navSpy = spyOn(router, 'navigateByUrl').and.returnValue(Promise.resolve(true));
        const internalHref = `${window.location.origin}/admin/bangumi/bgm-42?tab=rg`;
        const externalHref = 'https://bgm.tv/subject/42';
        const msg = buildMessage({
            id: 'msg-links',
            threadTitle: 'Download Status Alert',
            abstract: '1 bangumi has episodes behind schedule.',
            content: `
                <p><a href="${internalHref}" target="_blank">Bangumi 42</a></p>
                <p><a href="${externalHref}">External Subject</a></p>
            `,
            read: true,
        });

        component.updateMessages([msg]);
        fixture.detectChanges();

        (fixture.nativeElement.querySelector('.notification-item') as HTMLElement).click();
        fixture.detectChanges();
        tick(10);

        const anchors = Array.from(fixture.nativeElement.querySelectorAll('.detail-content a')) as HTMLAnchorElement[];
        expect(anchors.length).toBe(2);
        const [internalAnchor, externalAnchor] = anchors;

        let externalHandledByComponent = false;
        const stopKarmaNavigation = (ev: Event) => {
            externalHandledByComponent = ev.defaultPrevented;
            ev.preventDefault();
        };
        document.body.addEventListener('click', stopKarmaNavigation);
        try {
            externalAnchor.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true, button: 0}));
        } finally {
            document.body.removeEventListener('click', stopKarmaNavigation);
        }
        expect(externalHandledByComponent).toBeFalse();
        expect(navSpy).not.toHaveBeenCalled();

        const intEvent = new MouseEvent('click', {bubbles: true, cancelable: true, button: 0});
        internalAnchor.dispatchEvent(intEvent);

        expect(intEvent.defaultPrevented).toBeTrue();
        expect(popoverRef.close).toHaveBeenCalledWith(null);
        expect(navSpy).toHaveBeenCalledOnceWith('/admin/bangumi/bgm-42?tab=rg');
    }));

    it('closes on outside click but ignores clicks on anchorElement', () => {
        component.updateMessages([]);
        fixture.detectChanges();

        anchor.click();
        expect(popoverRef.close).not.toHaveBeenCalled();

        document.body.click();
        expect(popoverRef.close).toHaveBeenCalledTimes(1);
    });
});
