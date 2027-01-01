import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { SubtitleSettingsService } from '../core/subtitle-settings.service';
import { SubtitleCueComponent } from './subtitle-cue.component';

@Component({
    selector: 'video-subtitle-overlay',
    templateUrl: './subtitle-overlay.html',
    styleUrls: ['./subtitle-overlay.less'],
    imports: [SubtitleCueComponent],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class VideoSubtitleOverlayComponent {
    readonly cues = input.required<readonly VTTCue[]>();
    protected readonly preferences = inject(SubtitleSettingsService).preferences;
    readonly controlsVisible = input.required<boolean>();
    readonly aspectRatio = input.required<number>();
}
