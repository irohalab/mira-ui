import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { HomeChild, HomeService } from '../home.service';
import { Bangumi, User } from '../../entity';
import { FAVORITE_LABEL } from '../../entity/constants';
import { Subscription } from 'rxjs';
import { PersistStorage, UserService } from '../../user-service';
import { DARK_THEME, DarkThemeService, UIResponsiveImageWrapper, UIToast, UIToastComponent, UIToastRef } from '@irohalab/deneb-ui';
import { distinctUntilChanged, filter, map, switchMap } from 'rxjs/operators';
import { NgClass } from '@angular/common';
import { RouterLink } from '@angular/router';
import { reportError } from '../../../helpers/error-reporting';
import { AlmanacService } from '../../almanac/almanac.service';
import {
    AlmanacBangumiRecommend,
    AlmanacImageBanner,
    AlmanacTextBanner,
    extractPlainTextExcerpt,
} from '../../entity/almanac';

const BANGUMI_TYPE_KEY = 'default_bangumi_type_2';

@Component({
    selector: 'default-component',
    templateUrl: './default.html',
    styleUrls: ['./default.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass, RouterLink, UIResponsiveImageWrapper]
})
export class DefaultComponent extends HomeChild implements OnInit, OnDestroy {
    private _subscription = new Subscription();
    private _toastRef: UIToastRef<UIToastComponent>;
    private _showcaseVersion = 0;

    onAirBangumi: Bangumi[];

    bangumiType = 'anime'; // anime , real
    eBangumiType = {
        Anime: Bangumi.TYPE_ANIME,
        Real: Bangumi.TYPE_REAL,
    };

    FAVORITE_LABEL = FAVORITE_LABEL;

    textBanners: AlmanacTextBanner[] = [];
    imageBanner: AlmanacImageBanner | null = null;
    bangumiRecommends: AlmanacBangumiRecommend[] = [];

    isDarkTheme = false;
    isLoggedIn = false;

    constructor(homeService: HomeService,
                private almanacService: AlmanacService,
                private persistStorage: PersistStorage,
                private darkThemeService: DarkThemeService,
                private userService: UserService,
                toastService: UIToast) {
        super(homeService);
        this._toastRef = toastService.makeText();
    }

    changeBangumiType(type: string) {
        this.bangumiType = type;
        this.persistStorage.setItem(BANGUMI_TYPE_KEY, `${type}`);
        this.getOnAir();
    }

    getOnAir() {
        this._subscription.add(
            this.homeService.onAir(this.bangumiType)
                .subscribe(
                    {
                        next:(bangumiList: Bangumi[]) => {
                            this.onAirBangumi = bangumiList;
                        },
                        error: (error) => reportError(error, {
                            context: 'DefaultComponent.getOnAir',
                            extra: { bangumiType: this.bangumiType },
                        })
                    }
                )
        );
    }

    getRecommendExcerpt(recommend: AlmanacBangumiRecommend): string {
        return extractPlainTextExcerpt(recommend.content, 140);
    }

    hasLongRecommendContent(recommend: AlmanacBangumiRecommend): boolean {
        return (recommend.content || '').trim().length > 140;
    }

    private restoreItem<T extends { id: string }>(list: T[], item: T, index: number): T[] {
        if (list.some((existing) => existing.id === item.id)) {
            return list;
        }
        const next = [...list];
        const insertAt = Math.max(0, Math.min(index, next.length));
        next.splice(insertAt, 0, item);
        return next;
    }

    dismissTextBanner(banner: AlmanacTextBanner, event: Event): void {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isLoggedIn) {
            return;
        }
        const index = this.textBanners.findIndex((item) => item.id === banner.id);
        if (index === -1) {
            return;
        }
        const version = this._showcaseVersion;
        this.textBanners = this.textBanners.filter((item) => item.id !== banner.id);
        this._subscription.add(
            this.almanacService.dismissEntry(banner.id).subscribe({
                error: () => {
                    if (this._showcaseVersion === version) {
                        this.textBanners = this.restoreItem(this.textBanners, banner, index);
                    }
                    this._toastRef.show('关闭公告失败，请稍后重试');
                },
            })
        );
    }

    dismissImageBanner(event: Event): void {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isLoggedIn || !this.imageBanner) {
            return;
        }
        const previous = this.imageBanner;
        const version = this._showcaseVersion;
        this.imageBanner = null;
        this._subscription.add(
            this.almanacService.dismissEntry(previous.id).subscribe({
                error: () => {
                    if (this._showcaseVersion === version && this.imageBanner === null) {
                        this.imageBanner = previous;
                    }
                    this._toastRef.show('关闭公告失败，请稍后重试');
                },
            })
        );
    }

    dismissBangumiRecommend(recommend: AlmanacBangumiRecommend, event: Event): void {
        event.preventDefault();
        event.stopPropagation();
        if (!this.isLoggedIn) {
            return;
        }
        const index = this.bangumiRecommends.findIndex((item) => item.id === recommend.id);
        if (index === -1) {
            return;
        }
        const version = this._showcaseVersion;
        this.bangumiRecommends = this.bangumiRecommends.filter((item) => item.id !== recommend.id);
        this._subscription.add(
            this.almanacService.dismissEntry(recommend.id).subscribe({
                error: () => {
                    if (this._showcaseVersion === version) {
                        this.bangumiRecommends = this.restoreItem(this.bangumiRecommends, recommend, index);
                    }
                    this._toastRef.show('关闭推荐失败，请稍后重试');
                },
            })
        );
    }
    ngOnInit(): void {
        this._subscription.add(
            this.darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
        this.bangumiType = this.persistStorage.getItem(BANGUMI_TYPE_KEY, Bangumi.TYPE_ANIME);
        this.getOnAir();

        this._subscription.add(
            this.userService.userLoaded.pipe(
                filter((loaded) => loaded),
                switchMap(() =>
                    this.userService.userInfo.pipe(
                        map((userInfo) => ({
                            loggedIn: User.isLoggedIn(userInfo),
                            key: `${userInfo?.id ?? ''}:${userInfo?.role ?? ''}`,
                        })),
                        distinctUntilChanged((a, b) => a.key === b.key)
                    )
                ),
                switchMap(({ loggedIn }) => {
                    this.isLoggedIn = loggedIn;
                    this._showcaseVersion++;
                    return this.almanacService.getHomeShowcase();
                })
            ).subscribe({
                next: (homeShowcase) => {
                    this._showcaseVersion++;
                    this.textBanners = homeShowcase.textBanners || [];
                    this.imageBanner = homeShowcase.imageBanner || null;
                    this.bangumiRecommends = homeShowcase.bangumiRecommends || [];
                },
                error: (error) => console.log(error),
            })
        );
    }

    ngOnDestroy(): void {
        this._subscription.unsubscribe();
    }
}
