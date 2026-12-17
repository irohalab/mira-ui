import { fromEvent as observableFromEvent, Subscription } from 'rxjs';

import { filter, switchMap } from 'rxjs/operators';
import { AfterViewInit, Component, ElementRef, Input, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { User } from '../../entity';
import { UserService } from '../../user-service';
import { DARK_THEME, DarkThemeService, UIPopover } from '@irohalab/deneb-ui';
import { UserActionPanelComponent } from './user-action-panel/user-action-panel.component';
import { NgClass } from '@angular/common';

@Component({
    selector: 'user-action',
    templateUrl: './user-action.html',
    imports: [
        NgClass
    ],
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./user-action.less']
})
export class UserActionComponent implements OnInit, OnDestroy, AfterViewInit {
    private subscription = new Subscription();

    @Input()
    user: User;

    isDarkTheme = false;

    @ViewChild('userActionLink', {static: false}) userActionLinkRef: ElementRef;

    constructor(private userService: UserService,
                private darkThemeService: DarkThemeService,
                private _popover: UIPopover,) {
    }

    logout() {
        this.userService.logout();
    }

    ngOnInit(): void {
        this.subscription.add(
            this.darkThemeService.themeChange.subscribe(theme => {
                this.isDarkTheme = theme === DARK_THEME;
            })
        );
        this.subscription.add(
            this.userService.userInfo
                .subscribe(user => {
                    console.log(user);
                    this.user = user;
                })
        );
    }

    ngAfterViewInit(): void {
        const userActionLinkElement = this.userActionLinkRef?.nativeElement;
        if (!userActionLinkElement) {
            return;
        }
        this.subscription.add(
            observableFromEvent(userActionLinkElement, 'click').pipe(
                switchMap(() => {
                    const popoverRef = this._popover.createPopover(userActionLinkElement, UserActionPanelComponent, 'bottom-end');
                    popoverRef.componentInstance.user = this.user;
                    return popoverRef.afterClosed();
                }),
                filter(result => !!result),)
                .subscribe((result) => {
                    if (result === 'logout') {
                        this.logout();
                    }
                    console.log(result);
                })
        );
    }

    ngOnDestroy(): void {
        this.subscription.unsubscribe();
    }

    protected readonly User = User;
}
