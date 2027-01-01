import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { VideoPlayer } from '../../video-player.component';

@Component({
    selector: 'video-subtitle-button',
    changeDetection: ChangeDetectionStrategy.Eager,
    template: `
        @if (player.subtitles.tracks().length) {
            @let enabled = !!player.subtitles.selected();
            <button type="button" aria-label="字幕" aria-keyshortcuts="S"
                    [attr.aria-pressed]="enabled"
                    [title]="enabled ? '关闭字幕 (S)' : '开启字幕 (S)'"
                    [class.inactive]="!showControls"
                    (click)="toggle($event)">
                <i class="closed captioning icon" [class.outline]="!enabled" aria-hidden="true"></i>
            </button>
        }
    `,
    styles: [`
        :host { display: inline-flex; flex: 0 0 auto; }
        button {
            background: transparent;
            border: 0;
            padding: 0.4rem 0.75rem;
            cursor: pointer;
            color: inherit;
            font: inherit;
            line-height: 1;
        }
        button[aria-pressed=true] { color: #54c8ff; }
        button:focus-visible { outline: 2px solid #54c8ff; }
        button.inactive { pointer-events: none; }
        button .icon { margin: 0; font-size: 1.2em; }
        :host(.interact-element) button { min-width: 44px; min-height: 44px; }
    `]
})
export class VideoSubtitleButton {
    @Input() showControls: boolean;

    constructor(public player: VideoPlayer) {}

    toggle(event: MouseEvent): void {
        event.stopPropagation();
        if (this.showControls) {
            this.player.subtitles.toggle();
        }
    }
}
