import { animate, keyframes, state, style, transition, trigger, AnimationEvent } from '@angular/animations';
import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  OnInit,
  Self,
  ViewChild,
  ViewContainerRef,
  forwardRef,
  ChangeDetectionStrategy
} from '@angular/core';
import { fromEvent as observableFromEvent, merge, Subject, Subscription } from 'rxjs';

import { filter, retry, tap, timeout } from 'rxjs/operators';
import { PersistStorage } from '../../user-service';
import { CONTROL_FADE_OUT_TIME } from '../core/helpers';
import { PlayList } from "../core/settings";
import { PlayState } from '../core/state';
import { VideoPlayer } from '../video-player.component';
import { NgClass } from '@angular/common';
import { CapturedFrameList } from './captured-frame-list/captured-frame-list.component';
import { VideoNextEpisodeOverlay } from '../next-episode-overlay/next-episode-overlay.component';
import { LastPositionOverlayComponent } from '../last-position-overlay/last-position-overlay.component';
import { VideoPlayerScrubBar } from './scrub-bar/scrub-bar.component';
import { VideoPlayButton } from './play-button/play-button.component';
import { VideoVolumeControl } from './volume-control/volume-control.component';
import { VideoTimeIndicator } from './time-indicator/time-indicator.component';
import { VideoPlayerHelpButton } from './help-button/help-button.component';
import { VideoSubtitleButton } from './subtitle-button/subtitle-button.component';
import { VideoPlayerConfigButton } from './config-button/config-button.component';
import { VideoCaptureButton } from './capture-button/capture-button.component';
import { VideoTheaterButton } from './theater-button/theater-button.component';
import { VideoWebFullscreenButton } from './web-fullscreen-button/web-fullscreen-button.component';
import { VideoFullscreenButton } from './fullscreen-button/fullscreen-button.component';
import { VIDEO_CONTROL_HOST, VideoControlHost } from './control-host';

@Component({
    selector: 'video-controls',
    templateUrl: './controls.html',
    styleUrls: ['./controls.less'],
    animations: [
        trigger('controlBarState', [
            state('in', style({
                transform: 'translateY(0)'
            })),
            state('out', style({
                transform: 'translateY(100%)'
            })),
            transition('in => out', animate('100ms ease-in')),
            transition('out => in', animate('100ms ease-out'))
        ]),
        trigger('reflectState', [
            state('active', style({
                opacity: 1,
                transform: 'scale(2)'
            })),
            state('inactive', style({
                opacity: 0,
                transform: 'scale(1)'
            })),
            transition('inactive => active', animate('500ms ease-in', keyframes([
                style({ opacity: 0.8, transform: 'scale(1)', offset: 0 }),
                style({ opacity: 0.5, transform: 'scale(2)', offset: 0.6 }),
                style({ opacity: 0, transform: 'scale(2)', offset: 1 })
            ]))),
            transition("active => *", [
                style({ opacity: 0 })
            ])
        ])
    ],
    host: {
        '[class.hide-cursor]': '!showControls'
    },
    providers: [{provide: VIDEO_CONTROL_HOST, useExisting: forwardRef(() => VideoControls)}],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass, CapturedFrameList, VideoNextEpisodeOverlay, LastPositionOverlayComponent, VideoPlayerScrubBar, VideoPlayButton, VideoVolumeControl, VideoTimeIndicator, VideoSubtitleButton, VideoPlayerHelpButton, VideoPlayerConfigButton, VideoCaptureButton, VideoTheaterButton, VideoWebFullscreenButton, VideoFullscreenButton]
})
export class VideoControls implements OnInit, OnDestroy, AfterViewInit, VideoControlHost {
    private _subscription = new Subscription();
    private _motion = new Subject();
    private _videoPlayer: VideoPlayer;
    private _preventHide = false;
    private _hasFocusWithin = false;

    private get shouldPreventHide(): boolean {
        return this._preventHide || this._hasFocusWithin;
    }

    private _setShowControls(show: boolean): void {
        if (this.showControls !== show) {
            this.showControls = show;
            this._changeDetector.markForCheck();
        }
    }

    showControls = true;
    readonly configPopoverPlacement = 'top' as const;

    pendingPlayState: number;
    reflectAnimationState: string = 'inactive';

    isPlayEnd: boolean;
    hasNextEpisode: boolean;

    get reflectIconClass(): string {
        switch (this.pendingPlayState) {
            case PlayState.PLAYING:
                return 'play';
            case PlayState.PAUSED:
                return 'pause';
            default:
                return 'play';
        }
    }

    get controlBarState(): string {
        return this.showControls ? 'in' : 'out';
    }

    get isTheaterMode(): boolean {
        return this._videoPlayer ? this._videoPlayer.isTheaterMode : false;
    }

    get isFullscreen(): boolean {
        return this._videoPlayer ? !!this._videoPlayer.isFullscreen : false;
    }

