import { Injectable } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

type MarkedModule = typeof import('marked');
type DomPurifyModule = typeof import('dompurify');

const ALLOWED_URI_REGEXP = /^(?:(?:https?|mailto):|\/(?!\/)|#)/i;

@Injectable({
    providedIn: 'root',
})
export class MarkdownRenderService {
    private depsPromise?: Promise<[MarkedModule, DomPurifyModule]>;

    constructor(private sanitizer: DomSanitizer) {}

    private loadDeps(): Promise<[MarkedModule, DomPurifyModule]> {
        if (!this.depsPromise) {
            this.depsPromise = Promise.all([import('marked'), import('dompurify')]);
        }
        return this.depsPromise;
    }

    async renderToHtmlString(markdown: string, options?: { siteTitle?: string }): Promise<string> {
        const [{ marked }, domPurifyMod] = await this.loadDeps();
        const DOMPurify = domPurifyMod.default ?? (domPurifyMod as unknown as typeof import('dompurify').default);

        const source = options?.siteTitle
            ? (markdown || '').replace(/\{\{\s*siteTitle\s*\}\}/g, options.siteTitle)
            : (markdown || '');

        const rawHtml = await marked.parse(source, {
            gfm: true,
            breaks: true,
        });

        const cleanHtml = DOMPurify.sanitize(rawHtml, {
            ALLOWED_URI_REGEXP,
            FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'svg', 'math'],
            FORBID_ATTR: ['onerror', 'onload', 'onclick', 'style'],
        });

        const container = document.createElement('div');
        container.innerHTML = cleanHtml;
        container.querySelectorAll('a[href]').forEach((anchor) => {
            const href = anchor.getAttribute('href') || '';
            if (/^https?:\/\//i.test(href)) {
                anchor.setAttribute('target', '_blank');
                anchor.setAttribute('rel', 'noopener noreferrer');
            }
        });
        return container.innerHTML;
    }

    async render(markdown: string, options?: { siteTitle?: string }): Promise<SafeHtml> {
        const html = await this.renderToHtmlString(markdown, options);
        return this.sanitizer.bypassSecurityTrustHtml(html);
    }
}
