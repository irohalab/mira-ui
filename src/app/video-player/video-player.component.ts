import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef, EmbeddedViewRef,
  EventEmitter,
  HostBinding,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  Self,
  SimpleChanges,
  ViewChild,
  ViewContainerRef,
  ChangeDetectionStrategy
} from '@angular/core';
import { UIDialog, UIToast } from '@irohalab/deneb-ui';
import {
    BehaviorSubject,
    fromEvent as observableFromEvent,
    interval as observableInterval,
    Observable,
    Subject,
    Subscription,
    merge
} from 'rxjs';

import { filter, map, timeout } from 'rxjs/operators';
import { Bangumi, Episode } from '../entity';
import { VideoFile } from '../entity/video-file';
import { VideoControls } from './controls/controls.component';
import { FullScreenAPI } from './core/full-screen-api';
import { VideoPlayerHelpers } from './core/helpers';
import { VideoPlayerShortcuts } from './core/shortcuts';
import { PlayState, ReadyState } from './core/state';
import { VideoCapture } from './core/video-capture.service';
import { VideoSubtitles } from './core/video-subtitles';
import { FloatControlsComponent } from './float-controls/float-controls.component';
import { VideoPlayerHelpDialog } from './help-dialog/help-dialog.component';
import { VideoTouchControls } from './touch-controls/touch-controls.component';
import { PersistStorage } from '../user-service';
import { CorePlayer } from './core/settings';
import { NgClass } from '@angular/common';
import { isExpectedMediaPlayError, reportError } from '../../helpers/error-reporting';

let nextId = 0;

export const MAX_TOLERATE_WAITING_TIME = 10000;
export const INITIAL_TOLERATE_WAITING_TIME = 5000;

export const FLOAT_PLAYER_SCALE_RATIO = 0.4;

@Component({
    selector: 'video-player',
    templateUrl: './video-player.html',
    styleUrls: ['./video-player.less'],
    host: {
        'tabindex': '0'
    },
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass]
})
export class VideoPlayer implements AfterViewInit, OnInit, OnDestroy, OnChanges {
    private _subscription = new Subscription();
    private _waitingSubscription = new Subscription();
    private _viewInitialized = false;

    private _currentTimeSubject = new BehaviorSubject(0);
    private _durationSubject = new BehaviorSubject(Number.NaN);
    private _stateSubject = new BehaviorSubject(PlayState.INITIAL);
    private _pendingStateSubject = new BehaviorSubject(PlayState.INVALID);
    private _buffered = new BehaviorSubject(0);
    private _volume = new BehaviorSubject(1);
    private _muted = new BehaviorSubject(false);
    private _seeking = new Subject<boolean>();

    private _pendingState = PlayState.INVALID;

    /**
     * use for reload video when waiting time exceed this threshold value,
     * each time a waiting occur, this time will plus 500ms until it reaches MAX_TOLERATE_WAITING_TIME
     * @type {number}
     * @private
     */
    private _tolerateWaitingTime = INITIAL_TOLERATE_WAITING_TIME;

    @Input()
    videoFile: VideoFile;

    /**
     * the position which video should play from.
     * @type {number}
     */
    @Input()
    startPosition = 0;

    lastPlayedPosition = 0;

    @Input()
    thumbnail: string;

    /**
     * can be Bangumi#name or Bangumi#name_cn
     */
    @Input()
    bangumiName: string;

    @Input()
    episodeNo: number;

    @Input()
    nextEpisodeId: string;

    @Input()
    nextEpisodeName: string;

    @Input()
    nextEpisodeNameCN: string;

    @Input()
    nextEpisodeThumbnail: string;

    @Output()
    onProgress = new EventEmitter<number>();

    @Output()
    onDurationUpdate = new EventEmitter<number>();

    @Output()
    lagged = new EventEmitter<boolean>();

    @Output()
    onPlayerDimensionChanged = new EventEmitter<number[]>();

    /**
     * emit next episode id
     * @type {EventEmitter<string>}
     */
    @Output()
    onPlayNextEpisode = new EventEmitter<string>();

