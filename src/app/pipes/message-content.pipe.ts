import { Pipe, PipeTransform } from '@angular/core';
import { Message } from '../entity/Message';
import { MessageContentType } from '../entity/MessageContentType';

export type MessageContentMode = 'html' | 'text' | 'title' | 'abstract';

const DEFAULT_ABSTRACT_MAX_LENGTH = 140;

/**
 * Resolves the displayable content, title, or abstract of a Message.
 *
 * mode = 'html' (default): returns an HTML string suitable for binding with [innerHTML].
 * mode = 'text': returns a plain-text preview with all HTML tags stripped, suitable
 *                for single-line snippets.
 * mode = 'title': returns threadTitle when set, or derives a fallback title from content.
 * mode = 'abstract': returns abstract when set, or derives a concise summary from content.
 */
@Pipe({ name: 'messageContent' })
export class MessageContentPipe implements PipeTransform {

    transform(message: Message | null | undefined, mode: MessageContentMode = 'html'): string {
        if (!message) {
            return '';
        }
        if (mode === 'title') {
            return this.resolveTitle(message);
        }
        if (mode === 'abstract') {
            return this.resolveAbstract(message);
        }
        const html = this.resolveHtml(message);
        if (mode === 'text') {
            return this.toPlainText(html);
        }
        return html;
    }

    private resolveTitle(message: Message): string {
        const explicitTitle = message.threadTitle?.trim();
        if (explicitTitle) {
            return explicitTitle;
        }
        const html = this.resolveHtml(message);
        const div = document.createElement('div');
        div.innerHTML = html;
        const heading = div.querySelector('h1, h2, h3, h4, h5, h6');
        const headingText = this.normalizeWhitespace(heading?.textContent || '');
        if (headingText) {
            return headingText;
        }
        const plainText = this.normalizeWhitespace(div.textContent || '');
        if (this.isLegacyDownloadStatusAlert(plainText)) {
            return 'Download Status Alert';
        }
        if (message.sender?.nickName) {
            return `Message from ${message.sender.nickName}`;
        }
        return 'System Notification';
    }

    private resolveAbstract(message: Message): string {
        const explicitAbstract = message.abstract?.trim();
        if (explicitAbstract) {
            return explicitAbstract;
        }
        const html = this.resolveHtml(message);
        const div = document.createElement('div');
        div.innerHTML = html;
        const plainText = this.normalizeWhitespace(div.textContent || '');
        if (this.isLegacyDownloadStatusAlert(plainText)) {
            const bangumiKeys = new Set(
                Array.from(div.querySelectorAll('li'))
                    .map(li => {
                        const anchor = li.querySelector('a');
                        return anchor?.getAttribute('href')?.trim() || this.normalizeWhitespace(anchor?.textContent || '');
                    })
                    .filter((val): val is string => !!val)
            );
            const episodeCount = div.querySelectorAll('tbody tr').length;
            if (bangumiKeys.size > 0) {
                const count = bangumiKeys.size;
                if (episodeCount > 0) {
                    return `${count} bangumi ${count === 1 ? 'has' : 'have'} episodes behind schedule (${episodeCount} ${episodeCount === 1 ? 'episode' : 'episodes'}).`;
                }
                return `${count} bangumi ${count === 1 ? 'has' : 'have'} episodes behind schedule.`;
            }
        }
        if (!message.threadTitle?.trim()) {
            const heading = div.querySelector('h1, h2, h3, h4, h5, h6');
            heading?.remove();
        }
        div.querySelectorAll('.footer, .footer-text').forEach(el => el.remove());
        const bodyText = this.normalizeWhitespace(div.textContent || '');
        if (bodyText.length > DEFAULT_ABSTRACT_MAX_LENGTH) {
            return `${bodyText.slice(0, DEFAULT_ABSTRACT_MAX_LENGTH).trimEnd()}…`;
        }
        return bodyText;
    }

    private isLegacyDownloadStatusAlert(plainText: string): boolean {
        return plainText.includes('episodes resources updating') && plainText.includes('behind schedule');
    }

    private resolveHtml(message: Message): string {
        switch (message.contentType) {
            case MessageContentType.Markdown:
                return message.renderedContent || message.content || '';
            case MessageContentType.Html:
                return message.content || '';
            case MessageContentType.Text:
            default:
                return this.escapeText(message.content || '');
        }
    }

    private escapeText(text: string): string {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    private toPlainText(html: string): string {
        const div = document.createElement('div');
        div.innerHTML = html;
        return this.normalizeWhitespace(div.textContent || '');
    }

    private normalizeWhitespace(value: string): string {
        return value.replace(/\s+/g, ' ').trim();
    }
}
