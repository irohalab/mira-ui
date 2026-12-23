import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, ViewEncapsulation, ChangeDetectionStrategy } from '@angular/core';
import { DARK_THEME, DarkThemeService, UIDialog, UIToast, UIToastComponent, UIToastRef } from '@irohalab/deneb-ui';
import { DefaultMira } from '@irohalab/mira-sdk-angular';
import { Subscription } from 'rxjs';
import { Bangumi } from '../../entity';
import { BANGUMI_TYPE, FAVORITE_LABEL } from '../../entity/constants';
import { EditReviewDialogComponent } from '../rating/edit-review-dialog/edit-review-dialog.component';
import { FavoriteStatus } from '../../entity/FavoriteStatus';
import { FavoriteService } from '../favorite.service';
import { Favorite } from '../../entity/Favorite';
import { filter, finalize, map, switchMap, tap } from 'rxjs/operators';
import { HttpErrorResponse } from '@angular/common/http';
import { extractErrorMessage } from '../../../helpers/http-error-helper';
import { NgClass } from '@angular/common';
import { ConfirmDialogDirective } from '../../confirm-dialog/confirm-dialog.directive';
import { MyReviewComponent } from '../rating/my-review/my-review.component';

@Component({
    selector: 'favorite-chooser',
    templateUrl: './favorite-chooser.html',
    styleUrls: ['./favorite-chooser.less'],
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass, ConfirmDialogDirective, MyReviewComponent]
})
export class FavoriteChooser implements OnChanges, OnInit, OnDestroy {
    private subscription = new Subscription();
    private reviewRequest?: Subscription;
    private _toastRef: UIToastRef<UIToastComponent>;
    FAVORITE_LABEL = FAVORITE_LABEL;
    BANGUMI_TYPE = BANGUMI_TYPE;
    eFavoriteStatus = FavoriteStatus;

    @Input()
    bangumi: Bangumi;

    @Output()
    reloadEpisodes = new EventEmitter<any>();

    isOnSynchronizing: boolean;
    isLoadingReview = false;
    reviewError = '';
    isDarkTheme: boolean;

    lastEventId!: number;

    constructor(private dialog: UIDialog,
                private darkThemeService: DarkThemeService,
                private favoriteService: FavoriteService,
                private catalog: DefaultMira,
                toast: UIToast) {
        this._toastRef = toast.makeText();
    }

    ngOnChanges(): void {
        this.loadReview();
    }

    loadReview(): void {
        this.reviewRequest?.unsubscribe();
        this.reviewError = '';
        const favorite = this.bangumi.favorite;
        if (!favorite || favorite.rating != null || favorite.reviewComment != null) {
            return;
        }

        const itemId = favorite.itemId || this.bangumi.itemId;
        if (!favorite.externalFavoriteId && !itemId) {
            return;
        }

        // Streaming details contain only a favorite summary. Keep its local ID and status for edits.
        const request = favorite.externalFavoriteId
            ? this.catalog.getFavoriteById(favorite.externalFavoriteId).pipe(map(response => response.data))
            : this.catalog.getFavoriteByMainItemId(itemId);
        this.isLoadingReview = true;
        this.reviewRequest = request.pipe(finalize(() => { this.isLoadingReview = false; }))
            .subscribe({
                next: review => {
                    if (review) {
                        this.bangumi.favorite = {...favorite, rating: review.rating, reviewComment: review.reviewComment};
                    }
                },
                error: (err: HttpErrorResponse) => {
                    if (err.status !== 404) {
                        this.reviewError = extractErrorMessage(err) || '加载评价失败。';
                    }
                }
            });
    }

    private setFavorite(favorite: Favorite | null): void {
        this.bangumi.favorite = favorite;
        this.loadReview();
    }

    onEditReview() {
        const dialogRef = this.dialog.open(EditReviewDialogComponent, {backdrop: true, stickyDialog: true});
        dialogRef.componentInstance.bangumi = this.bangumi;
        this.subscription.add(dialogRef.afterClosed().pipe(
            filter(result => !!result),
            switchMap((result: { status: FavoriteStatus, rating: number, reviewComment: string }) => {
                this.isOnSynchronizing = true;
                this.lastEventId = this.favoriteService.getEventId();
                return this.favoriteService.addOrUpdateFavorite({
                    bangumiId: this.bangumi.id,
                    status: result.status,
                    rating: result.rating,
                    review: result.reviewComment,
                    syncToUpstream: true
                }, this.bangumi, this.lastEventId);
            }),)
            .subscribe({
                next: (fav: Favorite) => {
                    this.isOnSynchronizing = false;
                    this.setFavorite(fav);
                },
                error: (err: HttpErrorResponse) => {
                    this._toastRef.show(extractErrorMessage(err));
                    this.isOnSynchronizing = false;
                }
            })
        );
    }

    deleteFavorite() {
        this.isOnSynchronizing = true;
        this.subscription.add(
            this.favoriteService.deleteFavorite(this.bangumi.favorite.id)
                .subscribe({
                    next: () => {
                        this._toastRef.show('已删除收藏');
                        this.isOnSynchronizing = false;
                        this.setFavorite(null);
                    },
                    error: (err: HttpErrorResponse) => {
                        this._toastRef.show(extractErrorMessage(err));
                        this.isOnSynchronizing = false;
                    }
                })
        );
    }

    ngOnInit(): void {
        this.subscription.add(
            this.darkThemeService.themeChange
                .subscribe(theme => {
                    this.isDarkTheme = theme === DARK_THEME;
                })
        );
        this.subscription.add(
            this.favoriteService.favoriteChanged
                .pipe(
                    filter(event => event.id !== this.lastEventId),
                    tap(() => {
                        this.lastEventId = undefined;
                    }))
                .subscribe(event => {
                    if (event.op === 'remove' && this.bangumi.favorite?.id === event.favorite.id) {
                        this.setFavorite(null);
                    } else if (event.op === 'change' && this.bangumi.id === event.favorite.bangumi?.id) {
                        this.setFavorite(event.favorite as Favorite);
                    }
                })
        );
    }

    ngOnDestroy(): void {
        this.reviewRequest?.unsubscribe();
        this.subscription.unsubscribe();
    }
}