    fullscreenAPI: FullScreenAPI;
    shortcuts: VideoPlayerShortcuts;
    subtitles: VideoSubtitles;

    @HostBinding('class.fullscreen')
    isFullscreen: boolean;

    @HostBinding('class.float-play')
    isFloatPlay: boolean;

    @HostBinding('class.web-fullscreen')
    isWebFullscreen = false;

    isTheaterMode = false;
    private _containerResizeObserver: ResizeObserver | null = null;
    private _lastObservedContainerWidth = 0;
    private _previousDocumentOverflow: string | null = null;

    mediaUrl: string;
    mediaType: string;
    loadingSource = false;

    playerId = 'videoPlayerId' + (nextId++);

    @ViewChild('media', {static: true}) mediaRef: ElementRef;
    @ViewChild('overlay', {read: ViewContainerRef, static: true}) controlContainer: ViewContainerRef;

    /**
     * measured dimension according current viewport size
     */
    playerMeasuredWidth: number;
    playerMeasuredHeight: number;

    /**
     * currentTime of media element.
     * @returns {Observable<number>} current time in seconds
     */
    get currentTime(): Observable<number> {
        return this._currentTimeSubject.asObservable();
    }

    get currentPosition(): number {
        return this._currentTimeSubject.getValue();
    }

    /**
     * duration of media element
     * @returns {Observable<number>} duration in seconds
     */
    get duration(): Observable<number> {
        return this._durationSubject.asObservable();
    }

    /**
     * media element play state
     * @returns {Observable<PlayState>}
     */
    get state(): Observable<number> {
        return this._stateSubject.asObservable();
    }

    get pendingState(): Observable<number> {
        return this._pendingStateSubject.asObservable();
    }

    get buffered(): Observable<number> {
        return this._buffered.asObservable();
    }

    get volume(): Observable<number> {
        return this._volume.asObservable();
    }

    get muted(): Observable<boolean> {
        return this._muted.asObservable();
    }

    get seeking(): Observable<boolean> {
        return this._seeking.asObservable();
    }

    get showLoader(): boolean {
        if (this.loadingSource) {
            return true;
        }
        if (this.mediaRef) {
            let mediaElement = this.mediaRef.nativeElement;
            return (mediaElement.readyState < ReadyState.HAVE_FUTURE_DATA) && !mediaElement.paused;
        } else {
            return false;
        }
    }

    /**
     * determine if the screen is in portrait orientation.
     * consider w/h <= 0.65 is portrait.
     * @returns {boolean}
     */
    @HostBinding('class.is-portrait')
    isPortrait: boolean;

    constructor(@Self() public videoPlayerRef: ElementRef,
                private _changeDetector: ChangeDetectorRef,
                private _videoCapture: VideoCapture,
                private _dialogService: UIDialog,
                private _persistStorage: PersistStorage,
                private _toast: UIToast) {
    }

    setPendingState(state: number): void {
        this._pendingStateSubject.next(state);
        this._pendingState = state;
    }

    setVolume(vol: number): void {
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        if (mediaElement && vol >= 0 && vol <= 1) {
            mediaElement.volume = vol;
        }
    }

    setMuted(muted: boolean) {
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        if (mediaElement) {
            mediaElement.muted = muted;
        }
    }

    volumeUp(delta: number): void {
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        let currentVolume = mediaElement.volume;
        if (mediaElement) {
            if (currentVolume + delta > 1) {
                this.setVolume(1);
            } else {
                this.setVolume(currentVolume + delta);
            }
        }
    }

    volumeDown(delta: number): void {
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        let currentVolume = mediaElement.volume;
        if (mediaElement) {
            if (currentVolume - delta < 0) {
                this.setVolume(0);
            } else {
                this.setVolume(currentVolume - delta);
            }
        }
    }

    toggleMuted(): void {
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        if (mediaElement) {
            this.setMuted(!mediaElement.muted);
        }
    }

