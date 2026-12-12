import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { DARK_THEME, DarkThemeService, UIToast } from '@irohalab/deneb-ui';
import { BehaviorSubject, of } from 'rxjs';
import { Message } from '../../entity/Message';
import { MessageContentType } from '../../entity/MessageContentType';
import { ThreadType } from '../../entity/ThreadType';
import { MessageCenterComponent } from './message-center.component';
import { MessageService } from './message.service';

function makeMessage(overrides: Partial<Message>): Message {
    return Object.assign(new Message(), {
        id: 'm-1',
        threadType: ThreadType.Message,
        contentType: MessageContentType.Html,
        content: '<p>Default body</p>',
        read: false,
        createdTime: '2026-12-12T08:00:00.000Z',
        ...overrides,
    });
}

describe('MessageCenterComponent', () => {
    let component: MessageCenterComponent;
    let fixture: ComponentFixture<MessageCenterComponent>;
    let queryParams$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
    let messageServiceSpy: jasmine.SpyObj<MessageService>;

    beforeEach(async () => {
        queryParams$ = new BehaviorSubject(convertToParamMap({id: 'm-2'}));
        messageServiceSpy = jasmine.createSpyObj<MessageService>('MessageService', [
            'listMessage',
            'listSentMessages',
            'markAsRead',
            'deleteMessages',
        ]);
        messageServiceSpy.listMessage.and.returnValue(of([
            makeMessage({
                id: 'm-1',
                threadTitle: 'First Notification',
                abstract: 'First abstract',
                content: '<p>First full content</p>',
                read: true,
            }),
            makeMessage({
                id: 'm-2',
                threadTitle: 'Download Status Alert',
                abstract: '3 bangumi have episodes behind schedule (5 episodes).',
                content: '<p>Targeted full alert details</p>',
                read: false,
            }),
        ]));
        messageServiceSpy.listSentMessages.and.returnValue(of([]));
        messageServiceSpy.markAsRead.and.returnValue(of(undefined));
        messageServiceSpy.deleteMessages.and.returnValue(of(undefined));

        await TestBed.configureTestingModule({
            imports: [MessageCenterComponent],
            providers: [
                provideRouter([]),
                {provide: MessageService, useValue: messageServiceSpy},
                {provide: DarkThemeService, useValue: {themeChange: of(DARK_THEME)}},
                {provide: UIToast, useValue: {makeText: () => ({show: jasmine.createSpy('show')})}},
                {provide: ActivatedRoute, useValue: {queryParamMap: queryParams$.asObservable()}},
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(MessageCenterComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('selects the message matching the id query param and marks it read', () => {
        expect(component.selectedMessage?.id).toBe('m-2');
        expect(messageServiceSpy.markAsRead).toHaveBeenCalledOnceWith(['m-2']);

        const listItems = Array.from(fixture.nativeElement.querySelectorAll('.message-list .item')) as HTMLElement[];
        expect(listItems.length).toBe(2);
        expect(listItems[1].classList.contains('active')).toBeTrue();
        expect(listItems[1].querySelector('.message-title')?.textContent?.trim()).toBe('Download Status Alert');
        expect(listItems[1].querySelector('.message-snip')?.textContent?.trim()).toBe('3 bangumi have episodes behind schedule (5 episodes).');
        expect(fixture.nativeElement.querySelector('.message-detail .message-content')?.textContent?.trim()).toBe('Targeted full alert details');
    });
});
