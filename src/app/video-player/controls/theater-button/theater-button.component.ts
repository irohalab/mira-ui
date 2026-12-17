import { Component, EventEmitter, HostBinding, Input, OnDestroy, Output, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'video-theater-button',
    template: `
        <button
            type="button"
            class="theater-button"
            [disabled]="isHidden"
            [attr.aria-label]="buttonLabel"
            [attr.aria-pressed]="isTheaterMode"
            [title]="buttonLabel"
            (click)="onClick($event)"
            (keydown)="onKeyEvent($event)"
            (keyup)="onKeyEvent($event)"
            (focus)="onFocus()"
            (blur)="onBlur()">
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
        </button>
    `,
    changeDetection: ChangeDetectionStrategy.Eager,
    styles: [`
        :host {
            display: inline-flex;
            align-items: center;
            box-sizing: border-box;
            flex: 0 0 auto;
            margin-left: 0.4rem;
            margin-right: 0.4rem;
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
        .theater-button {
            appearance: none;
            -webkit-appearance: none;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            padding: 0.4rem;
            margin: 0;
            border: none;
            background: transparent;
            color: inherit;
            font: inherit;
            line-height: 1;
            cursor: pointer;
        }
        .theater-button:focus {
            outline: none;
        }
        .theater-button:focus-visible {
            outline: 2px solid #54c8ff;
            outline-offset: 2px;
            border-radius: 3px;
        }
    `]
})
export class VideoTheaterButton implements OnDestroy {
    private _isHidden = false;
    private _isFocused = false;

    @Input()
    controlVisibleState: boolean;

    @Input()
    isTheaterMode = false;

    @Input()
    @HostBinding('class.hidden')
    get isHidden(): boolean {
        return this._isHidden;
    }
    set isHidden(value: boolean) {
        this._isHidden = value;
        if (value && this._isFocused) {
            this._isFocused = false;
            this.focusChange.emit(false);
        }
    }

    @Output()
    toggleTheater = new EventEmitter<void>();

    @Output()
    focusChange = new EventEmitter<boolean>();

    get buttonLabel(): string {
        return this.isTheaterMode ? '退出剧场模式' : '剧场模式';
    }

    onClick(event: Event): void {
        event.stopPropagation();
        if (this.isHidden || (!this.controlVisibleState && !this._isFocused)) {
            return;
        }
        this.toggleTheater.emit();
    }

    onKeyEvent(event: KeyboardEvent): void {
        if (event.key === 'Enter' || event.key === ' ') {
            event.stopPropagation();
        }
    }

    onFocus(): void {
        if (!this._isFocused) {
            this._isFocused = true;
            this.focusChange.emit(true);
        }
    }

    onBlur(): void {
        if (this._isFocused) {
            this._isFocused = false;
            this.focusChange.emit(false);
        }
    }

    ngOnDestroy(): void {
        if (this._isFocused) {
            this._isFocused = false;
            this.focusChange.emit(false);
        }
    }
}
