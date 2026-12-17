import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { MessageService } from '../message-center/message.service';
import { EMPTY, fromEvent as observableFromEvent, Subscription } from 'rxjs';
import { Message } from '../../entity/Message';
import { UIPopover, UIPopoverRef, UIToast, UIToastComponent, UIToastRef } from '@irohalab/deneb-ui';
import { finalize, mergeMap, switchMap } from 'rxjs/operators';
import { NotificationListPanelComponent } from './notification-list-panel/notification-list-panel.component';
import { NgClass } from '@angular/common';

const NOTIFICATION_PAGE_SIZE = 20;

@Component({
    selector: 'app-message-notification',
    templateUrl: './message-notification.component.html',
    styleUrl: './message-notification.component.less',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass]
})
export class MessageNotificationComponent implements OnInit, OnDestroy, AfterViewInit {
    private subscription = new Subscription();
    private activePopoverRef: UIPopoverRef<NotificationListPanelComponent> | null = null;
    private toastRef: UIToastRef<UIToastComponent>;

    messageList: Message[] = [];

    get unreadMessagesCount(): number {
        return this.messageList.filter(msg => !msg.read).length;
    }

    @ViewChild('notificationButton') private notificationButton: ElementRef;

    constructor(private messageService: MessageService,
                private popoverService: UIPopover,
                toastService: UIToast) {
        this.toastRef = toastService.makeText();
    }

    ngAfterViewInit(): void {
        const notificationButtonElement = this.notificationButton.nativeElement;
        this.subscription.add(
            observableFromEvent(notificationButtonElement, 'click')
                .pipe(switchMap(() => {
                    if (this.activePopoverRef) {
                        this.activePopoverRef.close(null);
                        return EMPTY;
                    }
                    const popoverRef = this.popoverService.createPopover(notificationButtonElement, NotificationListPanelComponent, 'bottom-end');
                    this.activePopoverRef = popoverRef;
                    popoverRef.componentInstance.anchorElement = notificationButtonElement;
                    popoverRef.componentInstance.updateMessages(this.messageList);

                    const panelSub = popoverRef.componentInstance.messageClick
                        .pipe(mergeMap((messageId: string) => {
                            return this.messageService.markAsRead([messageId]);
                        }))
                        .subscribe({
                            error: (error) => {
                                this.toastRef.show(error.message);
                            }
                        });

                    return popoverRef.afterClosed().pipe(
                        finalize(() => {
                            panelSub.unsubscribe();
                            if (this.activePopoverRef === popoverRef) {
                                this.activePopoverRef = null;
                            }
                        })
                    );
                }))
                .subscribe({
                    error: err => {
                        this.toastRef.show(err.message);
                    }
                })
        );
    }

    ngOnInit() {
        this.subscription.add(
            this.messageService.listMessage(NOTIFICATION_PAGE_SIZE, 0)
                .subscribe((messages: Message[]) => {
                    this.messageList = messages;
                    this.activePopoverRef?.componentInstance?.updateMessages(messages);
                })
        );
        this.subscription.add(
            this.messageService.messageChange
                .pipe(switchMap(() => this.messageService.listMessage(NOTIFICATION_PAGE_SIZE, 0)))
                .subscribe((messages: Message[]) => {
                    this.messageList = messages;
                    this.activePopoverRef?.componentInstance?.updateMessages(messages);
                })
        );
    }

    ngOnDestroy() {
        this.activePopoverRef?.close(null);
        this.activePopoverRef = null;
        this.subscription.unsubscribe();
    }
}
