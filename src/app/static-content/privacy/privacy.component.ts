import { Component, ChangeDetectionStrategy } from '@angular/core';

@Component({
    selector: 'privacy',
    templateUrl: './privacy.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styles: [`
        @import "../static-content.dark.less";
        .parent-dark-theme();
    `]
})
export class PrivacyComponent {
}
