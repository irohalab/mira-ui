import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, ChangeDetectionStrategy } from '@angular/core';
import { BangumiPreview } from '../../../entity/admin/BangumiSearchResult';
import { NgClass } from '@angular/common';
import { A11yModule } from '@angular/cdk/a11y';
import { DARK_THEME, DarkThemeService, UIResponsiveImageWrapper } from '@irohalab/deneb-ui';
import { Subscription } from 'rxjs';

@Component({
    selector: 'result-detail',
    templateUrl: './result-detail.html',
    styleUrls: ['./result-detail.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass, A11yModule, UIResponsiveImageWrapper]
})
export class ResultDetail implements OnInit, OnDestroy {
    private _subscription = new Subscription();

    @Input()
    bangumi: BangumiPreview;

    @Input()
    showDetail: boolean = false;

    @Input() isSaving = false;
    @Input() saveError = '';

    @Output()
    finish = new EventEmitter<string|null>();

    isDarkTheme: boolean;

    constructor(private _darkThemeService: DarkThemeService) {
    }

    ngOnInit(): void {
        this._subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
    }

    ngOnDestroy(): void {
        this._subscription.unsubscribe();
    }

    back() {
        this.finish.emit(null);
    }

    done() {
        this.finish.emit(this.bangumi.itemId);
    }
}
