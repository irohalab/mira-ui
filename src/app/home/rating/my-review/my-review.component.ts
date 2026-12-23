import {
  Component,
  ElementRef,
  EventEmitter, HostBinding,
  Input,
  OnChanges, OnDestroy, OnInit, Output,
  ViewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import { RATING_COLOR, RATING_TEXT } from '../rating.component';
import { DARK_THEME, DarkThemeService, UIToast, UIToastComponent, UIToastRef } from '@irohalab/deneb-ui';
import { Subscription } from 'rxjs';
import { Favorite } from '../../../entity/Favorite';
import { NgClass } from '@angular/common';
import { Home } from '../../home.component';

@Component({
    selector: 'my-review',
    templateUrl: './my-review.html',
    styleUrls: ['./my-review.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass]
})
export class MyReviewComponent implements OnChanges, OnInit, OnDestroy {
    private _subscription = new Subscription();
    private _toastRef: UIToastRef<UIToastComponent>;
    private measureTimer?: number;

    @Input()
    favorite: Favorite;

    expanded = false;
    needTrimText = false;

    @HostBinding('class.dark-theme')
    isDarkTheme: boolean;

    @Output()
    editReview = new EventEmitter<any>();

    @ViewChild('reviewText') reviewTextRef?: ElementRef<HTMLElement>;

    get ratingScore(): string {
        if (!this.favorite.rating) {
            return '0.0';
        }
        if (Math.floor(this.favorite.rating) === this.favorite.rating) {
            return this.favorite.rating + '.0';
        }
        return this.favorite.rating + '';
    }

    get ratingColor(): string {
        if (!this.favorite.rating) {
            return RATING_COLOR[0];
        }
        return RATING_COLOR[this.favorite.rating];
    }

    get ratingText(): string {
        if (!this.favorite.rating) {
            return RATING_TEXT[0];
        }
        return RATING_TEXT[this.favorite.rating];
    }

    constructor(toast: UIToast, private _darkThemeService: DarkThemeService) {
        this._toastRef = toast.makeText();
    }

    ngOnDestroy(): void {
        window.clearTimeout(this.measureTimer);
        this._subscription.unsubscribe();
    }

    ngOnInit(): void {
        this._subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
    }

    onClickEditReview() {
        this.editReview.emit('');
    }

    toggleComment(isExpanded: boolean) {
        this.expanded = isExpanded;
    }

    ngOnChanges(): void {
        window.clearTimeout(this.measureTimer);
        this.expanded = false;
        this.needTrimText = false;
        if (this.favorite.reviewComment) {
            this.measureTimer = window.setTimeout(() => {
                const text = this.reviewTextRef?.nativeElement;
                this.needTrimText = !!text && text.scrollHeight > text.clientHeight;
            }, 100);
        }
    }
}
