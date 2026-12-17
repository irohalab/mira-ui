import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  OnDestroy,
  OnInit,
  ViewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import { Message } from '../../../entity/Message';
import { DARK_THEME, DarkThemeService, UIPopoverContent, UIPopoverRef } from '@irohalab/deneb-ui';
import { fromEvent as observableFromEvent, Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { closest } from '../../../../helpers/dom';
import { Router, RouterLink } from '@angular/router';
import { NgClass } from '@angular/common';
import { MessageContentPipe } from '../../../pipes/message-content.pipe';

@Component({
    selector: 'app-notification-list-panel',
    templateUrl: './notification-list-panel.component.html',
    styleUrl: './notification-list-panel.component.less',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [RouterLink, NgClass, MessageContentPipe]
})
export class NotificationListPanelComponent extends UIPopoverContent implements AfterViewInit, OnInit, OnDestroy {
    private subscription = new Subscription();
    private overflowTimerId: ReturnType<typeof setTimeout> | null = null;

    messageList: Message[] = [];

    anchorElement?: HTMLElement;

    selectedMessage: Message | null = null;

    showFullMessage = false;

    canShowMore = false;

    isDarkTheme = false;

    messageClick = new EventEmitter<string>();

    @ViewChild('detailContent') detailContentRef?: ElementRef<HTMLElement>;

    constructor(popoverRef: UIPopoverRef<NotificationListPanelComponent>,
                private darkThemeService: DarkThemeService,
                private elementRef: ElementRef<HTMLElement>,
                private router: Router,
                private cdr: ChangeDetectorRef) {
        super(popoverRef);
    }

    ngAfterViewInit() {
        this.subscription.add(
            observableFromEvent<MouseEvent>(document.body, 'click').pipe(
                filter((event: MouseEvent) => {
                    const hostEl = this.elementRef.nativeElement;
                    if (typeof event.composedPath === 'function') {
                        const path = event.composedPath();
                        if (path.includes(hostEl) || (this.anchorElement && path.includes(this.anchorElement))) {
                            return false;
                        }
                    }
                    const target = event.target as Node | null;
                    if (target && (hostEl.contains(target) || this.anchorElement?.contains(target))) {
                        return false;
                    }
                    const parent = closest(event.target, '.message-notification-list-dropdown');
                    return !parent;
                }))
                .subscribe(() => {
                    this.popoverRef.close(null);
                })
        );
    }

    ngOnDestroy() {
        if (this.overflowTimerId !== null) {
            clearTimeout(this.overflowTimerId);
            this.overflowTimerId = null;
        }
        this.subscription.unsubscribe();
    }

    ngOnInit(): void {
        this.subscription.add(
            this.darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
    }

    updateMessages(messages: Message[]): void {
        this.messageList = messages || [];
        if (this.selectedMessage) {
            const refreshed = this.messageList.find(msg => msg.id === this.selectedMessage?.id);
            if (refreshed) {
                this.selectedMessage = refreshed;
            }
        }
    }

    onClickViewAll() {
        this.popoverRef.close(null);
    }

    onClickViewInMessageCenter() {
        this.popoverRef.close(null);
    }

    onClickMessage(message: Message) {
        const wasUnread = !message.read;
        message.read = true;
        this.selectedMessage = message;
        this.showFullMessage = false;
        this.canShowMore = false;
        if (wasUnread) {
            this.messageClick.emit(message.id);
        }
        this.scheduleDetailOverflowCheck();
    }

    onBackToList(): void {
        this.selectedMessage = null;
        this.showFullMessage = false;
        this.canShowMore = false;
        this.schedulePopoverPositionUpdate();
    }

    onShowMore(): void {
        this.showFullMessage = true;
        this.canShowMore = false;
        this.schedulePopoverPositionUpdate();
    }

    onDetailContentClick(event: MouseEvent): void {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }
        const target = event.target as Element | null;
        const anchor = (target?.closest ? target.closest('a') : closest(target, 'a')) as HTMLAnchorElement | null;
        if (!anchor) {
            return;
        }
        const rawHref = anchor.getAttribute('href')?.trim();
        if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
            return;
        }
        const internalUrl = this.resolveInternalUrl(rawHref);
        if (internalUrl !== null) {
            event.preventDefault();
            event.stopPropagation();
            this.popoverRef.close(null);
            void this.router.navigateByUrl(internalUrl);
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

    measureDetailOverflow(): void {
        const el = this.detailContentRef?.nativeElement;
        if (!el || this.showFullMessage) {
            this.canShowMore = false;
            return;
        }
        const overflowing = el.scrollHeight > el.clientHeight + 2;
        if (this.canShowMore !== overflowing) {
            this.canShowMore = overflowing;
            this.cdr.detectChanges();
        }
    }

    private scheduleDetailOverflowCheck(): void {
        if (this.overflowTimerId !== null) {
            clearTimeout(this.overflowTimerId);
        }
        this.overflowTimerId = setTimeout(() => {
            this.overflowTimerId = null;
            this.measureDetailOverflow();
            this.popoverRef?.updatePosition?.();
        }, 0);
    }

    private schedulePopoverPositionUpdate(): void {
        if (this.overflowTimerId !== null) {
            clearTimeout(this.overflowTimerId);
        }
        this.overflowTimerId = setTimeout(() => {
            this.overflowTimerId = null;
            this.popoverRef?.updatePosition?.();
        }, 0);
    }

    private resolveInternalUrl(rawHref: string): string | null {
        if (rawHref.startsWith('//')) {
            return null;
        }
        try {
            const parsed = new URL(rawHref, window.location.origin);
            if (parsed.origin !== window.location.origin) {
                return null;
            }
            return `${parsed.pathname}${parsed.search}${parsed.hash}`;
        } catch {
            return null;
        }
    }
}
