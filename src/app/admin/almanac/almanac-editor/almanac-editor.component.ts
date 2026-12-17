import { Component, ElementRef, HostBinding, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { SafeHtml, Title } from '@angular/platform-browser';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, map } from 'rxjs/operators';
import {
    DARK_THEME,
    DarkThemeService,
    UIResponsiveImageWrapper,
    UIToast,
    UIToastComponent,
    UIToastRef,
} from '@irohalab/deneb-ui';
import { AdminNavbar } from '../../admin-navbar/admin-navbar.component';
import { AlmanacAdminService, getAlmanacErrorMessage } from '../almanac-admin.service';
import { MarkdownRenderService } from '../../../almanac/markdown-render.service';
import { AdminService } from '../../admin.service';
import { UserService } from '../../../user-service';
import { User } from '../../../entity/user';
import { BangumiAdminEntity } from '../../../entity/admin/BangumiAdminEntity';
import {
    ALMANAC_MIN_ROLE_LABELS,
    ALMANAC_MIN_ROLES,
    ALMANAC_TYPE_LABELS,
    AlmanacEntryStatus,
    AlmanacEntryType,
    AlmanacMinRole,
    AlmanacMutationPayload,
} from '../../../entity/almanac';
import { environment } from '../../../../environments/environment';

type EditorViewMode = 'write' | 'split' | 'preview';

