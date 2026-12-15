import { Component, HostBinding, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { Title } from '@angular/platform-browser';
import { environment } from '../../../environments/environment';
import { DARK_THEME, DarkThemeService } from '@irohalab/deneb-ui';
import { NgClass } from '@angular/common';

@Component({
    selector: 'apps-guide',
    templateUrl: './apps.html',
    styleUrls: ['./apps.less'],
    imports: [NgClass]
})
export class AppsComponent implements OnInit, OnDestroy {
    private _subscription = new Subscription();

    siteTitle = environment.siteTitle;
    expanded1 = false;
    expanded2 = false;

    @HostBinding('class.dark-theme')
    isDarkTheme: boolean;

    constructor(private _darkThemeService: DarkThemeService,
                titleService: Title) {
        titleService.setTitle(`Apps - ${environment.siteTitle}`);
    }

    ngOnInit(): void {
        this._subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => {this.isDarkTheme = theme === DARK_THEME;})
        );
    }

    ngOnDestroy(): void {
        this._subscription.unsubscribe();
    }

    expand1(): void {
        this.expanded1 = true;
    }

    expand2(): void {
        this.expanded2 = true;
    }
}
