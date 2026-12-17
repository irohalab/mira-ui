import { Component, HostBinding, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { UIDialog, UIToast, UIToastComponent, UIToastRef, DARK_THEME, DarkThemeService } from '@irohalab/deneb-ui';
import { BehaviorSubject, Subscription } from 'rxjs';
import { filter, mergeMap, switchMap } from 'rxjs/operators';
import { BaseError } from '../../../helpers/error';
import { AdminService } from '../admin.service';
import { AlmanacAdminService } from '../almanac/almanac-admin.service';
import { AdminAlmanacEntrySummary } from '../../entity/almanac';
import { UserManagerSerivce } from '../user-manager/user-manager.service';
import { environment } from '../../../environments/environment';
import { Account } from '../../entity/Account';
import { AdminNavbar } from '../admin-navbar/admin-navbar.component';
import { NgClass } from '@angular/common';
import { ConfirmDialogDirective } from '../../confirm-dialog/confirm-dialog.directive';
import { BangumiOverviewComponent } from './bangumi-overview/bangumi-overview.component';
import { EpisodeListComponent } from './episode-list/episode-list.component';
import { ResourceGroupComponent } from './resource-group/resource-group.component';
import { VideoProcessRuleComponent } from './video-processs-rule/video-process-rule.component';
import { BangumiAdminEntity } from '../../entity/admin/BangumiAdminEntity';
import { BangumiAuditLogComponent } from './bangumi-audit-log/bangumi-audit-log.component';

type TabName =  'Overview' | 'Episode' | 'ResourceGroup' | 'VideoProcess' | 'AuditLog';

export enum AnnounceStatus {
    NOT_SET, NOT_YET, ANNOUNCING, EXPIRED
}

@Component({
    selector: 'bangumi-detail',
    templateUrl: './bangumi-detail.html',
    styleUrls: ['./bangumi-detail.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [AdminNavbar, NgClass, ConfirmDialogDirective, BangumiOverviewComponent, EpisodeListComponent,
        ResourceGroupComponent, VideoProcessRuleComponent, BangumiAuditLogComponent]
})
export class BangumiDetail implements OnInit, OnDestroy {
    private _subscription = new Subscription();
    private _announceRequestSub?: Subscription;
    private _toastRef: UIToastRef<UIToastComponent>;
    private refreshSubject = new BehaviorSubject<number>(0); // value has no meaning.

    @HostBinding('class.dark-theme')
    isDarkTheme: boolean;

    bangumi = <BangumiAdminEntity>{};

    isLoading: boolean = false;

    adminList: Account[];

    announceList: AdminAlmanacEntrySummary[] = [];
    primaryAnnounce: AdminAlmanacEntrySummary | null = null;
    announceStatus: AnnounceStatus;
    announceStatusText: string;

    AnnounceStatus = AnnounceStatus;

    activatedTab: TabName = 'Overview';

    constructor(private _route: ActivatedRoute,
                private _router: Router,
                private _adminService: AdminService,
                private _userManagerService: UserManagerSerivce,
                private _almanacAdminService: AlmanacAdminService,
                private _uiDialog: UIDialog,
                private _darkThemeService: DarkThemeService,
                titleService: Title,
                toastService: UIToast
    ) {
        this._toastRef = toastService.makeText();
        titleService.setTitle('编辑新番 - ' + environment.siteTitle);
    }

    activeTab(tab: TabName): void {
        this.activatedTab = tab;
    }

    ngOnInit(): void {
        this._subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
        this._subscription.add(
            this._userManagerService
                .listUser(
                    0,
                    -1,
                    'role',
                    '[Admin,SuperAdmin]'
                )
                .subscribe((result) => {
                    this.adminList = result.data;
                })
        );
        this._subscription.add(
            this.refreshSubject
                .pipe(
                    switchMap(() => this._route.params),
                    switchMap((params) => {
                        let id = params['id'];
                        return this._adminService.getBangumi(id);
                    }))
                .subscribe({
                    next: (bangumi: BangumiAdminEntity) => {
                        this.bangumi = bangumi;
                        this.fetchAnnounceList(bangumi.id);
                    },
                    error: (error: BaseError) => {
                        this._toastRef.show(error.message);
                    }
                })
        );
    }

    ngOnDestroy(): void {
        this._announceRequestSub?.unsubscribe();
        this._subscription.unsubscribe();
    }

    deleteBangumi() {
        this._subscription.add(
            this._adminService.deleteBangumi(this.bangumi.id)
                .subscribe(
                    {
                        next: () => {
                            this._toastRef.show(`将在数分钟后删除，你可以在任务管理中取消删除`);
                            this.activeTab('Overview');
                            this.refreshSubject.next(1);
                        },
                        error: (error: BaseError) => {
                            this._toastRef.show(error.message);
                        }
                    }
                )
        );
    }

    restoreBangumi() {
        this._subscription.add(
            this._adminService.restorePendingDeleteBangumi(this.bangumi.id)
                .subscribe(
                    {
                        next: () => {
                            this._toastRef.show(`已恢复`);
                            this.refreshSubject.next(0);
                        },
                        error: (error: BaseError) => {
                            this._toastRef.show(error.message);
                        }
                    }
                )
        );
    }

    addOrEditAnnounce() {
        if (!this.bangumi?.id) {
            return;
        }
        if (this.primaryAnnounce) {
            this._router.navigate(['/admin/almanac', this.primaryAnnounce.id, 'edit']);
        } else {
            this._router.navigate(['/admin/almanac/new'], {
                queryParams: {
                    type: 'bangumi_recommend',
                    bangumiId: this.bangumi.id,
                },
            });
        }
    }

    private classifyAnnounce(
        rec: AdminAlmanacEntrySummary,
        currentTime: number
    ): { priority: number; status: AnnounceStatus; text: string } {
        if (rec.status !== 'published') {
            return { priority: 3, status: AnnounceStatus.NOT_YET, text: '推荐草稿' };
        }
        const startMs = rec.startTime ? new Date(rec.startTime).getTime() : null;
        const endMs = rec.endTime ? new Date(rec.endTime).getTime() : null;
        if (endMs !== null && !Number.isNaN(endMs) && endMs < currentTime) {
            return { priority: 4, status: AnnounceStatus.EXPIRED, text: '已过期' };
        }
        if (startMs !== null && !Number.isNaN(startMs) && startMs > currentTime) {
            return { priority: 2, status: AnnounceStatus.NOT_YET, text: '即将推荐' };
        }
        return { priority: 1, status: AnnounceStatus.ANNOUNCING, text: '推荐中' };
    }

    private fetchAnnounceList(bangumi_id: string) {
        this._announceRequestSub?.unsubscribe();
        this.announceList = [];
        this.primaryAnnounce = null;
        this.announceStatus = AnnounceStatus.NOT_SET;
        this.announceStatusText = '推荐这个番組';

        this._announceRequestSub = this._almanacAdminService
            .listEntries({
                type: 'bangumi_recommend',
                bangumiId: bangumi_id,
                offset: 0,
                limit: 10,
            })
            .subscribe({
                next: ({ data }) => {
                    this.announceList = data;
                    const currentTime = Date.now();
                    this.primaryAnnounce = null;
                    this.announceStatus = AnnounceStatus.NOT_SET;
                    this.announceStatusText = '推荐这个番組';

                    let best: {
                        entry: AdminAlmanacEntrySummary;
                        priority: number;
                        status: AnnounceStatus;
                        text: string;
                    } | null = null;

                    for (const rec of data) {
                        const classified = this.classifyAnnounce(rec, currentTime);
                        if (!best || classified.priority < best.priority) {
                            best = { entry: rec, ...classified };
                        }
                    }

                    if (best) {
                        this.primaryAnnounce = best.entry;
                        this.announceStatus = best.status;
                        this.announceStatusText = best.text;
                    }
                },
                error: () => {
                    // keep default NOT_SET badge if recommendation lookup fails
                },
            });
    }
}