    /**
     * pause the playback of current video. By checking the network state is HAVE_FUTURE_DATA,
     * the player will make a actual call of pause operation or set a pending state to PlayState.PAUSED.
     * This may help to release the sockets holding by Chrome.
     */
    pause(): void {
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        if (mediaElement && mediaElement.readyState >= ReadyState.HAVE_FUTURE_DATA) {
            mediaElement.pause();
        } else {
            this.setPendingState(PlayState.PAUSED);
        }
    }

    play(): void {
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        let rst: Promise<void>;
        if (this._stateSubject.getValue() === PlayState.INITIAL) {
            mediaElement.load();
        }
        if (mediaElement && mediaElement.readyState >= ReadyState.HAVE_FUTURE_DATA) {
            // TODO: We could add some handler for playback start and error situations.
            rst = mediaElement.play();
            rst.then(() => {
                console.log('play start');
            }, (reason) => {
                if (!isExpectedMediaPlayError(reason)) {
                    reportError(reason, { context: 'VideoPlayer.play' });
                }
            })
        } else {
            this.setPendingState(PlayState.PLAYING);
        }
    }

    togglePlayAndPause(): void {
        if (Number.isNaN(this._durationSubject.getValue())) {
            return;
        }
        if (this._pendingState === PlayState.PLAYING || this._stateSubject.getValue() === PlayState.PLAYING) {
            this.pause();
        } else {
            this.play();
        }
    }

    seek(playProgressRatio: number): void {
        const mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        // ended state must be retrieved before set currentTime.
        let isPlayBackEnded = mediaElement.ended;
        let newTime = Math.round(playProgressRatio * mediaElement.duration);
        // set currentTimeSubject manually.
        this._currentTimeSubject.next(newTime);
        mediaElement.currentTime = newTime;
        if (isPlayBackEnded) {
            this.play();
        }
    }

    jumpToPosition(position: number): void {
        this.startPosition = position;
        const mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        console.log(position, mediaElement.duration, mediaElement.readyState);
        if (mediaElement.readyState >= ReadyState.HAVE_METADATA) {
            this._currentTimeSubject.next(position);
            mediaElement.currentTime = position;
            this.play();
        }
    }

    fastForward(time: number): void {
        if (Number.isNaN(this._durationSubject.getValue())) {
            return;
        }
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        let currentTime = mediaElement.currentTime;
        let duration = mediaElement.duration;
        if (currentTime + time > duration) {
            this.seek(1);
        } else {
            this.seek((currentTime + time) / duration);
        }
    }

    fastBackward(time: number): void {
        if (Number.isNaN(this._durationSubject.getValue())) {
            return;
        }
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        let currentTime = mediaElement.currentTime;
        let duration = mediaElement.duration;
        if (currentTime - time < 0) {
            this.seek(0);
        } else {
            this.seek((currentTime - time) / duration);
        }
    }

    toggleFullscreen(): void {
        if (!this.isFullscreen && this.isWebFullscreen) {
            this._setWebFullscreen(false);
        }
        this.fullscreenAPI.toggleFullscreen();
    }

    toggleWebFullscreen(): void {
        const nextState = !this.isWebFullscreen;
        this._setWebFullscreen(nextState);
        if (nextState && this.isFullscreen) {
            this.toggleFullscreen();
        }
        const hostElement = this.videoPlayerRef.nativeElement as HTMLElement;
        if (nextState && typeof document !== 'undefined' && !hostElement.contains(document.activeElement)) {
            this.requestFocus();
        }
        if (this.videoFile && this.videoFile.resolutionW && this.videoFile.resolutionH) {
            this.togglePlayerDimension(hostElement);
        } else if (this.isWebFullscreen) {
            hostElement.style.removeProperty('width');
            hostElement.style.removeProperty('height');
        }
    }

    exitWebFullscreen(): void {
        if (!this.isWebFullscreen) {
            return;
        }
        this.toggleWebFullscreen();
    }

    toggleTheaterMode(): void {
        this.isTheaterMode = !this.isTheaterMode;
        this._persistStorage.setItem(CorePlayer.THEATER_MODE, String(this.isTheaterMode));
    }

