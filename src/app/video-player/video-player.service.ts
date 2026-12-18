import {
    ApplicationRef,
    ComponentRef, createComponent,
    ElementRef,
    Injectable,
} from '@angular/core';
import { PRIMARY_OUTLET, Router } from '@angular/router';
import { Observable, Subject, Subscription, throttleTime } from 'rxjs';
import { interval as observableInterval } from 'rxjs';
import { filter, map, switchMap, take, tap } from 'rxjs/operators';
import { Bangumi, Episode } from '../entity';
import { VideoFile } from '../entity/video-file';
import { WatchProgress } from '../entity/watch-progress';
import { MIN_WATCHED_PERCENTAGE } from '../home/play-episode/play-episode.component';
import { WatchService } from '../home/watch.service';
import { PersistStorage } from '../user-service';
import { getComponentRootNode, VideoPlayerHelpers } from './core/helpers';
import { FloatPlayer } from './core/settings';
import { PlayState } from './core/state';
import { FLOAT_PLAYER_SCALE_RATIO, VideoPlayer } from './video-player.component';
import { FavoriteStatus } from '../entity/FavoriteStatus';
import { Favorite } from '../entity/Favorite';
import { PlaybackRoutingService } from './routing/playback-routing.service';
import { ResolvedMediaRoute } from './routing/playback-routing.models';

@Injectable({
    providedIn: 'root'
})
export class VideoPlayerService {
    private _currentViewContainer: ElementRef;
    private _videoPlayerComponentRef: ComponentRef<VideoPlayer>;

    /**
     * must unsubscribe when VideoPlayer destroyed.
     */
    private _videoPlayerSubscription: Subscription;

    private _state: number = PlayState.INITIAL;
    private _pendingState: number = PlayState.INVALID;

    private _episode: Episode;
    private _bangumi: Bangumi;
    private _nextEpisode: Episode;
    private _videoFileId: string;
    private _canonicalVideoFile: VideoFile;
    private _routeResolutionSubscription = new Subscription();
    private _routeResolutionGeneration = 0;
    private _autoFloatPlayWhenScroll: boolean;
    private _autoFloatPlayWhenLeave: boolean;

    private _watchStatusChanges = new Subject<Episode>();
    private _bangumiFavoriteChanges = new Subject<Bangumi>();
    private _playNextEpisode = new Subject<string>();
    private _playerMeasuredWidth: number;
    private _playerMeasuredHeight: number;

    /*  */
    private _onScrolling = new Subject<boolean>();

    isPortrait: boolean;

    get onScrolling(): Observable<boolean> {
        return this._onScrolling.asObservable();
    }

    get onPlayNextEpisode(): Observable<string> {
        return this._playNextEpisode.asObservable();
    }

    get isFloating(): boolean {
        if (!this._videoPlayerComponentRef) {
            return false;
        }
        return this._videoPlayerComponentRef.instance.isFloatPlay;
    }

    constructor(private _appRef: ApplicationRef,
                private _watchService: WatchService,
                private _router: Router,
                private _persistent: PersistStorage,
                private _playbackRouting: PlaybackRoutingService) {
        this._persistent.subscribe(FloatPlayer.AUTO_FLOAT_WHEN_SCROLL)
            .subscribe(v => {
                this._autoFloatPlayWhenScroll = v === 'true';
            });
        this._persistent.subscribe(FloatPlayer.AUTO_FLOAT_WHEN_LEAVE)
            .subscribe(v => {
                this._autoFloatPlayWhenLeave = v === 'true';
            });
        this._autoFloatPlayWhenScroll = this._persistent.getItem(FloatPlayer.AUTO_FLOAT_WHEN_SCROLL, 'true') === 'true';
        this._autoFloatPlayWhenLeave = this._persistent.getItem(FloatPlayer.AUTO_FLOAT_WHEN_LEAVE, 'true') === 'true';
        this._playbackRouting.preferenceChanged
            .subscribe(() => {
                if (this._canonicalVideoFile && this._videoPlayerComponentRef) {
                    this._resolveAndApplyRoute(
                        this._canonicalVideoFile,
                        this._currentPlaybackPosition()
                    );
                }
            });
    }

