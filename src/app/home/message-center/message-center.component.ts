import { Component, HostBinding, OnDestroy, OnInit, Optional, ChangeDetectionStrategy } from '@angular/core';
import { MessageService } from './message.service';
import { BehaviorSubject, Subscription } from 'rxjs';
import { Message } from '../../entity/Message';
import { switchMap } from 'rxjs/operators';
import { DARK_THEME, DarkThemeService, UIToast, UIToastComponent, UIToastRef } from '@irohalab/deneb-ui';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageContentPipe } from '../../pipes/message-content.pipe';
import { closest } from '../../../helpers/dom';

@Component({
    selector: 'app-message-center',
    templateUrl: './message-center.component.html',
    styleUrl: './message-center.component.less',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass, FormsModule, MessageContentPipe]
})
export class MessageCenterComponent implements OnInit, OnDestroy {
    private subscription = new Subscription();
    private refreshSub = new BehaviorSubject<boolean>(true);
    private toastRef!: UIToastRef<UIToastComponent>;
    private requestedMessageId: string | null = null;

    tabSelect: 'Inbox' | 'Sent' = 'Inbox';

    messageList: Message[] = [];
    sentMessageList: Message[] = [];

    indeterminateAllChecked: boolean =  false;
    isAllChecked: boolean = false;
    checkDict: { [msgId: string]: boolean } = {};

    selectedMessage!: Message;

    @HostBinding('class.dark-theme')
    isDarkTheme: boolean = false;

    constructor(private messageService: MessageService,
                private darkThemeService: DarkThemeService,
                toastService: UIToast,
                @Optional() private route: ActivatedRoute | null,
                @Optional() private router: Router | null) {
        this.toastRef = toastService.makeText();
    }

    ngOnInit() {
        this.subscription.add(
            this.darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
        if (this.route?.queryParamMap) {
            this.subscription.add(
                this.route.queryParamMap.subscribe(params => {
                    const id = params.get('id');
                    if (id) {
                        this.requestedMessageId = id;
                        this.applyRequestedSelection();
                    }
                })
            );
        }
        this.subscription.add(
            this.refreshSub
                .pipe(switchMap(() => {
                    return this.messageService.listMessage(20, 0);
                }))
                .subscribe((messages: Message[]) => {
                    this.messageList = messages;
                    for (const message of messages) {
                        this.checkDict[message.id] = this.checkDict[message.id] ?? false;
                    }
                    this.syncSelectionAfterLoad('Inbox');
                })
        );

        this.subscription.add(
            this.refreshSub
                .pipe(switchMap(() => {
                    return this.messageService.listSentMessages(20, 0);
                }))
                .subscribe((messages: Message[]) => {
                    this.sentMessageList = messages;
                    for (const message of messages) {
                        this.checkDict[message.id] = this.checkDict[message.id] ?? false;
                    }
                    this.syncSelectionAfterLoad('Sent');
                })
        );
    }

    ngOnDestroy() {
        this.subscription.unsubscribe();
    }

    changeTab(tab: 'Inbox' | 'Sent') {
        this.tabSelect = tab;
        this.selectedMessage = this.currentMessageList[0];
        this.onMessageChecked();
    }

    get currentMessageList(): Message[] {
        return this.tabSelect === 'Sent' ? this.sentMessageList : this.messageList;
    }

    markAsRead(selectedMessage: boolean) {
        let messageIdList: string[];
        if (selectedMessage) {
            messageIdList = [this.selectedMessage.id];
        } else {
            messageIdList = this.currentMessageList
                .map(message => message.id)
                .filter(msgId => this.checkDict[msgId]);
        }
        this.subscription.add(
            this.messageService.markAsRead(messageIdList)
                .subscribe({
                    next: () => {
                        this.refreshSub.next(true);
                    },
                    error: (error) => {
                        this.toastRef.show(error.message);
                    }
                })
        );
    }

    deleteMessages(selectedMessage: boolean) {
        let messageIdList: string[];
        if (selectedMessage) {
            messageIdList = [this.selectedMessage.id];
        } else {
            messageIdList = this.currentMessageList
                .map(message => message.id)
                .filter(msgId => this.checkDict[msgId]);
        }

        this.subscription.add(
            this.messageService.deleteMessages(messageIdList)
                .subscribe({
                    next: () => {
                        for (const id of messageIdList) {
                            delete this.checkDict[id];
                        }
                        this.refreshSub.next(true);
                    },
                    error: (error) => {
                        this.toastRef.show(error.message);
                    }
                })
        );
    }

    onMessageChecked() {
        const checkList = this.currentMessageList.map(message => this.checkDict[message.id]);
        if (checkList.length > 0 && checkList.every(checked => checked)) {
            this.isAllChecked = true;
            this.indeterminateAllChecked = false;
        } else if (checkList.every(checked => !checked)) {
            this.isAllChecked = false;
            this.indeterminateAllChecked = false;
        } else {
            this.indeterminateAllChecked = true;
        }
    }

    toggleAllChecked() {
        this.indeterminateAllChecked = false;
        this.currentMessageList
            .forEach(message => {
                this.checkDict[message.id] = this.isAllChecked;
            });
    }

    onMessageSelect(event: Event, message: Message) {
        const target = event.target as HTMLElement;
        if (target.tagName === 'INPUT') {
            return;
        }
        this.selectedMessage = message;
        this.markSingleInboxMessageReadIfNeeded(message);
    }

    onDetailContentClick(event: MouseEvent): void {
        if (!this.router || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }
        const target = event.target as Element | null;
        const anchor = (target?.closest ? target.closest('a') : closest(target, 'a')) as HTMLAnchorElement | null;
        if (!anchor) {
            return;
        }
        const rawHref = anchor.getAttribute('href')?.trim();
        if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('//')) {
            return;
        }
        try {
            const parsed = new URL(rawHref, window.location.origin);
            if (parsed.origin === window.location.origin) {
                event.preventDefault();
                void this.router.navigateByUrl(`${parsed.pathname}${parsed.search}${parsed.hash}`);
            }
        } catch {
            // Leave malformed href to browser default behavior.
        }
    }

