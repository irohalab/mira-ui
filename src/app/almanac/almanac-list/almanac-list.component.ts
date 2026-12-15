import { Component, OnDestroy, OnInit } from '@angular/core';
import { DatePipe, NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { Subscription } from 'rxjs';
import { DARK_THEME, DarkThemeService, UIPagination, UIResponsiveImageWrapper } from '@irohalab/deneb-ui';
import { AlmanacService } from '../almanac.service';
import {
    ALMANAC_ENTRY_TYPES,
    ALMANAC_TYPE_LABELS,
    AlmanacEntrySummary,
    AlmanacEntryType,
} from '../../entity/almanac';
import { environment } from '../../../environments/environment';

@Component({
    selector: 'almanac-list',
    templateUrl: './almanac-list.html',
    styleUrls: ['./almanac-list.less'],
    imports: [NgClass, FormsModule, RouterLink, DatePipe, UIPagination, UIResponsiveImageWrapper],
})
export class AlmanacListComponent implements OnInit, OnDestroy {
    private subscription = new Subscription();

    isDarkTheme = false;
    loading = false;
    errorMessage = '';

    entries: AlmanacEntrySummary[] = [];
    total = 0;
    page = 1;
    countPerPage = 20;

    selectedType: AlmanacEntryType | '' = '';
    keyword = '';

    readonly entryTypes = ALMANAC_ENTRY_TYPES;
    readonly typeLabels = ALMANAC_TYPE_LABELS;

    constructor(
        private almanacService: AlmanacService,
        private darkThemeService: DarkThemeService,
        titleService: Title
    ) {
        titleService.setTitle(`公告与内容 - ${environment.siteTitle}`);
    }

    ngOnInit(): void {
        this.subscription.add(
            this.darkThemeService.themeChange.subscribe((theme) => {
                this.isDarkTheme = theme === DARK_THEME;
            })
        );
        this.loadPage(1);
    }

    ngOnDestroy(): void {
        this.subscription.unsubscribe();
    }

    onFilterChange(): void {
        this.loadPage(1);
    }

    clearKeyword(): void {
        this.keyword = '';
        this.loadPage(1);
    }

    loadPage(page: number): void {
        this.page = page;
        this.loading = true;
        this.errorMessage = '';
        const offset = (page - 1) * this.countPerPage;

        this.subscription.add(
            this.almanacService
                .listEntries({
                    type: this.selectedType,
                    keyword: this.keyword,
                    offset,
                    limit: this.countPerPage,
                })
                .subscribe({
                    next: (res) => {
                        this.entries = res.data;
                        this.total = res.total;
                        this.loading = false;
                    },
                    error: () => {
                        this.errorMessage = '加载内容列表失败，请稍后重试。';
                        this.loading = false;
                    },
                })
        );
    }

    entryRoute(entry: AlmanacEntrySummary): string[] {
        return entry.type === 'static_page'
            ? ['/about', entry.slug]
            : ['/almanac', entry.slug];
    }
}
