import { HttpClient } from '@angular/common/http';
import { Component, HostBinding, OnDestroy, OnInit } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { DARK_THEME, DarkThemeService, UIToast, UIToastComponent, UIToastRef } from '@irohalab/deneb-ui';
import { Subscription } from 'rxjs';
import { map } from 'rxjs/operators';
import { PERM_NAME, WebHook } from '../../entity/web-hook';
import { environment } from '../../../environments/environment';
import { NgClass } from '@angular/common';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'web-hook',
    templateUrl: './web-hook.html',
    styleUrls: ['./web-hook.less'],
    imports: [NgClass, RouterLink]
})
export class WebHookComponent implements OnInit, OnDestroy {
    private _subscription = new Subscription();
    private _toastRef: UIToastRef<UIToastComponent>;

    webHookList: WebHook[];
    siteTitle = environment.siteTitle;

    @HostBinding('class.dark-theme')
    isDarkTheme: boolean;

    constructor(private _http: HttpClient,
                private _darkThemeService: DarkThemeService,
                toastService: UIToast,
                titleService: Title) {
        titleService.setTitle(`Web Hook列表 - ${environment.siteTitle}`);
        this._toastRef = toastService.makeText();
    }

    ngOnInit(): void {
        this._subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
        this._subscription.add(
            this._http.get<{data: any[]}>('/api/web-hook/').pipe(
                map((res) => {
                    return res.data.map(webHook => {
                        if (webHook.permissions) {
                            webHook.permissions = JSON.parse(webHook.permissions as string) as string[];
                        } else {
                            webHook.permissions = []
                        }
                        webHook.permissions = webHook.permissions.map((perm_key: string) => PERM_NAME[perm_key]);
                        return webHook as WebHook;
                    });
                }))
                .subscribe((webHookList) => {
                    this.webHookList = webHookList;
                }, (err) => {
                    if (err.status && err.status !== 502 && err.status !== 504) {
                        this._toastRef.show(err.message);
                    } else {
                        this._toastRef.show('网络错误');
                    }
                })
        );
    }

    ngOnDestroy(): void {
        this._subscription.unsubscribe();
    }

}
