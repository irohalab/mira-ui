import { inject, Injectable, signal } from '@angular/core';
import { reportError } from '../../../helpers/error-reporting';
import { PersistStorage } from '../../user-service';
import { CorePlayer, DEFAULT_SUBTITLE_STYLE, SubtitleStyle } from './settings';

type SubtitlePreferences = SubtitleStyle & { enabled: boolean; language: string };

@Injectable()
export class SubtitleSettingsService {
    private readonly storage = inject(PersistStorage);
    private readonly state = signal(this.readPreferences());
    readonly preferences = this.state.asReadonly();

    setSelection(enabled: boolean, language = this.preferences().language): void {
        this.save({enabled, language});
    }

    updateStyle(changes: Partial<SubtitleStyle>): void {
        this.save(changes);
    }

    resetStyle(): void {
        this.updateStyle(DEFAULT_SUBTITLE_STYLE);
    }

    private save(changes: Partial<SubtitlePreferences>): void {
        this.state.update(current => ({...current, ...changes}));
        this.storage.setItem(CorePlayer.SUBTITLES, JSON.stringify(this.state()));
    }

    private readPreferences(): SubtitlePreferences {
        const defaults = {...DEFAULT_SUBTITLE_STYLE, enabled: true, language: ''};
        const saved = this.storage.getItem(CorePlayer.SUBTITLES, null);
        if (saved === null) {
            return defaults;
        }
        try {
            const value: Partial<SubtitlePreferences> = JSON.parse(saved);
            const validColor = (color: string) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
            const inRange = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;
            if (value && typeof value.enabled === 'boolean' && typeof value.language === 'string'
                && inRange(value.fontScale, 50, 200) && inRange(value.bottomMargin, 0, 30)
                && inRange(value.opacity, 0, 100) && inRange(value.backdropOpacity, 0, 100)
                && validColor(value.color) && validColor(value.outlineColor) && validColor(value.backdropColor)
                && typeof value.outline === 'boolean' && typeof value.backdrop === 'boolean'
                && typeof value.mergeLines === 'boolean') {
                return {...defaults, ...value};
            }
        } catch (error) {
            if (!(error instanceof SyntaxError)) {
                throw error;
            }
        }
        reportError(new Error('Invalid saved subtitle preferences'), {context: 'SubtitleSettingsService.readPreferences'});
        return defaults;
    }
}
