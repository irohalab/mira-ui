import { ChangeDetectionStrategy, Component, Input, OnChanges, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, Subscription } from 'rxjs';
import { TermDecision, TranslationGuide, TranslationTerm, VideoProcessRuleService } from './video-process-rule.service';

type Suggestion = TranslationGuide['suggestions'][number] & {
    decision: TermDecision['action'] | '';
    replacement: string;
};

@Component({
    selector: 'translation-guide',
    templateUrl: './translation-guide.html',
    styles: [':host { display: block; padding: 1.5rem; }'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [FormsModule]
})
export class TranslationGuideComponent implements OnChanges, OnDestroy {
    @Input() bangumiId: string;
    @Input() darkTheme = false;
    language = 'zh-Hans';
    loadedLanguage: string;
    guide: TranslationGuide;
    suggestions: Suggestion[] = [];
    busy = false;
    conflict = false;
    error = '';
    saved = false;
    private request?: Subscription;
    private currentBangumiId: string;

    constructor(private rules: VideoProcessRuleService) {}

    ngOnChanges(): void {
        if (this.bangumiId && this.currentBangumiId !== this.bangumiId) {
            this.currentBangumiId = this.bangumiId;
            this.guide = null;
            this.load();
        }
    }

    load(): void {
        const language = this.language.trim();
        this.update(this.rules.getTranslationGuide(this.bangumiId, language), language, false);
    }

    setAliases(term: TranslationTerm, aliases: string): void {
        term.aliases = aliases.split(',').map(value => value.trim()).filter(Boolean);
    }

    save(): void {
        const decisions: TermDecision[] = [];
        for (const {id, decision, replacement} of this.suggestions) {
            if (decision) {
                decisions.push(decision === 'correct' ? {id, action: decision, target: replacement.trim()} : {id, action: decision});
            }
        }
        this.update(this.rules.saveTranslationGuide(this.bangumiId, this.loadedLanguage, this.guide, decisions),
            this.loadedLanguage, true);
    }

    ngOnDestroy(): void {
        this.request?.unsubscribe();
    }

    private update(request: Observable<TranslationGuide>, language: string, saving: boolean): void {
        this.request?.unsubscribe();
        this.busy = true;
        this.error = '';
        this.saved = false;
        this.request = request.subscribe({
            next: guide => {
                this.loadedLanguage = language;
                this.guide = guide;
                this.suggestions = guide.suggestions.map(s => ({...s, decision: '', replacement: s.target}));
                this.busy = false;
                this.conflict = false;
                this.saved = saving;
            },
            error: err => {
                this.busy = false;
                this.conflict = err.status === 409;
                this.error = this.conflict
                    ? 'This guide changed elsewhere. Your edits are still here. Reload to discard them and get the latest version.'
                    : err.message || 'Could not update the translation guide.';
            }
        });
    }
}