    observeContainer(containerElement: HTMLElement | null): void {
        if (this._containerResizeObserver) {
            this._containerResizeObserver.disconnect();
            this._containerResizeObserver = null;
        }
        this._lastObservedContainerWidth = 0;
        if (containerElement && typeof ResizeObserver !== 'undefined') {
            this._containerResizeObserver = new ResizeObserver((entries) => {
                if (this.isPortrait || this.isFloatPlay) {
                    return;
                }
                const entry = entries[0];
                if (!entry) {
                    return;
                }
                const width = Math.round(entry.contentRect.width);
                if (width > 0 && width !== this._lastObservedContainerWidth) {
                    this._lastObservedContainerWidth = width;
                    if (this._viewInitialized && this.videoFile && this.videoFile.resolutionW && this.videoFile.resolutionH) {
                        this.togglePlayerDimension(this.videoPlayerRef.nativeElement as HTMLElement);
                    }
                }
            });
            this._containerResizeObserver.observe(containerElement);
        }
    }

    toggleFloatPlay(): void {
        this.isFloatPlay = !this.isFloatPlay;
        if (this.isFloatPlay && this.isWebFullscreen) {
            this._setWebFullscreen(false);
        }
        const hostElement = this.videoPlayerRef.nativeElement as HTMLElement;
        this.togglePlayerDimension(hostElement);
        // remove current controls
        const controlRef = this.controlContainer.get(0);
        this.controlContainer.remove(0);
        const controlElement = (controlRef as EmbeddedViewRef<any>).rootNodes[0] as HTMLElement;
        controlElement.parentNode?.removeChild(controlElement);
        // const containerElement = this.controlContainer.element.nativeElement as HTMLElement;
        if (this.isFloatPlay) {
            const componentRef = this.controlContainer.createComponent<FloatControlsComponent>(FloatControlsComponent, {injector: this.controlContainer.injector});
            componentRef.instance.videoTitle = `${this.bangumiName} ${this.episodeNo}`;
        } else {
            // TODO isMobileDevice is somewhat confusion. we should use isTouchDevice
            if (VideoPlayerHelpers.isMobileDevice()) {
                this.controlContainer.createComponent<VideoTouchControls>(VideoTouchControls, {injector: this.controlContainer.injector});
            } else {
                this.controlContainer.createComponent<VideoControls>(VideoControls, {injector: this.controlContainer.injector});
            }
        }
    }

    requestFocus(): void {
        let hostElement = this.videoPlayerRef.nativeElement as HTMLElement;
        hostElement.focus();
    }

    openHelpDialog(): void {
        let dialogRef;

        if (this.fullscreenAPI.isFullscreen || this.isWebFullscreen) {
            dialogRef = this._dialogService.open(VideoPlayerHelpDialog, {
                stickyDialog: false,
                backdrop: true
            }, this.controlContainer);
        } else {
            dialogRef = this._dialogService.open(VideoPlayerHelpDialog, {stickyDialog: false, backdrop: true});
        }
        this._subscription.add(
            dialogRef.afterClosed()
                .subscribe(() => {
                    this.requestFocus();
                })
        );
    }

    playNextEpisode(): void {
        this.onPlayNextEpisode.emit(this.nextEpisodeId);
    }

    /**
     * Invoked by VideoPlayerService
     */
    setData(episode: Episode,
            bangumi: Bangumi,
            nextEpisode: Episode,
            videoFile: VideoFile,
            startPosition: number): void {
        let lastVideoFileId;
        if (this.videoFile) {
            lastVideoFileId = this.videoFile.id;
        }

        this.bangumiName = bangumi.nameCn || bangumi.name;
        this.episodeNo = episode.episodeNo;
        this.nextEpisodeId = nextEpisode.id;
        this.nextEpisodeName = nextEpisode.name;
        this.nextEpisodeNameCN = nextEpisode.nameCn;
        this.videoFile = videoFile;
        this.lastPlayedPosition = startPosition;
        // Initial metadata is set before view attachment; this handles a new VideoFile on an existing player.
        if (this._viewInitialized && this.videoFile.resolutionW && this.videoFile.resolutionH) {
            this.togglePlayerDimension(this.videoPlayerRef.nativeElement as HTMLElement);
        }
        // auto jump to last position when user config enables this feature,
        // otherwise start from the beginning and popup an overlay to ask user whether to jump to lastPosition
        const autoPlayFromLastPosition = this._persistStorage.getItem(CorePlayer.AUTO_PLAY_FROM_LAST_POSITION, 'false');
        if (lastVideoFileId !== videoFile.id) {
            this.subtitles?.setTracks(videoFile.subtitleTracks);
            if (autoPlayFromLastPosition === 'true' && this.videoFile.duration && this.lastPlayedPosition < this.videoFile.duration - 1) {
                this.startPosition = this.lastPlayedPosition;
            } else {
                this.startPosition = 0;
            }
            this._resetPlayer();
        } else {
            this.startPosition = startPosition;
        }
    }

