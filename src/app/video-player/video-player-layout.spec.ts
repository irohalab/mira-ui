import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { UIDialog, UIPopover } from '@irohalab/deneb-ui';
import { Subject } from 'rxjs';
import { Bangumi, Episode } from '../entity';
import { VideoFile } from '../entity/video-file';
import { PersistStorage } from '../user-service';
import { VideoTheaterButton } from './controls/theater-button/theater-button.component';
import { CONTROL_FADE_OUT_TIME } from './core/helpers';
import { CorePlayer } from './core/settings';
import { VideoCapture } from './core/video-capture.service';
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
            imports: [VideoPlayer, NoopAnimationsModule],
            providers: [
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
                { provide: PersistStorage, useValue: persistStorageStub }
            ]
        }).compileComponents();

        fixture = TestBed.createComponent(VideoPlayer);
        player = fixture.componentInstance;
    });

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
});
