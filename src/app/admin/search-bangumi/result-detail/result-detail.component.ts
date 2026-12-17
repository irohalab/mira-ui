import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, ChangeDetectionStrategy } from '@angular/core';
import { BangumiSearchResult } from '../../../entity/admin/BangumiSearchResult';
import { NgClass } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DARK_THEME, DarkThemeService } from '@irohalab/deneb-ui';
import { Subscription } from 'rxjs';

@Component({
    selector: 'result-detail',
    templateUrl: './result-detail.html',
    styleUrls: ['./result-detail.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [NgClass, FormsModule]
})
export class ResultDetail implements OnInit, OnDestroy {
    private _subscription = new Subscription();

    @Input()
    bangumi: BangumiSearchResult;

    @Input()
    showDetail: boolean = false;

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
