import { SubtitleTrack } from '../../entity/video-file';

export class VideoSubtitles {
    tracks: SubtitleTrack[] = [];
    selected: SubtitleTrack | null = null;
    private element?: HTMLTrackElement;
    private request?: AbortController;
    private objectUrl?: string;

    constructor(private media: HTMLMediaElement, private notifyFailure: () => void) {}

    setTracks(tracks?: SubtitleTrack[]): Promise<void> {
        this.tracks = tracks ?? [];
        return this.select(this.tracks[0] ?? null);
    }

    async select(track: SubtitleTrack | null): Promise<void> {
        this.clear();
        if (!track) {
            return;
        }
        this.selected = track;
        const request = new AbortController();
        this.request = request;
        let url = track.url;
        if (track.format === 'srt') {
            try {
                const response = await fetch(url, {signal: request.signal, credentials: 'omit'});
                if (!response.ok) {
                    throw new Error(`Subtitle HTTP ${response.status}`);
                }
                const text = await response.text();
                if (request.signal.aborted) {
                    return;
                }
                this.objectUrl = URL.createObjectURL(new Blob([srtToWebVtt(text)], {type: 'text/vtt'}));
                url = this.objectUrl;
            } catch (error) {
                if (!request.signal.aborted) {
                    this.failed();
                }
                return;
            }
        }
        const element = this.media.ownerDocument.createElement('track');
        this.element = element;
        element.kind = 'subtitles';
        element.srclang = track.language;
        element.label = `${track.language} (AI)`;
        element.addEventListener('error', () => this.failed(), {signal: request.signal});
        element.src = url;
        this.media.appendChild(element);
        element.track.mode = 'showing';
    }

    clear(): void {
        this.request?.abort();
        this.request = undefined;
        this.selected = null;
        if (this.element) {
            this.element.track.mode = 'disabled';
            this.element.remove();
            this.element = undefined;
        }
        if (this.objectUrl) {
            URL.revokeObjectURL(this.objectUrl);
            this.objectUrl = undefined;
        }
    }

    private failed(): void {
        this.clear();
        this.notifyFailure();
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
        // Video Manager already escapes literal &, < and > in its SRT output.
        const content = lines.join('\n').replace(/&(?!(?:amp|lt|gt);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        return `${timing.replace(/,/g, '.')}\n${content}`;
    });
    return `WEBVTT\n\n${blocks.join('\n\n')}\n`;
}