function toDateTimeLocalValue(iso: string | null | undefined): string {
    if (!iso) {
        return '';
    }
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
        return '';
    }
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDateTimeLocalValue(val: string): string | null {
    if (!val || !val.trim()) {
        return null;
    }
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

@Component({
    selector: 'admin-almanac-editor',
    templateUrl: './almanac-editor.html',
    styleUrls: ['./almanac-editor.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [AdminNavbar, NgClass, FormsModule, RouterLink, UIResponsiveImageWrapper],
})
export class AdminAlmanacEditorComponent implements OnInit, OnDestroy {
    private subscription = new Subscription();
    private entryRequestSub?: Subscription;
    private bangumiLoadSub?: Subscription;
    private bangumiSearchSub?: Subscription;
    private previewSubject = new Subject<string>();
    private previewSeq = 0;
    private destroyed = false;
    private toastRef: UIToastRef<UIToastComponent>;

    @ViewChild('markdownTextarea')
    markdownTextarea?: ElementRef<HTMLTextAreaElement>;

    @HostBinding('class.dark-theme')
    isDarkTheme = false;

    isEditMode = false;
    entryId: string | null = null;
    loading = false;
    saving = false;
    uploadingContentImage = false;
    uploadingBannerImage = false;
    canEdit = true;
    errorMessage = '';

    currentUserRole: string = User.ADMIN_ROLE;

    // Form fields
    type: AlmanacEntryType = 'text_banner';
    title = '';
    slug = '';
    content = '';
    bannerImageUrl = '';
    bangumiId = '';
    status: AlmanacEntryStatus = 'draft';
    minRole: AlmanacMinRole = 'Invited';
    sortOrder = 0;
    startTimeLocal = '';
    endTimeLocal = '';
    resetDismissals = false;

    // Bangumi selector for bangumi_recommend
    selectedBangumi: BangumiAdminEntity | null = null;
    bangumiKeyword = '';
    bangumiSearchResults: BangumiAdminEntity[] = [];
    searchingBangumi = false;

    // Markdown editor state
    viewMode: EditorViewMode = 'split';
    previewHtml: SafeHtml = '';

    readonly creatableTypes: readonly AlmanacEntryType[] = [
        'text_banner',
        'image_banner',
        'bangumi_recommend',
        'article',
    ];
    readonly typeLabels = ALMANAC_TYPE_LABELS;
    readonly roleLabels = ALMANAC_MIN_ROLE_LABELS;

    constructor(
        private route: ActivatedRoute,
        private router: Router,
        private almanacAdminService: AlmanacAdminService,
        private adminService: AdminService,
        private userService: UserService,
        private markdownRenderService: MarkdownRenderService,
        private darkThemeService: DarkThemeService,
        toastService: UIToast,
        private titleService: Title
    ) {
        this.toastRef = toastService.makeText();
    }

    get availableMinRoles(): AlmanacMinRole[] {
        const rank = User.ROLE_RANK[this.currentUserRole] ?? User.ROLE_RANK[User.ADMIN_ROLE];
        const roles = ALMANAC_MIN_ROLES.filter((role) => {
            if (role === 'Public') return true;
            return (User.ROLE_RANK[role] ?? 0) <= rank;
        });
        if (!this.canEdit && this.minRole && !roles.includes(this.minRole)) {
            return [...roles, this.minRole];
        }
        return roles;
    }

    get isStaticPage(): boolean {
        return this.type === 'static_page';
    }

    get isShowcaseType(): boolean {
        return this.type === 'text_banner' || this.type === 'image_banner' || this.type === 'bangumi_recommend';
    }

    get navTitle(): string {
        return this.isEditMode ? '编辑内容' : '新建内容';
    }

    ngOnInit(): void {
        this.subscription.add(
            this.darkThemeService.themeChange.subscribe((theme) => {
                this.isDarkTheme = theme === DARK_THEME;
            })
        );
        this.subscription.add(
            this.userService.userInfo.subscribe((user) => {
                if (user?.role) {
                    this.currentUserRole = user.role;
                }
            })
        );
        this.subscription.add(
            this.previewSubject.pipe(debounceTime(180)).subscribe((md) => {
                this.renderPreview(md);
            })
        );

        this.subscription.add(
            this.route.paramMap
                .pipe(
                    map((params) => params.get('id')),
                    distinctUntilChanged()
                )
                .subscribe((id) => {
                    this.entryRequestSub?.unsubscribe();
                    this.bangumiLoadSub?.unsubscribe();
                    this.bangumiSearchSub?.unsubscribe();
                    this.searchingBangumi = false;
                    this.bangumiSearchResults = [];
                    this.errorMessage = '';

                    if (id) {
                        this.isEditMode = true;
                        this.entryId = id;
                        this.selectedBangumi = null;
                        this.resetDismissals = false;
                        this.titleService.setTitle(`编辑内容 - ${environment.siteTitle}`);
                        this.loadExistingEntry(id);
                    } else {
                        this.isEditMode = false;
                        this.entryId = null;
                        this.loading = false;
                        this.canEdit = true;
                        this.type = 'text_banner';
                        this.title = '';
                        this.slug = '';
                        this.content = '';
                        this.bannerImageUrl = '';
                        this.bangumiId = '';
                        this.status = 'draft';
                        this.minRole = 'Invited';
                        this.sortOrder = 0;
                        this.startTimeLocal = '';
                        this.endTimeLocal = '';
                        this.resetDismissals = false;
                        this.selectedBangumi = null;
                        this.bangumiKeyword = '';
                        this.previewHtml = '';
                        this.previewSeq++;
                        this.titleService.setTitle(`新建内容 - ${environment.siteTitle}`);
                        const qType = this.route.snapshot.queryParamMap.get('type') as AlmanacEntryType | null;
                        const qBangumiId = this.route.snapshot.queryParamMap.get('bangumiId');
                        if (qType && this.creatableTypes.includes(qType)) {
                            this.type = qType;
                        }
                        if (qBangumiId) {
                            this.bangumiId = qBangumiId;
                            this.loadSelectedBangumi(qBangumiId, true);
                        }
                    }
                })
        );
    }

    ngOnDestroy(): void {
        this.destroyed = true;
        this.entryRequestSub?.unsubscribe();
        this.bangumiLoadSub?.unsubscribe();
        this.bangumiSearchSub?.unsubscribe();
        this.subscription.unsubscribe();
    }

    onContentChange(): void {
        if (this.viewMode !== 'write') {
            this.previewSubject.next(this.content);
        }
    }

    setViewMode(mode: EditorViewMode): void {
        this.viewMode = mode;
        if (mode !== 'write') {
            this.renderPreview(this.content);
        }
    }

    insertMarkdownSnippet(before: string, after = '', placeholder = ''): void {
        const textarea = this.markdownTextarea?.nativeElement;
        if (!textarea) {
            this.content = `${this.content}${before}${placeholder}${after}`;
            this.onContentChange();
            return;
        }
        const start = textarea.selectionStart ?? this.content.length;
        const end = textarea.selectionEnd ?? this.content.length;
        const selected = this.content.slice(start, end) || placeholder;
        const nextText = `${this.content.slice(0, start)}${before}${selected}${after}${this.content.slice(end)}`;
        this.content = nextText;
        this.onContentChange();

        setTimeout(() => {
            textarea.focus();
            const cursorStart = start + before.length;
            const cursorEnd = cursorStart + selected.length;
            textarea.setSelectionRange(cursorStart, cursorEnd);
        });
    }

    onContentImageFileSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (file) {
            this.uploadContentImage(file);
        }
    }

    onBannerImageFileSelected(event: Event): void {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        input.value = '';
        if (!file) {
            return;
        }
        this.uploadingBannerImage = true;
        this.subscription.add(
            this.almanacAdminService.uploadImage(file).subscribe({
                next: ({ url }) => {
                    this.bannerImageUrl = url;
                    this.uploadingBannerImage = false;
                    this.toastRef.show('Banner 图片上传成功');
                },
                error: (err) => {
                    this.uploadingBannerImage = false;
                    this.toastRef.show(getAlmanacErrorMessage(err, '图片上传失败'));
                },
            })
        );
    }

    onTextareaPaste(event: ClipboardEvent): void {
        const items = event.clipboardData?.items;
        if (!items) {
            return;
        }
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.kind === 'file' && item.type.startsWith('image/')) {
                const file = item.getAsFile();
                if (file) {
                    event.preventDefault();
                    this.uploadContentImage(file);
                    return;
                }
            }
        }
    }

    onTextareaDrop(event: DragEvent): void {
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) {
            return;
        }
        const imageFile = Array.from(files).find((f) => f.type.startsWith('image/'));
        if (imageFile) {
            event.preventDefault();
            this.uploadContentImage(imageFile);
        }
    }

    onTextareaDragOver(event: DragEvent): void {
        event.preventDefault();
    }

    searchBangumi(): void {
        this.bangumiSearchSub?.unsubscribe();
        const kw = this.bangumiKeyword.trim();
        if (!kw) {
            this.searchingBangumi = false;
            this.bangumiSearchResults = [];
            return;
        }
        this.searchingBangumi = true;
        this.bangumiSearchSub = this.adminService
            .listBangumi({
                offset: 0,
                limit: 10,
                orderBy: 'relevance',
                sort: 'desc',
                keyword: kw,
            })
            .subscribe({
                next: (res) => {
                    this.bangumiSearchResults = res.data;
                    this.searchingBangumi = false;
                },
                error: () => {
                    this.searchingBangumi = false;
                    this.toastRef.show('搜索番组失败');
                },
            });
    }

    selectBangumi(bangumi: BangumiAdminEntity): void {
        this.selectedBangumi = bangumi;
        this.bangumiId = bangumi.id;
        this.bangumiSearchResults = [];
        if (!this.title.trim()) {
            this.title = bangumi.nameCn || bangumi.name;
        }
    }

    insertBangumiSummary(): void {
        const summary = this.selectedBangumi?.summary?.trim();
        if (!summary) {
            this.toastRef.show('当前番组暂无简介');
            return;
        }
        if (this.content.trim()) {
            this.content = `${this.content.trimEnd()}\n\n${summary}`;
        } else {
            this.content = summary;
        }
        this.onContentChange();
    }

    clearStartTime(): void {
        this.startTimeLocal = '';
    }

    clearEndTime(): void {
        this.endTimeLocal = '';
    }

    save(): void {
        if (!this.canEdit || this.saving) {
            return;
        }
        this.errorMessage = '';

        if (this.type === 'image_banner' && !this.bannerImageUrl.trim()) {
            this.errorMessage = '图片公告必须提供 Banner 图片 URL。';
            return;
        }
        if (this.type === 'bangumi_recommend' && !this.bangumiId.trim()) {
            this.errorMessage = '推荐番组必须选择一个关联番组。';
            return;
        }

        let resolvedTitle = this.title.trim();
        if (this.type === 'bangumi_recommend' && !resolvedTitle) {
            resolvedTitle = (this.selectedBangumi?.nameCn || this.selectedBangumi?.name || '').trim();
        }
        if (!resolvedTitle) {
            this.errorMessage = '请填写标题。';
            return;
        }

        const startTime = this.isShowcaseType ? fromDateTimeLocalValue(this.startTimeLocal) : null;
        const endTime = this.isShowcaseType ? fromDateTimeLocalValue(this.endTimeLocal) : null;
        if (this.isShowcaseType && startTime && endTime && new Date(endTime).getTime() <= new Date(startTime).getTime()) {
            this.errorMessage = '结束时间必须晚于开始时间。';
            return;
        }

        const payload: AlmanacMutationPayload = {
            slug: this.slug.trim() || undefined,
            type: this.type,
            title: resolvedTitle,
            content: this.content,
            bannerImageUrl: this.type === 'image_banner' ? this.bannerImageUrl.trim() : null,
            bangumiId: this.type === 'bangumi_recommend' ? this.bangumiId.trim() : null,
            status: this.status,
            minRole: this.minRole,
            sortOrder: Number.isInteger(Number(this.sortOrder)) ? Number(this.sortOrder) : 0,
            startTime,
            endTime,
            resetDismissals: this.isEditMode && this.isShowcaseType ? this.resetDismissals : false,
        };

        this.saving = true;
        const req$ = this.isEditMode && this.entryId
            ? this.almanacAdminService.updateEntry(this.entryId, payload)
            : this.almanacAdminService.createEntry(payload);

        this.subscription.add(
            req$.subscribe({
                next: () => {
                    this.saving = false;
                    this.toastRef.show(this.isEditMode ? '更新成功' : '创建成功');
                    this.router.navigate(['/admin/almanac']);
                },
                error: (err) => {
                    this.saving = false;
                    this.errorMessage = getAlmanacErrorMessage(err, '保存失败，请检查表单内容。');
                },
            })
        );
    }

    private uploadContentImage(file: File): void {
        if (!this.canEdit) {
            return;
        }
        this.uploadingContentImage = true;
        this.subscription.add(
            this.almanacAdminService.uploadImage(file).subscribe({
                next: ({ url }) => {
                    this.uploadingContentImage = false;
                    this.insertMarkdownSnippet('![', `](${url})`, 'image');
                    this.toastRef.show('图片已上传并插入');
                },
                error: (err) => {
                    this.uploadingContentImage = false;
                    this.toastRef.show(getAlmanacErrorMessage(err, '图片上传失败'));
                },
            })
        );
    }

    private loadExistingEntry(id: string): void {
        this.entryRequestSub?.unsubscribe();
        this.bangumiLoadSub?.unsubscribe();
        this.loading = true;
        this.entryRequestSub = this.almanacAdminService.getEntry(id).subscribe({
            next: (entry) => {
                this.type = entry.type;
                this.title = entry.title;
                this.slug = entry.slug;
                this.content = entry.content;
                this.bannerImageUrl = entry.bannerImageUrl || '';
                this.bangumiId = entry.bangumiId || '';
                this.status = entry.status;
                this.minRole = entry.minRole;
                this.sortOrder = entry.sortOrder;
                this.startTimeLocal = toDateTimeLocalValue(entry.startTime);
                this.endTimeLocal = toDateTimeLocalValue(entry.endTime);
                this.canEdit = entry.canEdit;
                this.loading = false;
                this.renderPreview(this.content);
                if (entry.bangumiId) {
                    this.loadSelectedBangumi(entry.bangumiId, false);
                }
            },
            error: (err) => {
                this.loading = false;
                this.canEdit = false;
                this.errorMessage = getAlmanacErrorMessage(err, '无法加载该内容。');
            },
        });
    }

    private loadSelectedBangumi(bangumiId: string, fillTitleIfEmpty: boolean): void {
        this.bangumiLoadSub?.unsubscribe();
        this.bangumiLoadSub = this.adminService.getBangumi(bangumiId).subscribe({
            next: (bangumi) => {
                this.selectedBangumi = bangumi;
                if (fillTitleIfEmpty && !this.title.trim()) {
                    this.title = bangumi.nameCn || bangumi.name;
                }
            },
            error: () => {
                // non-fatal; user can still search/re-select
            },
        });
    }

    private renderPreview(markdown: string): void {
        const seq = ++this.previewSeq;
        this.markdownRenderService
            .render(markdown, { siteTitle: environment.siteTitle })
            .then((html) => {
                if (this.destroyed || seq !== this.previewSeq) {
                    return;
                }
                this.previewHtml = html;
            })
            .catch(() => {
                // ignore transient preview error
            });
    }
}