    /**
     * Loads a playback URL without changing the canonical VideoFile metadata or player dimensions.
     */
    loadMediaUrl(playbackUrl: string, startPosition: number): void {
        this.startPosition = startPosition;
        this.mediaUrl = playbackUrl;
        this.mediaType = 'video/' + VideoPlayerHelpers.getExtname(this.videoFile.url);
        this._changeDetector.detectChanges();
        const mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        mediaElement.load();
        this.play();
    }

    ngOnInit(): void {
        this.isTheaterMode = this._persistStorage.getItem(CorePlayer.THEATER_MODE, 'false') === 'true';
        this._subscription.add(
            this._persistStorage.subscribe(CorePlayer.THEATER_MODE)
                .subscribe((val) => {
                    this.isTheaterMode = val === 'true';
                    if (this._viewInitialized && this.videoFile && this.videoFile.resolutionW && this.videoFile.resolutionH) {
                        setTimeout(() => {
                            this.togglePlayerDimension(this.videoPlayerRef.nativeElement as HTMLElement);
                        });
                    }
                })
        );
        if (VideoPlayerHelpers.isMobileDevice()) {
            // TODO: for mobile device, should init a touch controls
            this.controlContainer.createComponent(VideoTouchControls, {injector: this.controlContainer.injector});
        } else {
            this.controlContainer.createComponent(VideoControls, {injector: this.controlContainer.injector});
        }
        // this is not content related. so can be determined here.
        this.isPortrait = VideoPlayerHelpers.isPortrait();
    }

