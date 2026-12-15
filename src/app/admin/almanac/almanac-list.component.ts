import { Component, HostBinding, OnDestroy, OnInit } from '@angular/core';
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
import { AlmanacAdminService } from './almanac-admin.service';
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
    imports: [AdminNavbar, ConfirmDialogDirective, UIPagination, DatePipe, NgClass, FormsModule, RouterLink],
})
export class AdminAlmanacListComponent implements OnInit, OnDestroy {
    private subscription = new Subscription();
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
        this.subscription.unsubscribe();
    }

    onFilterChange(): void {
        this.refresh(1);
    }

    refresh(page: number): void {
        this.page = page;
        this.loading = true;
        const offset = (page - 1) * this.countPerPage;

        this.subscription.add(
            this.almanacAdminService
                .listEntries({
                    type: this.filterType,
                    status: this.filterStatus,
                    keyword: this.filterKeyword,
                    offset,
                    limit: this.countPerPage,
                })
                .subscribe({
                    next: (result) => {
                        this.entries = result.data;
                        this.total = result.total;
                        this.loading = false;
                    },
                    error: (err) => {
                        this.loading = false;
                        this.toastRef.show(err?.message || '加载内容列表失败');
                    },
                })
        );
    }

    deleteEntry(entry: AdminAlmanacEntrySummary): void {
        this.subscription.add(
            this.almanacAdminService.deleteEntry(entry.id).subscribe({
                next: () => {
                    this.toastRef.show('删除成功');
                    this.refresh(this.page);
                },
                error: (err) => {
                    this.toastRef.show(err?.message || '删除失败');
                },
            })
        );
    }

    publicRoute(entry: AdminAlmanacEntrySummary): string[] {
        return entry.type === 'static_page' ? ['/about', entry.slug] : ['/almanac', entry.slug];
    }
}