    get isWebFullscreen(): boolean {
        return this._videoPlayer ? !!this._videoPlayer.isWebFullscreen : false;
    }

    onToggleTheater(): void {
        if (this._videoPlayer) {
            this._videoPlayer.toggleTheaterMode();
        }
    }

    onToggleWebFullscreen(): void {
        if (this._videoPlayer) {
            this._videoPlayer.toggleWebFullscreen();
        }
    }

    onControlFocusChange(focused: boolean): void {
        const hostElement = this._hostRef?.nativeElement as HTMLElement | undefined;
        this._hasFocusWithin = focused || !!(
            hostElement
            && typeof document !== 'undefined'
            && document.activeElement
            && hostElement.contains(document.activeElement)
            && document.activeElement !== hostElement
        );
        if (this._hasFocusWithin) {
            this._setShowControls(true);
            this.onMotion();
        } else if (!this._preventHide) {
            this.onMotion();
        }
    }

    @ViewChild('controlWrapper', {read: ViewContainerRef, static: false}) controlWrapper: ViewContainerRef;

    constructor(@Self() private _hostRef: ElementRef,
                private _injector: Injector,
                private _persistStorage: PersistStorage,
                private _changeDetector: ChangeDetectorRef) {
    }

    onClickVideo(event: Event) {
        event.preventDefault();
        // event.stopPropagation();
        this._videoPlayer.requestFocus();
        this._videoPlayer.togglePlayAndPause();
        this.reflectAnimationState = 'active';
    }

    reflectAnimationCallback(event: AnimationEvent) {
        if (event.toState === 'active') {
            this.reflectAnimationState = 'inactive';
        }
    }

    onMotion() {
        this._motion.next(1);
    }

    onControlBarClick(event: Event) {
        event.preventDefault();
        event.stopPropagation();
    }

    onCancelNext() {
        this.hasNextEpisode = false;
    }

    keepShow(keep: boolean) {
        this._preventHide = keep;
        this._setShowControls(keep || this._hasFocusWithin);
    }

    ngOnInit(): void {
        this._videoPlayer = this._injector.get(VideoPlayer);
        this._subscription.add(
            merge(
                this._videoPlayer.pendingState,
                this._videoPlayer.state)
                .subscribe((state) => {
                    this.pendingPlayState = state;
                    if (state === PlayState.PLAY_END) {
                        let autoPlayNext = this._persistStorage.getItem(PlayList.AUTO_PLAY_NEXT, 'true') === 'true';
                        this.hasNextEpisode = !!this._videoPlayer.nextEpisodeId && autoPlayNext;
                        this.isPlayEnd = true;
                    } else {
                        this.isPlayEnd = false;
                    }
                })
        );
    }

    ngAfterViewInit(): void {
        let hostElement = this._hostRef.nativeElement;
        // It’s a Chrome bug that calling mousemove.preventDefault prevents text selection, drag-and-drop,
        // and scrolling (see issue 485892 [https://bugs.chromium.org/p/chromium/issues/detail?id=485892#c7]).
        // The mousemove event is defined as having no default action.
        // Thus, the only standards-compliant way of preventing these default behaviors is to do it on mousedown.
        this._subscription.add(
            observableFromEvent<MouseEvent>(hostElement, 'mousedown')
                .subscribe((event: MouseEvent) => event.preventDefault())
        );
        this._subscription.add(
            observableFromEvent<FocusEvent>(hostElement, 'focusin')
                .subscribe(() => {
                    this._hasFocusWithin = true;
                    this._setShowControls(true);
                    this.onMotion();
                })
        );
        this._subscription.add(
            observableFromEvent<FocusEvent>(hostElement, 'focusout')
                .subscribe((event: FocusEvent) => {
                    const nextFocused = event.relatedTarget as Node | null;
                    this._hasFocusWithin = !!(nextFocused && hostElement.contains(nextFocused));
                    if (!this.shouldPreventHide) {
                        this.onMotion();
                    }
                })
        );
        this._subscription.add(
            observableFromEvent<MouseEvent>(hostElement, 'mouseenter').pipe(
                filter(() => !this.shouldPreventHide))
                .subscribe(
                    () => {
                        this._setShowControls(true);
                    }
                )
        );
        this._subscription.add(
            observableFromEvent(hostElement, 'mouseleave').pipe(
                filter(() => !this.shouldPreventHide))
                .subscribe(
                    () => {
                        this._setShowControls(false);
                    }
                )
        );

        this._subscription.add(
            merge(
                this._motion.asObservable(),
                observableFromEvent(hostElement, 'mousemove'))
                .pipe(
                    timeout(CONTROL_FADE_OUT_TIME),
                    tap(() => {
                        },
                        () => {
                            if (!this.shouldPreventHide) {
                                this._setShowControls(false);
                            }
                        }),
                    retry(),)
                .subscribe(
                    () => {
                        this._setShowControls(true);
                    }
                )
        );
    }

    ngOnDestroy(): void {
        this._subscription.unsubscribe();
    }
}