    public onLoadAndPlay(container: ElementRef,
                         episode: Episode,
                         bangumi: Bangumi,
                         nextEpisode: Episode,
                         videoFile: VideoFile): void {
        this.isPortrait = VideoPlayerHelpers.isPortrait();
        if (container && !this.isPortrait) {
            const containerElement = container.nativeElement as HTMLElement;
            containerElement.style.removeProperty('width');
            containerElement.style.removeProperty('height');
        }
        const lastContainer = this._currentViewContainer;
        this._currentViewContainer = container;
        const sameVideoFile = this._episode
            && this._episode.id === episode.id
            && this._videoFileId === videoFile.id;
        const startPosition = this._initialPlaybackPosition(episode);
        if (!sameVideoFile) {
            this._prepareData(episode, bangumi, nextEpisode, videoFile);
        }
        // create video player component if not exists.
        let playerCreated = false;
        if (!this._videoPlayerComponentRef) {
            this._createNewPlayer(startPosition);
            playerCreated = true;
        } else {
            this._videoPlayerComponentRef.instance.isPortrait = this.isPortrait;
        }
        if (this._videoPlayerComponentRef.instance.isFloatPlay) {
            if (lastContainer !== container) {
                this._reAttachPlayer();
            }
            this.leaveFloatPlay(false, true);
        }
        if (!sameVideoFile) {
            const videoPlayer = this._videoPlayerComponentRef.instance;
            if (!playerCreated) {
                videoPlayer.setData(
                    this._episode,
                    this._bangumi,
                    this._nextEpisode,
                    this._canonicalVideoFile,
                    startPosition
                );
            }
            this._resolveAndApplyRoute(videoFile, videoPlayer.startPosition);
        }
    }

    /**
     * When a video player container is destroyed, this method is called by play-episode component
     * if the video playback state is playing, we enter a float play state, otherwise just destroy the player
     */
    public onContainerDestroyed(): void {
        if ((this._state != PlayState.PLAYING && this._pendingState != PlayState.PLAYING) || !this._autoFloatPlayWhenLeave ) {
            this.onDestroy();
        } else {
            if (this.isPortrait && this._isFloatPlayerTooSmall()) {
                // just do not create float player when screen is too small.
                this.onDestroy();
            } else {
                const videoPlayerElement = getComponentRootNode(this._videoPlayerComponentRef);
                const containerElement = this._currentViewContainer.nativeElement as HTMLElement;
                this._videoPlayerComponentRef.instance.observeContainer(null);
                containerElement.removeChild(videoPlayerElement);
                document.body.appendChild(videoPlayerElement);
                this._currentViewContainer = null;
                this.enterFloatPlay();
            }
        }
    }

    /**
     * enter the float play state
     * this method may be invoked by PlayEpisode component directly without container destroyed.
     */
    public enterFloatPlay(): void {
        if (this._state !== PlayState.PLAYING
            && this._pendingState !== PlayState.PLAYING) {
            return;
        }
        const videoPlayer = this._videoPlayerComponentRef.instance;
        if (videoPlayer.isFloatPlay) {
            return;
        }
        if (this._currentViewContainer && (videoPlayer.isFullscreen || videoPlayer.isWebFullscreen)) {
            return;
        }
        if (this._currentViewContainer && !this._autoFloatPlayWhenScroll) {
            return;
        }
        // const lastMeasuredPlayerWidth = videoPlayer.playerMeasuredWidth;
        const lastMeasuredPlayerHeight = videoPlayer.playerMeasuredHeight;
        // apply size styles for container for the case container not destroyed
        if (this._currentViewContainer && !this.isPortrait) {
            const containerElement = this._currentViewContainer.nativeElement as HTMLElement;
            // containerElement.style.width = `${lastMeasuredPlayerWidth}px`;
            containerElement.style.height = `${lastMeasuredPlayerHeight}px`;
        }
        videoPlayer.toggleFloatPlay();
    }

    /**
     * leave the float play state,
     * this method may be invoked by PlayEpisode component directly without container destroyed.
     */
    public leaveFloatPlay(checkUrl: boolean, skipScroll: boolean): void {
        if (checkUrl) {
            const tree = this._router.parseUrl(window.location.pathname);
            const children = tree.root.children[PRIMARY_OUTLET];
            if (!children) {
                this._router.navigateByUrl(`/play/${this._episode.id}?video_id=${this._videoFileId}`);
                return;
            }
            const urlSegments = children.segments;
            if (urlSegments[0].path !== 'play'
                || urlSegments[1].path !== this._episode.id
                || (tree.queryParams['video_id'] && tree.queryParams['video_id'] !== this._videoFileId)) {
                this._router.navigateByUrl(`/play/${this._episode.id}?video_id=${this._videoFileId}`);
                return;
            }
        }
        const videoPlayer = this._videoPlayerComponentRef.instance;
        if (!videoPlayer.isFloatPlay) {
            return;
        }
        if (this._currentContainerIsPlayEpisode() && !skipScroll) {
            this._scrollToTop();
            return;
        }
        videoPlayer.toggleFloatPlay();
        if (this._currentViewContainer && !this.isPortrait) {
            // remove size styles
            const containerElement = this._currentViewContainer.nativeElement as HTMLElement;
            // containerElement.style.removeProperty('width');
            containerElement.style.removeProperty('height');
        }
    }

