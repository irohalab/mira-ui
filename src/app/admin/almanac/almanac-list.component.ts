import { Component, HostBinding, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { Subscription } from 'rxjs';
import {
    DARK_THEME,
    DarkThemeService,
    UIPagination,
    UIToast,
    UIToastComponent,
    UIToastRef,
} from '@irohalab/deneb-ui';
import { AdminNavbar } from '../admin-navbar/admin-navbar.component';
import { ConfirmDialogDirective } from '../../confirm-dialog/confirm-dialog.directive';
import { AlmanacAdminService, getAlmanacErrorMessage } from './almanac-admin.service';
import {
    ALMANAC_ENTRY_TYPES,
    ALMANAC_STATUS_LABELS,
    ALMANAC_TYPE_LABELS,
    AdminAlmanacEntrySummary,
    AlmanacEntryStatus,
    AlmanacEntryType,
} from '../../entity/almanac';
import { environment } from '../../../environments/environment';

@Component({
    selector: 'admin-almanac-list',
    templateUrl: './almanac-list.html',
    styleUrls: ['./almanac-list.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [AdminNavbar, ConfirmDialogDirective, UIPagination, DatePipe, NgClass, FormsModule, RouterLink],
})
export class AdminAlmanacListComponent implements OnInit, OnDestroy {
    private subscription = new Subscription();
    private listRequestSub?: Subscription;
    private toastRef: UIToastRef<UIToastComponent>;

    @HostBinding('class.dark-theme')
    isDarkTheme = false;

    entries: AdminAlmanacEntrySummary[] = [];
    total = 0;
    page = 1;
    countPerPage = 20;
    loading = false;

    filterType: AlmanacEntryType | '' = '';
    filterStatus: AlmanacEntryStatus | '' = '';
    filterKeyword = '';

    readonly entryTypes = ALMANAC_ENTRY_TYPES;
    readonly typeLabels = ALMANAC_TYPE_LABELS;
    readonly statusLabels = ALMANAC_STATUS_LABELS;

    constructor(
        private almanacAdminService: AlmanacAdminService,
        private darkThemeService: DarkThemeService,
        toastService: UIToast,
        titleService: Title
    ) {
        titleService.setTitle(`内容管理 - ${environment.siteTitle}`);
        this.toastRef = toastService.makeText();
    }

    ngOnInit(): void {
        this.subscription.add(
            this.darkThemeService.themeChange.subscribe((theme) => {
                this.isDarkTheme = theme === DARK_THEME;
            })
        );
        this.refresh(1);
    }

    ngOnDestroy(): void {
        this.listRequestSub?.unsubscribe();
        this.subscription.unsubscribe();
    }

    onFilterChange(): void {
        this.refresh(1);
    }

    refresh(page: number): void {
        this.listRequestSub?.unsubscribe();
        this.page = page;
        this.loading = true;
        const offset = (page - 1) * this.countPerPage;

        this.listRequestSub = this.almanacAdminService
            .listEntries({
                type: this.filterType,
                status: this.filterStatus,
                keyword: this.filterKeyword,
                offset,
                limit: this.countPerPage,
            })
            .subscribe({
                next: (result) => {
                    if (result.data.length === 0 && result.total > 0 && page > 1) {
                        const lastPage = Math.max(1, Math.ceil(result.total / this.countPerPage));
                        if (lastPage < page) {
                            this.refresh(lastPage);
                            return;
                        }
                    }
                    this.entries = result.data;
                    this.total = result.total;
                    this.loading = false;
                },
                error: (err) => {
                    this.loading = false;
                    this.toastRef.show(getAlmanacErrorMessage(err, '加载内容列表失败'));
                },
            });
    }

    deleteEntry(entry: AdminAlmanacEntrySummary): void {
        this.subscription.add(
            this.almanacAdminService.deleteEntry(entry.id).subscribe({
                next: () => {
                    this.toastRef.show('删除成功');
                    this.refresh(this.page);
                },
                error: (err) => {
                    this.toastRef.show(getAlmanacErrorMessage(err, '删除失败'));
                },
            })
        );
    }

    publicRoute(entry: AdminAlmanacEntrySummary): string[] {
        return entry.type === 'static_page' ? ['/about', entry.slug] : ['/almanac', entry.slug];
    }
}
