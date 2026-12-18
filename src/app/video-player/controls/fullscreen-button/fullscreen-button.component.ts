import {Component, HostListener, Input, ChangeDetectionStrategy} from '@angular/core';
import {VideoPlayer} from '../../video-player.component';
import { NgClass } from '@angular/common';
@Component({
    selector: 'video-fullscreen-button',
    template: `<i class="icon" [ngClass]="{expand: !isFullscreen, compress: isFullscreen}" [title]="tooltip"></i>`,
    styles: [`
        :host {
            display: inline-block;
            box-sizing: border-box;
            flex: 0 0 auto;
            margin-left: 0.5rem;
            margin-right: 0.5rem;
            padding: 0.4rem;
            cursor: pointer;
            line-height: 1;
        }
    `],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass]
})
export class VideoFullscreenButton {

    @Input()
    controlVisibleState: boolean;

    get tooltip(): string {
        return this.isFullscreen ? '退出全屏' : '全屏';
    }

    get isFullscreen() {
        if (this._videoPlayer) {
            return this._videoPlayer.isFullscreen;
        }
        return false;
    }

    constructor(private _videoPlayer: VideoPlayer) {
    }

    @HostListener('click', ['$event'])
    onClick(event: Event) {
        event.preventDefault();
        event.stopPropagation();
        if (!this.controlVisibleState) {
            return;
        }
        this._videoPlayer.toggleFullscreen();
    }
}