    public closeFloatPlayer() {
        if (this._currentContainerIsPlayEpisode()) {
            // if currently in PlayEpisode component, disable auto float until user enable.
            this._persistent.setItem(FloatPlayer.AUTO_FLOAT_WHEN_SCROLL, 'false');
            this.leaveFloatPlay(false, true);
            return;
        }
        this.onDestroy();
    }

    public requestFocus(): void {
        const videoPlayer = this._videoPlayerComponentRef.instance;
        videoPlayer.requestFocus();
    }

    /**
     * When a video player needed destroyed, all its related resources need release.
     * This is not the lifecycle callback of the service.
     */
    public onDestroy() {
        this._routeResolutionSubscription.unsubscribe();
        this._routeResolutionGeneration++;
        this._playbackRouting.setActiveCanonicalUrl(null);
        this._unloadCurrentPlayer();
        this._currentViewContainer = null;
        this._episode = null;
        this._bangumi = null;
        this._nextEpisode = null;
        this._canonicalVideoFile = null;
    }

    private _scrollToTop() {
        const step = 10;
        const totalDistance = document.documentElement.scrollTop;
        const co = totalDistance / ((step - 1) * (step -1));
        this._onScrolling.next(true);
        observableInterval(30).pipe(
            take(step),
            map((t) => {
                return Math.floor(totalDistance - co * t * t);
            }),)
            .subscribe((d) => {
                document.documentElement.scrollTop = d;
            }, () => {}, () => {
                this._videoPlayerComponentRef.instance.toggleFloatPlay();
                if (this._currentViewContainer) {
                    // remove size styles
                    const containerElement = this._currentViewContainer.nativeElement as HTMLElement;
                    // containerElement.style.removeProperty('width');
                    containerElement.style.removeProperty('height');
                }
                this._onScrolling.next(false);
            });
    }

    /**
     * detect whether current container is play episode.
     * @returns {boolean}
     */
    private _currentContainerIsPlayEpisode(): boolean {
        if (!this._currentViewContainer) {
            return false;
        }
        const container = this._currentViewContainer.nativeElement as HTMLElement;
        if (!container){
            return false;
        }
        return container.classList.contains('theater-backdrop');
    }

    private _createNewPlayer(startPosition: number): void {
        if (!this._currentViewContainer) {
            throw new Error('No container available');
        }
        const environmentInjector = this._appRef.injector;
        this._videoPlayerComponentRef = createComponent(VideoPlayer, {environmentInjector});
        this._videoPlayerComponentRef.instance.setData(
            this._episode,
            this._bangumi,
            this._nextEpisode,
            this._canonicalVideoFile,
            startPosition
        );
        this._appRef.attachView(this._videoPlayerComponentRef.hostView);
        const containerElement = this._currentViewContainer.nativeElement as HTMLElement;
        containerElement.appendChild(getComponentRootNode(this._videoPlayerComponentRef));
        this._eventSubscribe();
    }

    private _reAttachPlayer():void {
        const containerElement = this._currentViewContainer.nativeElement as HTMLElement;
        containerElement.appendChild(getComponentRootNode(this._videoPlayerComponentRef));
        this._videoPlayerComponentRef.instance.observeContainer(containerElement);
    }

    private _prepareData(episode: Episode, bangumi: Bangumi, nextEpisode: Episode, videoFile: VideoFile): void {
        this._episode = Object.assign({}, episode);
        this._bangumi = Object.assign({}, bangumi);
        this._nextEpisode = Object.assign({}, nextEpisode);
        this._videoFileId = videoFile.id;
        this._canonicalVideoFile = Object.assign({}, videoFile);
        this._playbackRouting.setActiveCanonicalUrl(videoFile.url);
    }

    private _resolveAndApplyRoute(videoFile: VideoFile,
                              startPosition: number): void {
        const generation = ++this._routeResolutionGeneration;
        this._routeResolutionSubscription.unsubscribe();
        const videoPlayer = this._videoPlayerComponentRef.instance;
        if (videoPlayer.mediaUrl) {
            videoPlayer.pause();
        }
        videoPlayer.loadingSource = true;
        this._routeResolutionSubscription = this._playbackRouting.resolve(videoFile.url)
            .subscribe(route => {
                if (generation !== this._routeResolutionGeneration || !this._videoPlayerComponentRef) {
                    return;
                }
                this._videoPlayerComponentRef.instance.loadingSource = false;
                this._playbackRouting.setActiveRoute(route);
                this._videoPlayerComponentRef.instance.loadMediaUrl(
                    route.playbackUrl,
                    startPosition
                );
            });
    }

