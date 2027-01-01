import { Component, input, ViewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { UIToast } from '@irohalab/deneb-ui';
import { LocalStorage } from '../../../helpers/localstorage';
import { SubtitleTrack } from '../../entity/video-file';
import { PersistStorage } from '../../user-service';
import { CorePlayer } from './settings';
import { SubtitleSettingsService } from './subtitle-settings.service';
import { VideoSubtitlesDirective } from './video-subtitles.directive';

@Component({
    imports: [VideoSubtitlesDirective],
    providers: [SubtitleSettingsService],
    template: '<video videoSubtitles [subtitleTracks]="tracks()"></video>'
})
class SubtitleHost {
    readonly tracks = input<SubtitleTrack[]>();
    @ViewChild(VideoSubtitlesDirective) subtitles: VideoSubtitlesDirective;
}

describe('VideoSubtitlesDirective', () => {
    const track = {url: '/track.srt', origin: 'ai', language: 'zh-Hans', format: 'srt'} as const;
    let storage: Storage;
    let notify: jasmine.Spy;
    let fixture: ComponentFixture<SubtitleHost>;

    beforeEach(() => {
        storage = new LocalStorage();
        notify = jasmine.createSpy('notifyFailure');
        TestBed.configureTestingModule({
            imports: [SubtitleHost],
            providers: [
                {provide: PersistStorage, useValue: storage},
                {provide: UIToast, useValue: {makeText: () => ({show: notify})}}
            ]
        });
        fixture = TestBed.createComponent(SubtitleHost);
    });

    function setTracks(tracks?: SubtitleTrack[]): VideoSubtitlesDirective {
        fixture.componentRef.setInput('tracks', tracks);
        fixture.detectChanges();
        return fixture.componentInstance.subtitles;
    }

    it('restores the language and style across releases without persisting a track URL or a temporary fallback', () => {
        const url = URL.createObjectURL(new Blob(['WEBVTT\n\n'], {type: 'text/vtt'}));
        const tracks = ['en', 'zh-Hans'].map(language => ({...track, format: 'vtt' as const, language, url}));
        try {
            const subtitles = setTracks(tracks);
            subtitles.select(tracks[1]);
            subtitles.settings.updateStyle({fontScale: 125, bottomMargin: 12, mergeLines: true});
            subtitles.toggle();
            expect(storage.getItem(CorePlayer.SUBTITLES)).not.toContain(url);
            fixture.destroy();
            fixture = TestBed.createComponent(SubtitleHost);
            const next = setTracks(tracks);
            expect(next.selected()).toBeNull();
            next.toggle();
            fixture.detectChanges();
            expect(next.selected()).toBe(tracks[1]);
            expect(next.settings.preferences()).toEqual(jasmine.objectContaining({fontScale: 125, bottomMargin: 12, mergeLines: true}));
            setTracks([tracks[0]]);
            expect(next.selected()).toBe(tracks[0]);
            setTracks(tracks);
            expect(next.selected()).toBe(tracks[1]);
            setTracks();
            expect(fixture.nativeElement.querySelector('track')).toBeNull();
        } finally {
            URL.revokeObjectURL(url);
        }
    });

    it('loads a SubRip cue as timed WebVTT and releases the temporary URL when turned off', async () => {
        const srt = '1\r\n00:01:03,120 --> 00:01:04,330\r\n{\\an8}One, two &amp; three\r\n3 &lt; 4\r\n';
        const fetch = spyOn(window, 'fetch').and.resolveTo(new Response(srt));
        const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough();
        const subtitles = setTracks([track]);
        await fixture.whenStable();
        const media: HTMLVideoElement = fixture.nativeElement.querySelector('video');
        const element = media.querySelector('track');
        if (element.readyState !== HTMLTrackElement.LOADED) {
            await new Promise<void>((resolve, reject) => {
                element.addEventListener('load', () => resolve());
                element.addEventListener('error', reject);
            });
        }
        const cue = element.track.cues[0] as VTTCue;
        expect(cue.startTime).toBe(63.12);
        expect(cue.endTime).toBe(64.33);
        expect(cue.line).toBe(5);
        expect(cue.snapToLines).toBeFalse();
        expect(cue.getCueAsHTML().textContent).toBe('One, two & three\n3 < 4');
        subtitles.settings.updateStyle({fontScale: 150});
        fixture.detectChanges();
        expect(media.querySelector('track')).toBe(element);
        expect(fetch).toHaveBeenCalledTimes(1);
        subtitles.select(null);
        fixture.detectChanges();
        expect(media.textTracks.length).toBe(0);
        expect(revoke).toHaveBeenCalledWith(element.src);
        expect(notify).not.toHaveBeenCalled();
    });

    it('ignores a stale request and reports a malformed active script without interrupting playback', async () => {
        const fetch = spyOn(window, 'fetch').and.callFake(async () => new Response('not a subtitle'));
        const subtitles = setTracks([track]);
        const request = fetch.calls.mostRecent().args[1];
        setTracks([]);
        await fixture.whenStable();
        expect(request.signal.aborted).toBeTrue();
        expect(notify).not.toHaveBeenCalled();
        setTracks([track]);
        await fixture.whenStable();
        expect(notify).toHaveBeenCalledTimes(1);
        expect(subtitles.selected()).toBeNull();
        expect(fixture.nativeElement.querySelector('track')).toBeNull();

        fetch.and.resolveTo(new Response('1\n00:00:00,100 --> 00:00:02,000\nRetry'));
        subtitles.toggle();
        await fixture.whenStable();
        expect(fixture.nativeElement.querySelector('track').srclang).toBe(track.language);
        expect(notify).toHaveBeenCalledTimes(1);
    });

    it('aborts a pending subtitle request when Angular destroys the video', () => {
        const fetch = spyOn(window, 'fetch').and.resolveTo(new Response('not a subtitle'));
        setTracks([track]);
        const request = fetch.calls.mostRecent().args[1];
        fixture.destroy();
        expect(request.signal.aborted).toBeTrue();
        expect(notify).not.toHaveBeenCalled();
    });
});
