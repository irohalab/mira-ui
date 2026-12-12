import { Component, EventEmitter, HostBinding, HostListener, Input, Output } from '@angular/core';

@Component({
    selector: 'video-theater-button',
    template: `
        <span class="theater-icon-holder" [title]="isTheaterMode ? '退出剧场模式' : '剧场模式'">
            @if (isTheaterMode) {
                <svg viewBox="0 0 20 14" width="16" height="12" aria-hidden="true">
                    <rect x="1" y="1" width="18" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/>
                    <line x1="13.5" y1="1.5" x2="13.5" y2="12.5" stroke="currentColor" stroke-width="1.5"/>
                </svg>
            } @else {
                <svg viewBox="0 0 20 14" width="16" height="12" aria-hidden="true">
                    <rect x="1" y="2" width="18" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/>
                </svg>
            }
        </span>
    `,
    styles: [`
        :host {
            display: inline-flex;
            align-items: center;
            box-sizing: border-box;
            flex: 0 0 auto;
            margin-left: 0.4rem;
            margin-right: 0.4rem;
            padding: 0.4rem;
            cursor: pointer;
            line-height: 1;
        }
        :host(.hidden) {
            display: none;
        }
        @media only screen and (max-width: 1799.98px) {
            :host {
                display: none;
            }
        }
        .theater-icon-holder {
            display: inline-flex;
            align-items: center;
        }
    `]
})
export class VideoTheaterButton {

    @Input()
    controlVisibleState: boolean;

    @Input()
    isTheaterMode = false;

    @Input()
    @HostBinding('class.hidden')
    isHidden = false;

    @Output()
    toggleTheater = new EventEmitter<void>();

    @HostListener('click', ['$event'])
    onClick(event: Event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.controlVisibleState) {
            return;
        }
        this.toggleTheater.emit();
    }
}
