import { provideZoneChangeDetection } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { UIDialog, UIPopover, UIPopoverRef, UIToast } from '@irohalab/deneb-ui';
import { of, Subject } from 'rxjs';
import { Bangumi, Episode } from '../entity';
import { VideoFile } from '../entity/video-file';
import { PersistStorage } from '../user-service';
import { VideoConfigPanelComponent } from './controls/config-button/config-panel/config-panel.component';
import { VideoTheaterButton } from './controls/theater-button/theater-button.component';
import { VideoWebFullscreenButton } from './controls/web-fullscreen-button/web-fullscreen-button.component';
import { CONTROL_FADE_OUT_TIME } from './core/helpers';
import { CorePlayer } from './core/settings';
import { VideoCapture } from './core/video-capture.service';
import { PlaybackRoutingService } from './routing/playback-routing.service';
import { VideoPlayer } from './video-player.component';

describe('VideoPlayer cinema layout and theater mode', () => {
    let fixture: ComponentFixture<VideoPlayer>;
    let player: VideoPlayer;
    let storageMap: Map<string, string>;
    let storageChanges$: Subject<{ key: string; value: string }>;
    let persistStorageStub: Pick<PersistStorage, 'getItem' | 'setItem' | 'subscribe'>;

    beforeEach(async () => {
        storageMap = new Map<string, string>();
        storageChanges$ = new Subject<{ key: string; value: string }>();
        persistStorageStub = {
            getItem: (key: string, defaultValue: string | null) =>
                storageMap.has(key) ? storageMap.get(key)! : (defaultValue as string),
            setItem: (key: string, value: string) => {
                storageMap.set(key, value);
                storageChanges$.next({ key, value });
            },
            subscribe: (key: string) => {
                const key$ = new Subject<string>();
                storageChanges$.subscribe((entry) => {
                    if (entry.key === key) {
                        key$.next(entry.value);
                    }
                });
                return key$.asObservable();
            }
        };

        await TestBed.configureTestingModule({
            imports: [VideoPlayer, VideoConfigPanelComponent, NoopAnimationsModule],
            providers: [
                provideZoneChangeDetection(),
                {
                    provide: VideoCapture,
                    useValue: {
                        registerVideoElement: jasmine.createSpy('registerVideoElement'),
                        unregisterVideoElement: jasmine.createSpy('unregisterVideoElement'),
                        registerPreviewContainer: jasmine.createSpy('registerPreviewContainer'),
                        unregisterPreviewContainer: jasmine.createSpy('unregisterPreviewContainer'),
                        capturedFrames: new Subject()
                    }
                },
                { provide: UIDialog, useValue: { open: jasmine.createSpy('open') } },
                { provide: UIPopover, useValue: { createPopover: jasmine.createSpy('createPopover') } },
                { provide: UIPopoverRef, useValue: jasmine.createSpyObj('UIPopoverRef', ['close', 'updatePosition']) },
                { provide: PlaybackRoutingService, useValue: {
                    preference: {mode: 'auto'}, activeRouteChanged: of(null), listActiveBackends: () => of([])
                } },
                { provide: UIToast, useValue: { makeText: () => ({show: jasmine.createSpy('show')}) } },
                { provide: PersistStorage, useValue: persistStorageStub }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(VideoPlayer);
        player = fixture.componentInstance;
    });

    it('switches WebVTT off in playback settings and hides the control for a burn-in release', fakeAsync(() => {
        const url = URL.createObjectURL(new Blob(['WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHi\n'], {type: 'text/vtt'}));
        const file = new VideoFile();
        file.id = 'a';
        file.subtitleTracks = [{language: 'zh-Hans', origin: 'ai', format: 'vtt', url}];
        const next = new VideoFile();
        next.id = 'b';
        const episode = new Episode();
        episode.id = 'ep-1';
        file.episode = episode;
        next.episode = episode;
        const series = new Bangumi();
        try {
            player.setData(episode, series, episode, file, 0);
            fixture.detectChanges();
            const el: HTMLTrackElement = fixture.nativeElement.querySelector('video track');
            expect(el.track.mode).toBe('showing');
            expect(el.src).toBe(url);
            expect(el.srclang).toBe('zh-Hans');
            const panel = TestBed.createComponent(VideoConfigPanelComponent);
            panel.componentInstance.subtitles = player.subtitles;
            panel.detectChanges();
            tick();
            const select: HTMLSelectElement = panel.nativeElement.querySelector('#playback-subtitle');
            expect(select.selectedOptions[0].text).toBe('zh-Hans (AI)');
            select.selectedIndex = 0;
            select.dispatchEvent(new Event('change'));
            expect(fixture.nativeElement.querySelector('track')).toBeNull();
            select.selectedIndex = 1;
            select.dispatchEvent(new Event('change'));
            expect(fixture.nativeElement.querySelector('track')).not.toBeNull();
            player.setData(episode, series, episode, next, 0);
            panel.detectChanges();
            expect(fixture.nativeElement.querySelector('track')).toBeNull();
            expect(panel.nativeElement.querySelector('#playback-subtitle')).toBeNull();
        } finally {
            URL.revokeObjectURL(url);
        }
    }));

    it('bounds player width to its .theater-backdrop column in two-column mode and expands in theater mode', fakeAsync(() => {
        const backdrop = document.createElement('div');
        backdrop.className = 'theater-backdrop';
        let mockBackdropWidth = 1360;
        Object.defineProperty(backdrop, 'clientWidth', { get: () => mockBackdropWidth });

        const hostEl = fixture.nativeElement as HTMLElement;
        backdrop.appendChild(hostEl);
        document.body.appendChild(backdrop);

        spyOnProperty(document.documentElement, 'clientWidth', 'get').and.returnValue(2560);
        spyOnProperty(document.documentElement, 'clientHeight', 'get').and.returnValue(1440);

        const episode = Object.assign(new Episode(), { id: 'ep-1', episodeNo: 1 });
        const bangumi = Object.assign(new Bangumi(), { id: 'bgm-1', name: 'Test', nameCn: '测试' });
        const nextEpisode = Object.assign(new Episode(), { id: 'ep-2', episodeNo: 2 });
        const videoFile = Object.assign(new VideoFile(), {
            id: 'vf-1',
            episode: episode,
            url: 'https://example.com/ep1.mp4',
            resolutionW: 1920,
            resolutionH: 1080,
            duration: 1440
        });
        player.setData(episode, bangumi, nextEpisode, videoFile, 0);

        fixture.detectChanges();

        expect(player.playerMeasuredWidth).toBe(1360);
        expect(player.playerMeasuredHeight).toBe(765);
        expect(hostEl.style.width).toBe('1360px');

        mockBackdropWidth = 2560;
        player.toggleTheaterMode();
        tick();

        expect(player.isTheaterMode).toBeTrue();
        expect(storageMap.get(CorePlayer.THEATER_MODE)).toBe('true');
        expect(player.playerMeasuredHeight).toBe(1440 - 50 - 129);
        expect(player.playerMeasuredWidth).toBe(Math.round((1920 / 1080) * (1440 - 50 - 129)));

        document.body.removeChild(backdrop);
    }));

    it('allows portrait player to expand after shrinking when backdrop mirrors measured width', () => {
        const backdrop = document.createElement('div');
        backdrop.className = 'theater-backdrop';
        const hostEl = fixture.nativeElement as HTMLElement;
        backdrop.appendChild(hostEl);
        document.body.appendChild(backdrop);

        let viewportWidth = 360;
        spyOnProperty(document.documentElement, 'clientWidth', 'get').and.callFake(() => viewportWidth);
        spyOnProperty(document.documentElement, 'clientHeight', 'get').and.returnValue(800);

        const sub = player.onPlayerDimensionChanged.subscribe(([w, h]) => {
            if (player.isPortrait) {
                backdrop.style.width = `${w}px`;
                backdrop.style.height = `${h}px`;
            }
        });

        const episode = Object.assign(new Episode(), { id: 'ep-1', episodeNo: 1 });
        const bangumi = Object.assign(new Bangumi(), { id: 'bgm-1', name: 'Test', nameCn: '测试' });
        const nextEpisode = Object.assign(new Episode(), { id: 'ep-2', episodeNo: 2 });
        const videoFile = Object.assign(new VideoFile(), {
            id: 'vf-1',
            episode: episode,
            url: 'https://example.com/ep1.mp4',
            resolutionW: 1920,
            resolutionH: 1080,
            duration: 1440
        });
        player.setData(episode, bangumi, nextEpisode, videoFile, 0);
        fixture.detectChanges();

        expect(player.isPortrait).toBeTrue();
        expect(player.playerMeasuredWidth).toBe(360);
        expect(backdrop.style.width).toBe('360px');

        viewportWidth = 320;
        window.dispatchEvent(new Event('resize'));
        expect(player.playerMeasuredWidth).toBe(320);
        expect(backdrop.style.width).toBe('320px');

        viewportWidth = 400;
        window.dispatchEvent(new Event('resize'));
        expect(player.playerMeasuredWidth).toBe(400);
        expect(backdrop.style.width).toBe('400px');

        sub.unsubscribe();
        document.body.removeChild(backdrop);
    });

    it('exposes native button aria-pressed semantics and keeps controls active during keyboard focus', fakeAsync(() => {
        const hostEl = fixture.nativeElement as HTMLElement;
        document.body.appendChild(hostEl);

        const episode = Object.assign(new Episode(), { id: 'ep-1', episodeNo: 1 });
        const bangumi = Object.assign(new Bangumi(), { id: 'bgm-1', name: 'Test', nameCn: '测试' });
        const nextEpisode = Object.assign(new Episode(), { id: 'ep-2', episodeNo: 2 });
        const videoFile = Object.assign(new VideoFile(), {
            id: 'vf-1',
            episode: episode,
            url: 'https://example.com/ep1.mp4',
            resolutionW: 1920,
            resolutionH: 1080,
            duration: 1440
        });
        player.setData(episode, bangumi, nextEpisode, videoFile, 0);
        fixture.detectChanges();

        const controlsEl = hostEl.querySelector('video-controls') as HTMLElement;
        const theaterHostEl = hostEl.querySelector('video-theater-button') as HTMLElement;
        theaterHostEl.style.display = 'inline-flex';
        const nativeBtn = theaterHostEl.querySelector('button.theater-button') as HTMLButtonElement;
        expect(nativeBtn).toBeTruthy();
        expect(nativeBtn.getAttribute('aria-pressed')).toBe('false');
        expect(nativeBtn.getAttribute('aria-label')).toBe('剧场模式');

        // Auto-hide controls via inactivity timeout
        tick(CONTROL_FADE_OUT_TIME + 50);
        fixture.detectChanges();
        expect(controlsEl.classList.contains('hide-cursor')).toBeTrue();

        // Focusing the native button reveals controls, prevents auto-hide, and allows activation
        nativeBtn.focus();
        fixture.detectChanges();
        expect(controlsEl.classList.contains('hide-cursor')).toBeFalse();

        tick(CONTROL_FADE_OUT_TIME + 50);
        controlsEl.dispatchEvent(new MouseEvent('mouseleave'));
        fixture.detectChanges();
        expect(controlsEl.classList.contains('hide-cursor')).toBeFalse();

        const enterKeyDown = new KeyboardEvent('keydown', { key: 'Enter', which: 13, keyCode: 13, bubbles: true });
        const enterKeyUp = new KeyboardEvent('keyup', { key: 'Enter', which: 13, keyCode: 13, bubbles: true });
        nativeBtn.dispatchEvent(enterKeyDown);
        nativeBtn.dispatchEvent(enterKeyUp);
        nativeBtn.click();
        fixture.detectChanges();

        expect(player.isTheaterMode).toBeTrue();
        expect(storageMap.get(CorePlayer.THEATER_MODE)).toBe('true');
        expect(nativeBtn.getAttribute('aria-pressed')).toBe('true');
        expect(nativeBtn.getAttribute('aria-label')).toBe('退出剧场模式');

        // Blurring allows auto-hide to resume, and unfocused clicks while hidden remain blocked
        nativeBtn.blur();
        tick(CONTROL_FADE_OUT_TIME + 50);
        fixture.detectChanges();
        expect(controlsEl.classList.contains('hide-cursor')).toBeTrue();

        const buttonInstance = new VideoTheaterButton();
        let emitted = 0;
        buttonInstance.toggleTheater.subscribe(() => emitted++);
        buttonInstance.controlVisibleState = false;
        buttonInstance.onClick(new MouseEvent('click'));
        expect(emitted).toBe(0);

        document.body.removeChild(hostEl);
    }));

    it('toggles web-fullscreen mode, manages inline dimensions, scroll lock, theater button visibility, and Escape exit', () => {
        const backdrop = document.createElement('div');
        backdrop.className = 'theater-backdrop';
        Object.defineProperty(backdrop, 'clientWidth', { get: () => 1360 });

        const hostEl = fixture.nativeElement as HTMLElement;
        backdrop.appendChild(hostEl);
        document.body.appendChild(backdrop);

        spyOnProperty(document.documentElement, 'clientWidth', 'get').and.returnValue(1920);
        spyOnProperty(document.documentElement, 'clientHeight', 'get').and.returnValue(1080);

        const episode = Object.assign(new Episode(), { id: 'ep-1', episodeNo: 1 });
        const bangumi = Object.assign(new Bangumi(), { id: 'bgm-1', name: 'Test', nameCn: '测试' });
        const nextEpisode = Object.assign(new Episode(), { id: 'ep-2', episodeNo: 2 });
        const videoFile = Object.assign(new VideoFile(), {
            id: 'vf-1',
            episode: episode,
            url: 'https://example.com/ep1.mp4',
            resolutionW: 1920,
            resolutionH: 1080,
            duration: 1440
        });
        player.setData(episode, bangumi, nextEpisode, videoFile, 0);
        fixture.detectChanges();

        const webFullscreenBtn = hostEl.querySelector('button.web-fullscreen-button') as HTMLButtonElement;
        const theaterHostEl = hostEl.querySelector('video-theater-button') as HTMLElement;
        expect(webFullscreenBtn).toBeTruthy();
        expect(webFullscreenBtn.getAttribute('aria-pressed')).toBe('false');
        expect(webFullscreenBtn.getAttribute('title')).toBe('网页全屏');
        expect(hostEl.style.width).toBe('1360px');

        // Enter web-fullscreen via button click
        webFullscreenBtn.click();
        fixture.detectChanges();

        expect(player.isWebFullscreen).toBeTrue();
        expect(hostEl.classList.contains('web-fullscreen')).toBeTrue();
        expect(hostEl.style.width).toBe('');
        expect(hostEl.style.height).toBe('');
        expect(document.documentElement.style.overflow).toBe('hidden');
        expect(theaterHostEl.classList.contains('hidden')).toBeTrue();
        expect(webFullscreenBtn.getAttribute('aria-pressed')).toBe('true');
        expect(webFullscreenBtn.getAttribute('title')).toBe('退出网页全屏');

        // Pressing Escape on the player exits web-fullscreen
        hostEl.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', which: 27, keyCode: 27, bubbles: true }));
        fixture.detectChanges();

        expect(player.isWebFullscreen).toBeFalse();
        expect(hostEl.classList.contains('web-fullscreen')).toBeFalse();
        expect(hostEl.style.width).toBe('1360px');
        expect(hostEl.style.height).toBe('765px');
        expect(document.documentElement.style.overflow).toBe('');
        expect(theaterHostEl.classList.contains('hidden')).toBeFalse();

        // Unfocused click while controls are hidden is ignored
        const webBtnInstance = new VideoWebFullscreenButton();
        let emitted = 0;
        webBtnInstance.toggleWebFullscreen.subscribe(() => emitted++);
        webBtnInstance.controlVisibleState = false;
        webBtnInstance.onClick(new MouseEvent('click'));
        expect(emitted).toBe(0);

        document.body.removeChild(backdrop);
    });

    it('keeps web-fullscreen mutually exclusive with fullscreen and float play, mounts help dialog inside player, and restores overflow on destroy', () => {
        const hostEl = fixture.nativeElement as HTMLElement;
        document.body.appendChild(hostEl);

        const dialogSpy = TestBed.inject(UIDialog).open as jasmine.Spy;
        dialogSpy.and.returnValue({ afterClosed: () => new Subject().asObservable() });

        const episode = Object.assign(new Episode(), { id: 'ep-1', episodeNo: 1 });
        const bangumi = Object.assign(new Bangumi(), { id: 'bgm-1', name: 'Test', nameCn: '测试' });
        const nextEpisode = Object.assign(new Episode(), { id: 'ep-2', episodeNo: 2 });
        const videoFile = Object.assign(new VideoFile(), {
            id: 'vf-1',
            episode: episode,
            url: 'https://example.com/ep1.mp4',
            resolutionW: 1920,
            resolutionH: 1080,
            duration: 1440
        });
        player.setData(episode, bangumi, nextEpisode, videoFile, 0);
        fixture.detectChanges();

        // Avoid triggering real browser fullscreen API in headless Chrome
        player.fullscreenAPI.nativeFullscreen = false;

        // Enter web-fullscreen -> help dialog opens inside controlContainer
        player.toggleWebFullscreen();
        fixture.detectChanges();
        expect(player.isWebFullscreen).toBeTrue();

        player.openHelpDialog();
        expect(dialogSpy).toHaveBeenCalledWith(
            jasmine.any(Function),
            { stickyDialog: false, backdrop: true },
            player.controlContainer
        );

        // Entering OS fullscreen exits web-fullscreen
        player.toggleFullscreen();
        fixture.detectChanges();
        expect(player.isFullscreen).toBeTrue();
        expect(player.isWebFullscreen).toBeFalse();
        expect(document.documentElement.style.overflow).toBe('');

        // Entering web-fullscreen from OS fullscreen exits OS fullscreen
        player.toggleWebFullscreen();
        fixture.detectChanges();
        expect(player.isFullscreen).toBeFalse();
        expect(player.isWebFullscreen).toBeTrue();
        expect(document.documentElement.style.overflow).toBe('hidden');

        // Entering float play exits web-fullscreen
        player.toggleFloatPlay();
        fixture.detectChanges();
        expect(player.isFloatPlay).toBeTrue();
        expect(player.isWebFullscreen).toBeFalse();
        expect(document.documentElement.style.overflow).toBe('');

        // Leaving float play and re-entering web-fullscreen, then destroying restores document overflow
        player.toggleFloatPlay();
        player.toggleWebFullscreen();
        fixture.detectChanges();
        expect(document.documentElement.style.overflow).toBe('hidden');

        fixture.destroy();
        expect(document.documentElement.style.overflow).toBe('');

        document.body.removeChild(hostEl);
    });

    it('renders tooltips on player control buttons', () => {
        const hostEl = fixture.nativeElement as HTMLElement;
        document.body.appendChild(hostEl);

        const episode = Object.assign(new Episode(), { id: 'ep-1', episodeNo: 1 });
        const bangumi = Object.assign(new Bangumi(), { id: 'bgm-1', name: 'Test', nameCn: '测试' });
        const nextEpisode = Object.assign(new Episode(), { id: 'ep-2', episodeNo: 2 });
        const videoFile = Object.assign(new VideoFile(), {
            id: 'vf-1',
            episode: episode,
            url: 'https://example.com/ep1.mp4',
            resolutionW: 1920,
            resolutionH: 1080,
            duration: 1440
        });
        player.setData(episode, bangumi, nextEpisode, videoFile, 0);
        fixture.detectChanges();

        expect(hostEl.querySelector('video-play-button i')?.getAttribute('title')).toBe('播放');
        expect(hostEl.querySelector('video-volume-control .mute-button')?.getAttribute('title')).toBe('静音');
        expect(hostEl.querySelector('video-player-help-button i')?.getAttribute('title')).toBe('帮助');
        expect(hostEl.querySelector('video-player-config-button i')?.getAttribute('title')).toBe('设置');
        expect(hostEl.querySelector('video-capture-button i')?.getAttribute('title')).toBe('截图');
        expect(hostEl.querySelector('video-web-fullscreen-button button')?.getAttribute('title')).toBe('网页全屏');
        expect(hostEl.querySelector('video-fullscreen-button i')?.getAttribute('title')).toBe('全屏');

        document.body.removeChild(hostEl);
    });
});
