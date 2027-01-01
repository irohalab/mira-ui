import {
    computed, Directive, effect, ElementRef, inject, input, linkedSignal, Renderer2, resource, signal
} from '@angular/core';
import { UIToast } from '@irohalab/deneb-ui';
import { SubtitleTrack } from '../../entity/video-file';
import { SubtitleSettingsService } from './subtitle-settings.service';

@Directive({
    selector: 'video[videoSubtitles]',
    exportAs: 'videoSubtitles',
    host: {
        '(enterpictureinpicture)': 'setNativePlayback(true)',
        '(leavepictureinpicture)': 'setNativePlayback(false)',
        '(webkitbeginfullscreen)': 'setNativePlayback(true)',
        '(webkitendfullscreen)': 'setNativePlayback(false)',
        '(fullscreenchange)': 'setNativePlayback(media.ownerDocument.fullscreenElement === media)'
    }
})
export class VideoSubtitlesDirective {
    protected readonly media = inject(ElementRef<HTMLVideoElement>).nativeElement;
    private readonly renderer = inject(Renderer2);
    private readonly toast = inject(UIToast);
    readonly settings = inject(SubtitleSettingsService);
    readonly tracks = input<SubtitleTrack[], SubtitleTrack[] | undefined>([], {
        alias: 'subtitleTracks', transform: tracks => tracks ?? []
    });

    private readonly enabled = computed(() => this.settings.preferences().enabled);
    private readonly preferredTrack = computed(() => {
        const language = this.settings.preferences().language;
        return this.tracks().find(track => track.language === language) ?? this.tracks()[0] ?? null;
    });
    // A failed load clears only the current selection, not the saved language or enabled state.
    private readonly selection = linkedSignal(() => this.enabled() ? this.preferredTrack() : null);
    readonly selected = this.selection.asReadonly();
    private readonly cues = signal<readonly VTTCue[]>([]);
    readonly activeCues = this.cues.asReadonly();
    private nativePlayback = false;
    private track?: TextTrack;

    private readonly subRip = resource({
        params: () => this.selected()?.format === 'srt' ? this.selected() : undefined,
        loader: async ({params, abortSignal}) => {
            const response = await fetch(params.url, {signal: abortSignal, credentials: 'omit'});
            if (!response.ok) {
                throw new Error(`Subtitle HTTP ${response.status}`);
            }
            return new Blob([srtToWebVtt(await response.text())], {type: 'text/vtt'});
        }
    });

    constructor() {
        effect(onCleanup => {
            const source = this.selected();
            if (!source) {
                return;
            }
            let objectUrl: string | undefined;
            if (source.format === 'srt') {
                if (this.subRip.error()) {
                    this.failed();
                    return;
                }
                const blob = this.subRip.value();
                if (!blob) {
                    return;
                }
                objectUrl = URL.createObjectURL(blob);
            }

            const element: HTMLTrackElement = this.renderer.createElement('track');
            element.kind = 'subtitles';
            element.srclang = source.language;
            element.label = `${source.language} (AI)`;
            const removeError = this.renderer.listen(element, 'error', () => this.failed());
            const removeLoad = this.renderer.listen(element, 'load', () => this.syncCues());
            const removeCueChange = this.renderer.listen(element, 'cuechange', () => this.syncCues());
            element.src = objectUrl ?? source.url;
            this.renderer.appendChild(this.media, element);
            this.track = element.track;
            this.syncCues();

            onCleanup(() => {
                removeError();
                removeLoad();
                removeCueChange();
                element.track.mode = 'disabled';
                this.renderer.removeChild(this.media, element);
                this.track = undefined;
                this.cues.set([]);
                if (objectUrl) {
                    URL.revokeObjectURL(objectUrl);
                }
            });
        });
    }

    toggle(): void {
        const track = this.preferredTrack();
        if (track) {
            const enabled = !this.selected();
            this.settings.setSelection(enabled);
            this.selection.set(enabled ? track : null);
        }
    }

    select(track: SubtitleTrack | null): void {
        this.settings.setSelection(!!track, track?.language);
        this.selection.set(track);
    }

    protected setNativePlayback(native: boolean): void {
        this.nativePlayback = native;
        this.syncCues();
    }

    private syncCues(): void {
        if (!this.track) {
            return;
        }
        const cues = Array.from(this.track.activeCues ?? []);
        // Leave complex WebVTT layouts and video-only presentation modes to the browser.
        if (this.nativePlayback || typeof VTTCue === 'undefined'
            || !cues.every((cue): cue is VTTCue => cue instanceof VTTCue && !cue.vertical
                && !cue.region && cue.position === 'auto' && cue.size === 100)) {
            this.track.mode = 'showing';
            this.cues.set([]);
        } else {
            this.track.mode = 'hidden';
            this.cues.set(cues);
        }
    }

    private failed(): void {
        this.selection.set(null);
        this.toast.makeText().show('字幕加载失败，可在播放设置中重试。');
    }
}

function srtToWebVtt(text: string): string {
    const cues = text.trim().replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/);
    const blocks = cues.map(cue => {
        const lines = cue.split('\n');
        if (/^\d+$/.test(lines[0])) {
            lines.shift();
        }
        const timing = lines.shift();
        if (!/^\d{2,}:\d\d:\d\d,\d{3} --> \d{2,}:\d\d:\d\d,\d{3}$/.test(timing) || !lines.length) {
            throw new Error('Invalid SubRip cue');
        }
        const top = lines[0].startsWith('{\\an8}');
        if (top) {
            lines[0] = lines[0].slice('{\\an8}'.length);
        }
        // Video Manager already escapes literal &, < and > in its SRT output.
        const content = lines.join('\n').replace(/&(?!(?:amp|lt|gt);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return `${timing.replace(/,/g, '.')}${top ? ' line:5%' : ''}\n${content}`;
    });
    return `WEBVTT\n\n${blocks.join('\n\n')}\n`;
}
