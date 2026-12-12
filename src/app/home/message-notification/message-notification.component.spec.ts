import { EventEmitter } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UIPopover, UIToast } from '@irohalab/deneb-ui';
import { of, Subject } from 'rxjs';
import { Message } from '../../entity/Message';
import { MessageContentType } from '../../entity/MessageContentType';
import { ThreadType } from '../../entity/ThreadType';
import { MessageService } from '../message-center/message.service';
import { MessageNotificationComponent } from './message-notification.component';

describe('MessageNotificationComponent', () => {
    let component: MessageNotificationComponent;
    let fixture: ComponentFixture<MessageNotificationComponent>;
    let messageChange$: Subject<void>;
    let messageServiceSpy: jasmine.SpyObj<MessageService>;
    let popoverServiceSpy: jasmine.SpyObj<UIPopover>;

    beforeEach(async () => {
        messageChange$ = new Subject<void>();
        messageServiceSpy = jasmine.createSpyObj<MessageService>(
            'MessageService',
            ['listMessage', 'markAsRead'],
            {messageChange: messageChange$.asObservable()}
        );
        const msg = Object.assign(new Message(), {
            id: 'msg-1',
            threadType: ThreadType.Message,
            contentType: MessageContentType.Text,
            content: 'Alert',
            read: false,
            createdTime: '2026-12-12T00:00:00.000Z',
        });
        messageServiceSpy.listMessage.and.returnValue(of([msg]));
        messageServiceSpy.markAsRead.and.returnValue(of(undefined));

        popoverServiceSpy = jasmine.createSpyObj<UIPopover>('UIPopover', ['createPopover']);

        await TestBed.configureTestingModule({
            imports: [MessageNotificationComponent],
            providers: [
                {provide: MessageService, useValue: messageServiceSpy},
                {provide: UIPopover, useValue: popoverServiceSpy},
                {provide: UIToast, useValue: {makeText: () => ({show: jasmine.createSpy('show')})}},
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(MessageNotificationComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('loads 20 messages and marks messages read across repeated popover sessions', () => {
        expect(messageServiceSpy.listMessage).toHaveBeenCalledWith(20, 0);
        expect(component.unreadMessagesCount).toBe(1);

        const openAndEmitRead = (id: string) => {
            const afterClosed$ = new Subject<unknown>();
            const panelInstance = {
                anchorElement: undefined as HTMLElement | undefined,
                messageClick: new EventEmitter<string>(),
                updateMessages: jasmine.createSpy('updateMessages'),
            };
            popoverServiceSpy.createPopover.and.returnValue({
                componentInstance: panelInstance as never,
                afterClosed: () => afterClosed$.asObservable(),
                close: () => {
                    afterClosed$.next(null);
                    afterClosed$.complete();
                },
            } as never);

            (fixture.nativeElement.querySelector('.notification-button') as HTMLElement).click();
            expect(panelInstance.updateMessages).toHaveBeenCalled();
            panelInstance.messageClick.emit(id);
            afterClosed$.next(null);
            afterClosed$.complete();
        };

        openAndEmitRead('msg-1');
        openAndEmitRead('msg-2');

        expect(messageServiceSpy.markAsRead.calls.allArgs()).toEqual([[['msg-1']], [['msg-2']]]);
    });
});
