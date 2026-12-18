import { fromEvent as observableFromEvent, Subscription } from 'rxjs';

import { distinctUntilChanged, map, debounceTime, takeWhile, mergeMap, tap, filter } from 'rxjs/operators';
import { AfterViewInit, Component, ElementRef, HostBinding, Input, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { AdminService } from '../admin.service';
import { DARK_THEME, DarkThemeService, UIDialogRef, UIToast, UIToastComponent, UIToastRef, UIPagination } from '@irohalab/deneb-ui';
import { BaseError } from '../../../helpers/error';
import { extractErrorMessage } from '../../../helpers/http-error-helper';
import { BangumiAdminEntity } from '../../entity/admin/BangumiAdminEntity';
import { BangumiPreview, BangumiSearchResult } from '../../entity/admin/BangumiSearchResult';
import { NgClass } from '@angular/common';
import { BangumiCard } from '../bangumi-card/bangumi-card.component';
import { ResultDetail } from './result-detail/result-detail.component';
import { BangumiTypeNamePipe } from '../bangumi-pipes/type-name-pipe';

// export const SEARCH_BAR_HEIGHT = 4.8;

@Component({
    selector: 'search-bangumi',
    templateUrl: './search-bangumi.html',
    styleUrls: ['./search-bangumi.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass, BangumiCard, UIPagination, ResultDetail, BangumiTypeNamePipe]
})
export class SearchBangumi implements OnInit, AfterViewInit, OnDestroy {
    private _subscription = new Subscription();
    private _toastRef: UIToastRef<UIToastComponent>;

    @ViewChild('searchBox', {static: false}) searchBox: ElementRef;
    @ViewChild('typePicker', {static: false}) typePicker: ElementRef;
    @Input() preview?: BangumiPreview;

    name: string;
    bangumiType: number = 2;

    currentPage: number = 1;
    total: number = 0;
    count: number = 10;

    bangumiList: BangumiSearchResult[];
    isLoading: boolean = false;

    typePickerOpen: boolean = false;

    selectedBgm: BangumiSearchResult;

    showDetail: boolean = false;
    isSaving: boolean = false;
    saveError = '';

    @HostBinding('class.dark-theme')
    isDarkTheme: boolean;

    constructor(private _adminService: AdminService,
                private _dialogRef: UIDialogRef<SearchBangumi>,
                private _darkThemeService: DarkThemeService,
                toastService: UIToast) {
        this._toastRef = toastService.makeText();
    }

    ngOnInit(): void {
        this.showDetail = !!this.preview;
        this._subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
    }

    ngOnDestroy(): void {
        this._subscription.unsubscribe();
    }

    ngAfterViewInit(): void {
        if (this.preview) return;
        let searchBox = <HTMLElement>this.searchBox.nativeElement;
        let typePicker = <HTMLElement>this.typePicker.nativeElement;

        this._subscription.add(
            observableFromEvent<MouseEvent>(typePicker, 'click').pipe(
                filter(() => !this.typePickerOpen),
                tap((event: MouseEvent) => {
                    event.preventDefault();
                    event.stopPropagation();
                    this.typePickerOpen = true;
                }),
                mergeMap(() => {
                    return observableFromEvent<MouseEvent>(document.body, 'click').pipe(
                        tap((event: MouseEvent) => {
                            event.preventDefault();
                            event.stopPropagation();
                        }),
                        takeWhile(() => this.typePickerOpen),)
                }),)
                .subscribe(
                    () => {
                        this.typePickerOpen = false;
                    }
                )
        );

        this._subscription.add(
            observableFromEvent(searchBox, 'keyup').pipe(
                debounceTime(500),
                map(() => (searchBox as HTMLInputElement).value),
                distinctUntilChanged(),
                filter(name => !!name),)
                .subscribe(
                    (name: string) => {
                        this.currentPage = 1;
                        this.name = name;
                        this.fetchData();
                    }
                )
        );
        // setTimeout(() => {
        //     let cardHeight = getRemPixel(CARD_HEIGHT_REM);
        //     let viewportHeight = Math.max(document.documentElement.clientHeight, window.innerHeight || 0);
        //     let scaleFactor = viewportHeight < 600 ? 1 : 0.8;
        //     let uiPaginationHeight = getRemPixel(1/* font-size */ + 0.92857143/* padding */ * 2 + 2 /* margin-top */);
        //     this.bangumiListHeight = Math.floor(viewportHeight * scaleFactor) - getRemPixel(SEARCH_BAR_HEIGHT) - uiPaginationHeight;
        //     this.count = Math.max(1, Math.floor((this.bangumiListHeight - uiPaginationHeight) / cardHeight));
        //     console.log(this.count);
        // });
    }

    onPageChanged(page: number) {
        this.currentPage = page;
        this.fetchData();
    }

    onTypeChanged(type: number) {
        this.bangumiType = type;
        this.fetchData();
    }

    fetchData() {
        if (!this.name) {
            return;
        }
        let offset = (this.currentPage - 1) * this.count;
        this.isLoading = true;
        this._adminService.searchBangumi({
            keyword: this.name,
            type: this.bangumiType,
            offset: offset,
            limit: this.count
        })
            .subscribe({
                next: (result: { data: BangumiSearchResult[], total: number }) => {
                    this.bangumiList = result.data;
                    this.total = result.total;
                    this.isLoading = false;
                },
                error: (error: BaseError) => {
                    this.bangumiList = [];
                    this._toastRef.show(error.message);
                    this.isLoading = false;
                }
            });
    }

    cancelSearch() {
        this._dialogRef.close('cancelled');
    }

    viewDetail(bangumi: BangumiSearchResult): void {
        if (bangumi.id) {
            return;
        }
        this.selectedBgm = bangumi;
        this.showDetail = true;
    }

    fromDetail(itemId: string | null): void {
        if (this.isSaving) return;
        this.saveError = '';
        if (itemId) {
            this.isSaving = true;
            this._subscription.add(
                this._adminService.addBangumi(itemId)
                    .subscribe({
                        next: (bangumi: BangumiAdminEntity) => {
                            if (!bangumi?.id) {
                                this.isSaving = false;
                                this.saveError = '添加结果缺少本地番组 ID，请刷新列表确认。';
                                return;
                            }
                            this._dialogRef.close(bangumi.id);
                        },
                        error: (error: HttpErrorResponse) => {
                            this.isSaving = false;
                            this.saveError = extractErrorMessage(error) || '添加番组失败，请重试。';
                        }
                    })
            );
        } else if (this.preview) {
            this.cancelSearch();
        } else {
            this.showDetail = false;
        }
    }
}
