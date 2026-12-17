import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { NgClass } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { SafeHtml, Title } from '@angular/platform-browser';
import { Subscription, combineLatest } from 'rxjs';
import { distinctUntilChanged, filter, map, switchMap } from 'rxjs/operators';
import { DARK_THEME, DarkThemeService } from '@irohalab/deneb-ui';
import { AlmanacService } from '../../almanac/almanac.service';
import { MarkdownRenderService } from '../../almanac/markdown-render.service';
import { UserService } from '../../user-service';
import { NotFoundComponent } from '../../not-found/not-found.component';
import { environment } from '../../../environments/environment';

@Component({
    selector: 'static-almanac-page',
    templateUrl: './static-almanac-page.html',
    styleUrls: ['./static-almanac-page.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass, NotFoundComponent],
})
export class StaticAlmanacPageComponent implements OnInit, OnDestroy {
    private subscription = new Subscription();
    private entryRequestSub?: Subscription;
    private requestSeq = 0;
    private destroyed = false;

    isDarkTheme = false;
    loading = true;
    notFound = false;
    errorMessage = '';

    pageTitle = '';
    renderedContent: SafeHtml = '';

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

        const slug$ = this.route.data.pipe(
            map((data) => (data['slug'] as string) || ''),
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
                    this.entryRequestSub?.unsubscribe();
                    this.requestSeq++;
                    this.pageTitle = '';
                    this.renderedContent = '';
                    this.errorMessage = '';
                    this.loading = false;
                    this.notFound = true;
                    return;
                }
                this.loadStaticPage(slug);
            })
        );
    }

    ngOnDestroy(): void {
        this.destroyed = true;
        this.entryRequestSub?.unsubscribe();
        this.subscription.unsubscribe();
    }

    private loadStaticPage(slug: string): void {
        this.entryRequestSub?.unsubscribe();
        const seq = ++this.requestSeq;
        this.loading = true;
        this.notFound = false;
        this.errorMessage = '';
        this.pageTitle = '';
        this.renderedContent = '';

        this.entryRequestSub = this.almanacService.getEntry(slug).subscribe({
            next: (entry) => {
                if (this.destroyed || seq !== this.requestSeq) {
                    return;
                }
                this.pageTitle = entry.title;
                this.titleService.setTitle(`${entry.title} - ${environment.siteTitle}`);
                this.markdownRenderService
                    .render(entry.content, { siteTitle: environment.siteTitle })
                    .then((html) => {
                        if (this.destroyed || seq !== this.requestSeq) {
                            return;
                        }
                        this.renderedContent = html;
                        this.loading = false;
                    })
                    .catch(() => {
                        if (this.destroyed || seq !== this.requestSeq) {
                            return;
                        }
                        this.errorMessage = '页面渲染失败。';
                        this.loading = false;
                    });
            },
            error: (err) => {
                if (this.destroyed || seq !== this.requestSeq) {
                    return;
                }
                this.loading = false;
                if (err?.status === 404) {
                    this.notFound = true;
                } else {
                    this.errorMessage = '加载页面失败，请稍后重试。';
                }
            },
        });
    }
}
