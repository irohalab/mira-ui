import { Component, ElementRef, Input, OnChanges, ViewChild } from '@angular/core';

@Component({
    selector: 'video-subtitle-cue',
    template: '<span #content></span>',
    host: {
        'dir': 'auto',
        '[style.text-align]': 'cue.align',
        '[style.position]': 'cue.line === "auto" ? null : "absolute"',
        '[style.top]': 'top',
        '[style.bottom]': 'bottom',
        '[style.transform]': 'anchor'
    },
    styles: [`
        :host {
            display: block;
            width: 100%;
            overflow-wrap: anywhere;
        }
        span {
            background-color: var(--subtitle-background, transparent);
            -webkit-box-decoration-break: clone;
            box-decoration-break: clone;
        }
    `]
})
export class SubtitleCueComponent implements OnChanges {
    @Input({required: true}) cue: VTTCue;
    @ViewChild('content', {static: true}) content: ElementRef<HTMLSpanElement>;

    top: string | null;
    bottom: string | null;
    anchor: string | null;

    ngOnChanges(): void {
        // Use the browser's parsed WebVTT fragment, never the raw subtitle text as HTML.
        this.content.nativeElement.replaceChildren(this.cue.getCueAsHTML());
        const {line, snapToLines, lineAlign} = this.cue;
        this.top = this.bottom = this.anchor = null;
        if (line === 'auto') {
            return;
        }
        if (snapToLines) {
            if (line < 0) {
                this.bottom = `${-line - 1}lh`;
            } else {
                this.top = `${line}lh`;
            }
        } else {
            this.top = `${line}%`;
            const offset = lineAlign === 'end' ? 100 : lineAlign === 'center' ? 50 : 0;
            // Clamp the cue box to the picture even when the browser omits lineAlign.
            const y = `var(--picture-height) * ${line / 100}`;
            this.anchor = `translateY(clamp(0px - ${y}, -${offset}%, var(--picture-height) - ${y} - 100%))`;
        }
    }
}