    ngAfterViewInit(): void {
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        let hostElement = this.videoPlayerRef.nativeElement as HTMLElement;
        this._viewInitialized = true;
        this.subtitles = new VideoSubtitles(mediaElement, () => {
            this._toast.makeText().show('字幕加载失败，可在播放设置中重试。');
        });
        this.subtitles.setTracks(this.videoFile?.subtitleTracks);
        this._videoCapture.registerVideoElement(mediaElement as HTMLVideoElement);

        // init fullscreen API
        this.fullscreenAPI = new FullScreenAPI(mediaElement, hostElement);
        this.fullscreenAPI.onChangeFullscreen.subscribe(isFullscreen => {
            this.isFullscreen = isFullscreen;
            if (isFullscreen && this.isWebFullscreen) {
                this._setWebFullscreen(false);
            }
            if (this.videoFile && this.videoFile.resolutionW && this.videoFile.resolutionH) {
                this.togglePlayerDimension(hostElement);
            }
        });

        // init shortcuts
        this.shortcuts = new VideoPlayerShortcuts(hostElement, this, this._videoCapture);

        this._subscription.add(
            merge(
                observableFromEvent(window, 'resize'),
                this.fullscreenAPI.onChangeFullscreen)
            .pipe(
                filter(() => {
                    return Boolean(this.videoFile && this.videoFile.resolutionW && this.videoFile.resolutionH);
                }),)
                .subscribe(() => {
                    this.togglePlayerDimension(hostElement);
                })
        );

        if (hostElement.parentElement && hostElement.parentElement.classList.contains('theater-backdrop')) {
            this.observeContainer(hostElement.parentElement);
        }

        if (this.videoFile && this.videoFile.resolutionW && this.videoFile.resolutionH) {
            this.togglePlayerDimension(hostElement);
        }

        this._subscription.add(
            observableFromEvent(mediaElement, 'durationchange')
                .subscribe(() => {
                    let duration = mediaElement.duration;
                    this._durationSubject.next(duration);
                    this.onDurationUpdate.emit(duration);
                })
        );
        this._subscription.add(
            observableFromEvent(mediaElement, 'loadedmetadata')
                .subscribe(() => {
                    if (this.startPosition) {
                        mediaElement.currentTime = this.startPosition;
                    }

                })
        );
        this._subscription.add(
            observableFromEvent(mediaElement, 'timeupdate')
                .subscribe(() => {
                    let currentTime = mediaElement.currentTime;
                    this._currentTimeSubject.next(currentTime);
                    this.onProgress.next(currentTime);
                })
        );
        this._subscription.add(
            observableFromEvent(mediaElement, 'progress')
                .subscribe(() => {
                    let end = mediaElement.buffered.length - 1;
                    if (end >= 0) {
                        this._buffered.next(mediaElement.buffered.end(end));
                    }
                })
        );
        this._subscription.add(
            observableFromEvent(mediaElement, 'play')
                .subscribe(() => {
                    this._stateSubject.next(PlayState.PLAYING);
                })
        );
        this._subscription.add(
            observableFromEvent(mediaElement, 'pause')
                .subscribe(() => {
                    this._stateSubject.next(PlayState.PAUSED);
                })
        );
        this._subscription.add(
            observableFromEvent(mediaElement, 'ended')
                .subscribe(
                    () => {
                        this._stateSubject.next(PlayState.PLAY_END);
                    }
                )
        );
        this._subscription.add(
            observableFromEvent(mediaElement, 'seeking')
                .subscribe(() => {
                    this._seeking.next(true);
                })
        );
        this._subscription.add(
            observableFromEvent(mediaElement, 'seeked')
                .subscribe(() => {
                    this._seeking.next(false);
                })
        );
        this._subscription.add(
            observableFromEvent(mediaElement, 'volumechange')
                .subscribe(() => {
                    this._volume.next(mediaElement.volume);
                    this._muted.next(mediaElement.muted);
                })
        );
        this._subscription.add(
            observableFromEvent(mediaElement, 'canplay')
                .subscribe(() => {
                    this.lagged.emit(false);
                    this.watchForWaiting();
                    if (this._pendingState !== PlayState.INVALID) {
                        switch (this._pendingState) {
                            case PlayState.PLAYING:
                                mediaElement.play()
                                    .then(() => {
                                        console.log('play start');
                                    }, (reason) => {
                                        if (!isExpectedMediaPlayError(reason)) {
                                            reportError(reason, { context: 'VideoPlayer.playPendingOnCanPlay' });
                                        }
                                    });
                                this.setPendingState(PlayState.INVALID);
                                break;
                            case PlayState.PAUSED:
                                mediaElement.pause();
                                this.setPendingState(PlayState.INVALID);
                                break;
                            // no default
                        }
                    }
                })
        );

        // focus this element
        this.requestFocus();
    }

    ngOnDestroy(): void {
        this.subtitles?.clear();
        this._setWebFullscreen(false);
        this.observeContainer(null);
        this._subscription.unsubscribe();
        this._videoCapture.unregisterVideoElement();
        this.shortcuts.destroy();
    }

    ngOnChanges(changes: SimpleChanges): void {
        if ('videoFile' in changes) {
            this.subtitles?.setTracks(this.videoFile.subtitleTracks);
            this._initiatePlayer();
        }
    }

    private _initiatePlayer(): void {
        this.loadMediaUrl(this.videoFile.url, this.startPosition);
    }

    private _resetPlayer(): void {
        this._currentTimeSubject.next(0);
        this._durationSubject.next(NaN);
        this._stateSubject.next(PlayState.INITIAL);
        this._pendingStateSubject.next(PlayState.INVALID);
        this._buffered.next(0);
    }

