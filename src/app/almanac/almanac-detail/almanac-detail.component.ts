import { Component, OnDestroy, OnInit } from '@angular/core';
import { DatePipe, NgClass } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SafeHtml, Title } from '@angular/platform-browser';
import { Subscription, combineLatest } from 'rxjs';
import { distinctUntilChanged, filter, map, switchMap } from 'rxjs/operators';
import { DARK_THEME, DarkThemeService, UIResponsiveImageWrapper } from '@irohalab/deneb-ui';
import { AlmanacService } from '../almanac.service';
import { MarkdownRenderService } from '../markdown-render.service';
import { ALMANAC_TYPE_LABELS, AlmanacEntryDetail } from '../../entity/almanac';
import { UserService } from '../../user-service';
import { NotFoundComponent } from '../../not-found/not-found.component';
import { environment } from '../../../environments/environment';

@Component({
    selector: 'almanac-detail',
    templateUrl: './almanac-detail.html',
    styleUrls: ['./almanac-detail.less'],
    imports: [NgClass, RouterLink, DatePipe, NotFoundComponent, UIResponsiveImageWrapper],
})
export class AlmanacDetailComponent implements OnInit, OnDestroy {
    private subscription = new Subscription();

    isDarkTheme = false;
    loading = true;
    notFound = false;
    errorMessage = '';

    entry: AlmanacEntryDetail | null = null;
    renderedContent: SafeHtml = '';

    readonly typeLabels = ALMANAC_TYPE_LABELS;

    constructor(
        private route: ActivatedRoute,
        private almanacService: AlmanacService,
        private markdownRenderService: MarkdownRenderService,
        private userService: UserService,
        private darkThemeService: DarkThemeService,
        private titleService: Title
    ) {}

    ngOnInit(): void {
        this.subscription.add(
            this.darkThemeService.themeChange.subscribe((theme) => {
                this.isDarkTheme = theme === DARK_THEME;
            })
        );

        const slug$ = this.route.paramMap.pipe(
            map((params) => params.get('slug') || ''),
            distinctUntilChanged()
        );

        const authState$ = this.userService.userLoaded.pipe(
            filter((loaded) => loaded),
            switchMap(() =>
                this.userService.userInfo.pipe(
                    map((u) => `${u?.id ?? ''}:${u?.role ?? ''}`),
                    distinctUntilChanged()
                )
            )
        );

        this.subscription.add(
            combineLatest([slug$, authState$]).subscribe(([slug]) => {
                if (!slug) {
                    this.loading = false;
                    this.notFound = true;
                    return;
                }
                this.fetchEntry(slug);
            })
        );
    }

    ngOnDestroy(): void {
        this.subscription.unsubscribe();
    }

    private fetchEntry(slug: string): void {
        this.loading = true;
        this.notFound = false;
        this.errorMessage = '';
        this.entry = null;
        this.renderedContent = '';

        this.subscription.add(
            this.almanacService.getEntry(slug).subscribe({
                next: (entry) => {
                    this.entry = entry;
                    this.titleService.setTitle(`${entry.title} - ${environment.siteTitle}`);
                    this.markdownRenderService
                        .render(entry.content)
                        .then((html) => {
                            this.renderedContent = html;
                            this.loading = false;
                        })
                        .catch(() => {
                            this.errorMessage = '内容渲染失败。';
                            this.loading = false;
                        });
                },
                error: (err) => {
                    this.loading = false;
                    if (err?.status === 404) {
                        this.notFound = true;
                    } else {
                        this.errorMessage = '加载内容失败，请稍后重试。';
                    }
                },
            })
        );
    }
}