    private _initialPlaybackPosition(episode: Episode): number {
        return episode.watchProgress ? episode.watchProgress.lastWatchPosition : 0;
    }

    private _currentPlaybackPosition(): number {
        if (this._videoPlayerComponentRef) {
            return this._videoPlayerComponentRef.instance.currentPosition;
        }
        if (this._episode?.watchProgress) {
            return this._episode.watchProgress.lastWatchPosition;
        }
        return 0;
    }

    private _eventSubscribe() {
        this._videoPlayerSubscription = new Subscription();
        const videoPlayer = this._videoPlayerComponentRef.instance;
        this._videoPlayerSubscription.add(
            videoPlayer.state.subscribe(s => {
                this._state = s;
            })
        );
        this._videoPlayerSubscription.add(
            videoPlayer.pendingState.subscribe(ps => {
                this._pendingState = ps;
            })
        );
        this._videoPlayerSubscription.add(
            videoPlayer.onPlayNextEpisode.subscribe(episodeId => {
                this._playNextEpisode.next(episodeId);
            })
        );
        this._videoPlayerSubscription.add(
            videoPlayer.duration.pipe(
                filter(duration => duration > 0),
                switchMap(duration => {
                    return videoPlayer.currentTime.pipe(
                        map(position => {
                            return {
                                position: position,
                                duration: duration
                            };
                        })
                    );
                }),
                map(({position, duration}) => {
                    // update episode watch progress
                    let isFinished = position / duration >= MIN_WATCHED_PERCENTAGE;
                    if (!this._episode.watchProgress) {
                        this._episode.watchProgress = new WatchProgress();
                        this._episode.watchProgress.bangumi = this._bangumi;
                        this._episode.watchProgress.episode = this._episode;
                        this._episode.watchProgress.watchStatus = WatchProgress.WATCHING;
                        this._watchService.watchProgressChanged.emit(Object.assign({}, this._episode.watchProgress));
                    } else if (this._episode.watchProgress.watchStatus === WatchProgress.WATCHED) {
                        isFinished = true;
                    }
                    this._episode.watchProgress.lastWatchPosition = position;
                    const percentage = position / duration;
                    if (this._episode.watchProgress.watchStatus !== WatchProgress.WATCHED
                        && isFinished) {
                        this._episode.watchProgress.watchStatus = WatchProgress.WATCHED;
                    }
                    return {
                        position: position,
                        percentage: percentage,
                        isFinished: isFinished
                    };
                }),
                throttleTime(1000))
                .subscribe(({position, percentage, isFinished}) => {
                    this._watchService.updateWatchProgress(this._bangumi.id, this._episode.id, position, percentage, isFinished);
                })
        );

        this._videoPlayerSubscription.add(
            videoPlayer.onPlayerDimensionChanged.pipe(
                filter(dimen => dimen && dimen.length == 2 && dimen[0] > 0 && dimen[1] > 0))
                .subscribe(dimen => {
                    this._playerMeasuredWidth = dimen[0];
                    this._playerMeasuredHeight = dimen[1];
                    if (this._currentViewContainer && this.isPortrait) {
                        const containerElement = this._currentViewContainer.nativeElement as HTMLElement;
                        containerElement.style.width = `${this._playerMeasuredWidth}px`;
                        containerElement.style.height = `${this._playerMeasuredHeight}px`;
                    }
                })
        );
    }

    private _unloadCurrentPlayer() {
        this._videoPlayerSubscription.unsubscribe();
        this._appRef.detachView(this._videoPlayerComponentRef.hostView);
        if (this._currentViewContainer) {
            const containerElement = this._currentViewContainer.nativeElement as HTMLElement;
            containerElement.removeChild(getComponentRootNode(this._videoPlayerComponentRef));
        }
        this._state = PlayState.INITIAL;
        this._pendingState = PlayState.INVALID;
        this._videoPlayerComponentRef.destroy();
        this._videoPlayerComponentRef = null;
    }

    private _isFloatPlayerTooSmall(): boolean {
        const scaledPlayerWidth = this._playerMeasuredWidth * FLOAT_PLAYER_SCALE_RATIO;
        const testStr = 'xaxaxaxaxaxaxaxaxa';
        const dv = document.createElement('div');
        //font-size: 1.2rem;
        //padding: 0.1em 1em;
        //white-space: nowrap;
        dv.style.fontSize = '1.2rem';
        dv.style.padding = '0.1em 1em';
        dv.style.whiteSpace = 'nowrap';
        dv.style.position = 'absolute';
        dv.style.top = '-1.2rem';
        dv.textContent = testStr;
        document.body.appendChild(dv);
        const rect =  dv.getBoundingClientRect();
        document.body.removeChild(dv);
        return rect.width > scaledPlayerWidth;
    }
}