    private watchForWaiting(): void {
        let mediaElement = this.mediaRef.nativeElement as HTMLMediaElement;
        this._waitingSubscription.unsubscribe();
        this._waitingSubscription = observableInterval(100).pipe(
            map(() => {
                return mediaElement.readyState < ReadyState.HAVE_FUTURE_DATA;
            }),
            filter(waiting => !waiting),
            timeout(this._tolerateWaitingTime),)
            .subscribe(() => {
            }, () => {
                this.lagged.emit(true);
                if (this._tolerateWaitingTime < MAX_TOLERATE_WAITING_TIME) {
                    this._tolerateWaitingTime += 500;
                }
            });
    }

    /**
     * measure the required size base on viewport size and video resolution.
     * The applied size may not necessarily the same
     * @returns {{width: number; height: number}}
     */
    private measurePlayerSize(): {width: number, height: number} {
        let viewportWidth = document.documentElement.clientWidth;
        let viewportHeight = document.documentElement.clientHeight;
        let hostElement = this.videoPlayerRef?.nativeElement as HTMLElement | undefined;
        let parentElement = hostElement?.parentElement;
        let availableWidth = viewportWidth;
        if (!this.isFloatPlay && !this.isPortrait && parentElement && parentElement.classList.contains('theater-backdrop')) {
            let containerWidth = parentElement.clientWidth;
            if (containerWidth > 0) {
                availableWidth = Math.min(viewportWidth, containerWidth);
            }
        }
        let videoWidth = this.videoFile.resolutionW;
        let videoHeight = this.videoFile.resolutionH;
        // space below the video
        const preserveHeight = 129;
        const navbarHeight = 50;
        // y + 109 <= viewportHeight
        // x <= availableWidth
        // x / y = videoWidth / videoHeight
        let playerWidth, playerHeight;
        let theaterHeight = Math.max(240, viewportHeight - navbarHeight - preserveHeight);
        let theaterSpaceRatio = availableWidth / theaterHeight;
        let videoRatio = videoWidth / videoHeight;
        if (theaterSpaceRatio > videoRatio) {
            playerHeight = theaterHeight;
            playerWidth = videoRatio * playerHeight;
        } else {
            playerWidth = availableWidth;
            playerHeight = playerWidth / videoRatio;
        }
        return {width: Math.round(playerWidth), height: Math.round(playerHeight)};
    }

    private togglePlayerDimension(hostElement: HTMLElement): void {
        let {width, height} = this.measurePlayerSize();
        // for those portrait screen like most mobile devices, we don't apply a PIP style float play
        if (this.isFloatPlay) {
            this.playerMeasuredWidth = width * FLOAT_PLAYER_SCALE_RATIO;
            this.playerMeasuredHeight = height * FLOAT_PLAYER_SCALE_RATIO;
        } else {
            this.playerMeasuredWidth = width;
            this.playerMeasuredHeight = height;
        }
        this.onPlayerDimensionChanged.emit([this.playerMeasuredWidth, this.playerMeasuredHeight]);
        if (!this.isFullscreen && !this.isWebFullscreen && !!this.playerMeasuredWidth && !!this.playerMeasuredHeight) {
            hostElement.style.width = `${this.playerMeasuredWidth}px`;
            hostElement.style.height = `${this.playerMeasuredHeight}px`;
        } else {
            hostElement.style.removeProperty('width');
            hostElement.style.removeProperty('height');
        }
    }

    private _setWebFullscreen(enabled: boolean): void {
        if (this.isWebFullscreen === enabled) {
            return;
        }
        this.isWebFullscreen = enabled;
        this._changeDetector.markForCheck();
        if (typeof document === 'undefined' || !document.documentElement) {
            return;
        }
        if (enabled) {
            this._previousDocumentOverflow = document.documentElement.style.overflow;
            document.documentElement.style.overflow = 'hidden';
        } else {
            if (this._previousDocumentOverflow) {
                document.documentElement.style.overflow = this._previousDocumentOverflow;
            } else {
                document.documentElement.style.removeProperty('overflow');
            }
            this._previousDocumentOverflow = null;
        }
    }
}
