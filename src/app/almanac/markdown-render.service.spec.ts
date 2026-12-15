import { TestBed } from '@angular/core/testing';
import { MarkdownRenderService } from './markdown-render.service';
import { extractPlainTextExcerpt } from '../entity/almanac';

describe('MarkdownRenderService', () => {
    let service: MarkdownRenderService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(MarkdownRenderService);
    });

    it('renders GFM markdown, substitutes siteTitle, and marks external links with noopener', async () => {
        const html = await service.renderToHtmlString(
            '# Welcome to {{siteTitle}}\n\nVisit [External](https://example.com) or [Internal](/almanac/news).',
            { siteTitle: 'mira' }
        );

        expect(html).toContain('<h1>Welcome to mira</h1>');
        expect(html).toContain('href="https://example.com"');
        expect(html).toContain('target="_blank"');
        expect(html).toContain('rel="noopener noreferrer"');
        expect(html).toContain('href="/almanac/news"');
    });

    it('strips scripts, event handlers, and javascript: URIs', async () => {
        const html = await service.renderToHtmlString(
            '<script>alert(1)</script><img src="x" onerror="alert(2)">\n\n[Click](javascript:alert(3))\n\n<a href="javascript:alert(4)">Bad</a>'
        );

        expect(html).not.toContain('<script');
        expect(html).not.toContain('onerror');
        expect(html).not.toContain('href="javascript:');
    });

    it('extracts concise plain-text excerpts from Markdown', () => {
        const excerpt = extractPlainTextExcerpt('## **值得一看**\n\n这是一部[佳作](https://example.com)！', 50);
        expect(excerpt).toBe('值得一看 这是一部佳作！');
    });
});