    formatDateTime(value: string | undefined): string {
        if (!value) {
            return '';
        }
        const parsed = new Date(value);
        if (Number.isNaN(parsed.getTime())) {
            return value;
        }
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())} ${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
    }

    private syncSelectionAfterLoad(loadedTab: 'Inbox' | 'Sent'): void {
        if (this.requestedMessageId && this.applyRequestedSelection()) {
            return;
        }
        if (loadedTab !== this.tabSelect) {
            return;
        }
        const existingSelection = this.selectedMessage
            ? this.currentMessageList.find(msg => msg.id === this.selectedMessage.id)
            : undefined;
        this.selectedMessage = existingSelection || this.currentMessageList[0];
        this.onMessageChecked();
    }

    private applyRequestedSelection(): boolean {
        if (!this.requestedMessageId) {
            return false;
        }
        const inboxMatch = this.messageList.find(msg => msg.id === this.requestedMessageId);
        if (inboxMatch) {
            this.tabSelect = 'Inbox';
            this.selectedMessage = inboxMatch;
            this.requestedMessageId = null;
            this.onMessageChecked();
            this.markSingleInboxMessageReadIfNeeded(inboxMatch);
            return true;
        }
        const sentMatch = this.sentMessageList.find(msg => msg.id === this.requestedMessageId);
        if (sentMatch) {
            this.tabSelect = 'Sent';
            this.selectedMessage = sentMatch;
            this.requestedMessageId = null;
            this.onMessageChecked();
            return true;
        }
        return false;
    }

    private markSingleInboxMessageReadIfNeeded(message: Message): void {
        if (this.tabSelect === 'Inbox' && !message.read) {
            message.read = true;
            this.subscription.add(
                this.messageService.markAsRead([message.id])
                    .subscribe({
                        error: (error) => {
                            message.read = false;
                            this.toastRef.show(error.message);
                        }
                    })
            );
        }
    }
}
