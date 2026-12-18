import { AsyncPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { DARK_THEME, DarkThemeService, UIDialog, UIDialogRef, UIResponsiveImageWrapper } from '@irohalab/deneb-ui';
import { catchError, map, Observable, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { extractErrorMessage } from '../../../helpers/http-error-helper';
import { MaintainerAlerts, OnAirBangumi, OnAirType } from '../../entity/admin/AdminDashboard';
import { AdminNavbar } from '../admin-navbar/admin-navbar.component';
import { AdminService } from '../admin.service';
import { BangumiAuditLogComponent } from '../bangumi-detail/bangumi-audit-log/bangumi-audit-log.component';
import { SearchBangumi } from '../search-bangumi';

type Availability = 'all' | 'missing' | 'added';
type OverdueTab = 'assigned' | 'system';
type OverdueTabs = Record<OverdueTab, {maintainers: MaintainerAlerts[]; titleCount: number}>;
type Panel<T> = {data: T; error?: never} | {error: string; data?: never};

function loadPanel<T>(request: Observable<T>, message: string): Observable<Panel<T>> {
    return request.pipe(
        map(data => ({data})),
        catchError((error: HttpErrorResponse) => of({error: extractErrorMessage(error) || message}))
    );
}

@Component({
    selector: 'admin-dashboard',
    templateUrl: './admin-dashboard.html',
    styleUrl: './admin-dashboard.less',
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [AdminNavbar, AsyncPipe, BangumiAuditLogComponent, RouterLink, UIResponsiveImageWrapper],
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
    private previewDialog?: UIDialogRef<SearchBangumi>;
    readonly isDarkTheme$: Observable<boolean>;
    readonly types = [{key: 'anime', label: '动画'}, {key: 'real', label: '电视剧'}] as const;
    readonly filters = [
        {key: 'all', label: '全部'},
        {key: 'missing', label: '未添加'},
        {key: 'added', label: '已添加'},
    ] as const;

    type: OnAirType = 'anime';
    filter: Availability = 'all';
    overdueTab: OverdueTab = 'assigned';
    onAir$: Observable<Panel<Record<Availability, OnAirBangumi[]>>>;
    overdue$: Observable<Panel<OverdueTabs>>;

    constructor(private adminService: AdminService, private dialog: UIDialog, private router: Router,
                theme: DarkThemeService, title: Title) {
        title.setTitle(`管理概览 - ${environment.siteTitle}`);
        this.isDarkTheme$ = theme.themeChange.pipe(map(value => value === DARK_THEME));
    }

    ngOnInit(): void {
        this.loadOnAir();
        this.loadOverdue();
    }

    ngOnDestroy(): void {
        this.previewDialog?.close();
    }

    preview(item: OnAirBangumi): void {
        if (item.bangumiId || this.previewDialog) return;
        const dialog = this.dialog.open(SearchBangumi, {stickyDialog: true, backdrop: true});
        this.previewDialog = dialog;
        dialog.componentInstance.preview = item;
        dialog.afterClosed().subscribe((id: unknown) => {
            this.previewDialog = undefined;
            if (typeof id === 'string' && id && id !== 'cancelled') {
                this.router.navigate(['/admin/bangumi', id]);
            }
        });
    }

    loadOnAir(type = this.type): void {
        if (type !== this.type) this.filter = 'all';
        this.type = type;
        this.onAir$ = loadPanel(this.adminService.listOnAirBangumi(type).pipe(
            map(items => ({
                all: items,
                missing: items.filter(item => !item.bangumiId),
                added: items.filter(item => !!item.bangumiId),
            }))
        ), '无法加载上游在播番组，请重试。');
    }

    loadOverdue(): void {
        this.overdue$ = loadPanel(this.adminService.listOverdueBangumi().pipe(
            map(maintainers => {
                const tabs: OverdueTabs = {
                    assigned: {maintainers: [], titleCount: 0},
                    system: {maintainers: [], titleCount: 0},
                };
                for (const maintainer of maintainers) {
                    const tab = maintainer.uid === null ? tabs.system : tabs.assigned;
                    tab.maintainers.push(maintainer);
                    tab.titleCount += maintainer.bangumi.length;
                }
                return tabs;
            })
        ), '无法加载超时番组，请重试。');
    }

    onOverdueTabKeydown(event: KeyboardEvent, assigned: HTMLButtonElement, system: HTMLButtonElement): void {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        this.overdueTab = this.overdueTab === 'assigned' ? 'system' : 'assigned';
        (this.overdueTab === 'assigned' ? assigned : system).focus();
    }
}
