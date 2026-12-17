import {
  Component, Input, OnChanges, OnDestroy, OnInit, Optional, SimpleChanges,
  ViewEncapsulation,
  ChangeDetectionStrategy
} from '@angular/core';
import { DARK_THEME, DarkThemeService, InfiniteList, SCROLL_STATE, UIResponsiveImageWrapper } from '@irohalab/deneb-ui';
import { Subscription } from 'rxjs';
import { ImageLoadingStrategy } from '../../home/bangumi-card/image-loading-strategy.service';
import { BangumiCardItem } from '../../entity/admin/BangumiSearchResult';
import { NgClass } from '@angular/common';

const IMAGE_LOAD_DELAY = 1000;

export const CARD_HEIGHT_REM = 16;

@Component({
    selector: 'bangumi-card',
    templateUrl: './bangumi-card.html',
    styleUrls: ['./bangumi-card.less'],
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass, UIResponsiveImageWrapper]
})
export class BangumiCard implements OnInit, OnChanges, OnDestroy{
    private _subscription = new Subscription();
    private _imageLoadDelayTimerId: number;

    @Input()
    showAddedTag: boolean;

    @Input()
    bangumi: BangumiCardItem;

    @Input()
    isInit: boolean;

    @Input()
    index: number;

    scrollState: SCROLL_STATE;
    imageLoaded: boolean = false;

    lazy: boolean;

    imageUrl: string;

    isDarkTheme: boolean;

    constructor(@Optional() private _infiniteList: InfiniteList,
                private _darkThemeService: DarkThemeService,
                private _imageLoadingStrategy: ImageLoadingStrategy) {
        this.lazy = !!_infiniteList;
    }

    ngOnChanges(changes: SimpleChanges): void {
        if ('bangumi' in changes && changes['bangumi'].currentValue) {
            if (changes['bangumi'].currentValue !== changes['bangumi'].previousValue) {
                this.imageLoaded = false;
            }
            this.checkIfCanloadImage();
        }
    }

    ngOnInit(): void {
        this._subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => {this.isDarkTheme = theme === DARK_THEME;})
        );
        if (this.lazy) {
            this._subscription.add(
                this._infiniteList.scrollStateChange
                    .subscribe(
                        (state) => {
                            this.scrollState = state;
                            if (state === SCROLL_STATE.SCROLLING) {
                                this.checkIfCanloadImage();
                            } else if (state === SCROLL_STATE.IDLE) {
                                this.checkIfCanloadImage();
                            }
                        }
                    )
            );
        }
    }

    ngOnDestroy(): void {
        this._subscription.unsubscribe();
    }

    onImageLoad() {
        if (this.bangumi.coverImage) {
            this._imageLoadingStrategy.addLoadedUrl(this.bangumi.coverImage.url);
        }
    }

    private checkIfCanloadImage() {
        if (this.imageLoaded || !this.isInit || !this.bangumi || !this.bangumi.coverImage) {
            return;
        }
        if (!this.lazy) {
            this.imageUrl = this.bangumi.coverImage.url;
            return;
        }
        this.imageUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVQI12NgYAAAAAMAASDVlMcAAAAASUVORK5CYII=';
        if (this._imageLoadingStrategy.hasLoaded(this.bangumi.coverImage.url)) {
            this.imageUrl = this.bangumi.coverImage.url;
        }
        if (this.scrollState === SCROLL_STATE.IDLE) {
            this._imageLoadDelayTimerId = window.setTimeout(() => {
                this.imageUrl = this.bangumi.coverImage.url;
            }, IMAGE_LOAD_DELAY);
        } else if (this.scrollState === SCROLL_STATE.SCROLLING) {
            clearTimeout(this._imageLoadDelayTimerId);
        }
    }
}
