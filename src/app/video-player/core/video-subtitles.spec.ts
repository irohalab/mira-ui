import { VideoSubtitles } from './video-subtitles';

describe('VideoSubtitles', () => {
    const track = {url: '/track.srt', origin: 'ai', language: 'zh-Hans', format: 'srt'} as const;

    it('loads a SubRip cue as timed WebVTT and releases the temporary URL when turned off', async () => {
        const media = document.createElement('video');
        const subtitles = new VideoSubtitles(media, () => fail('Failed to load translated subtitle'));
        const srt = '1\r\n00:01:03,120 --> 00:01:04,330\r\nOne, two &amp; three\r\n3 &lt; 4\r\n';
        spyOn(window, 'fetch').and.resolveTo(new Response(srt));
        const revoke = spyOn(URL, 'revokeObjectURL').and.callThrough();
        await subtitles.setTracks([track]);
        const element = media.querySelector('track');
        await new Promise<void>((resolve, reject) => {
            element.addEventListener('load', () => resolve());
            element.addEventListener('error', reject);
        });
        const cue = element.track.cues[0] as VTTCue;
        expect(cue.startTime).toBe(63.12);
        expect(cue.endTime).toBe(64.33);
        expect(cue.getCueAsHTML().textContent).toBe('One, two & three\n3 < 4');
        await subtitles.select(null);
        expect(media.textTracks.length).toBe(0);
        expect(revoke).toHaveBeenCalledWith(element.src);
    });

    it('ignores a stale request and reports a malformed active script without interrupting playback', async () => {
        const media = document.createElement('video');
        const notify = jasmine.createSpy('notifyFailure');
        const subtitles = new VideoSubtitles(media, notify);
        spyOn(window, 'fetch').and.callFake(async () => new Response('not a subtitle'));
        const stale = subtitles.setTracks([track]);
        await subtitles.setTracks([]);
        await stale;
        expect(notify).not.toHaveBeenCalled();
        await subtitles.setTracks([track]);
        expect(notify).toHaveBeenCalledTimes(1);
        expect(subtitles.selected).toBeNull();
        expect(media.textTracks.length).toBe(0);
    });
});
