import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { UIDialog, UIPopover } from '@irohalab/deneb-ui';
import { Subject } from 'rxjs';
import { Bangumi, Episode } from '../entity';
import { VideoFile } from '../entity/video-file';
import { PersistStorage } from '../user-service';
import { VideoTheaterButton } from './controls/theater-button/theater-button.component';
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

    it('toggles theater mode from VideoTheaterButton in controls only when controls are visible', () => {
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
        const theaterBtnEl = fixture.nativeElement.querySelector('video-theater-button') as HTMLElement;
        expect(theaterBtnEl).toBeTruthy();

        theaterBtnEl.click();
        expect(player.isTheaterMode).toBeTrue();
        expect(storageMap.get(CorePlayer.THEATER_MODE)).toBe('true');

        const buttonInstance = new VideoTheaterButton();
        let emitted = 0;
        buttonInstance.toggleTheater.subscribe(() => emitted++);
        buttonInstance.controlVisibleState = false;
        buttonInstance.onClick(new MouseEvent('click'));
        expect(emitted).toBe(0);
    });
});
