import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DarkThemeService, UIDialogRef, UIToast } from '@irohalab/deneb-ui';
import { of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { DownloadEditorComponent } from './download-editor.component';

describe('Direct download editor', () => {
    let fixture: ComponentFixture<DownloadEditorComponent>;
    let http: HttpTestingController;
    let root: HTMLElement;
    const url = `${environment.resourceProvider}/admin/episode/download-directly`;
    const binding = {fileName: '02.mkv', filePath: 'Show/02.mkv', epsNo: 2, downloadUrl: 'magnet:?xt=urn:btih:batch'};

    beforeEach(async () => {
        TestBed.configureTestingModule({
            imports: [DownloadEditorComponent],
            providers: [
                provideHttpClient(withXhr()), provideHttpClientTesting(),
                {provide: DarkThemeService, useValue: {themeChange: of('light')}},
                {provide: UIToast, useValue: {makeText: () => ({show: jasmine.createSpy()})}},
                {provide: UIDialogRef, useValue: {close: jasmine.createSpy()}}
            ]
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DownloadEditorComponent);
        const editor = fixture.componentInstance;
        editor.bangumiId = 'show';
        editor.resourceGroupId = 'group';
        editor.downloadUrl = binding.downloadUrl;
        editor.files = ['01.mkv', '02.mkv', 'sub.ass'].map((name, i) => ({
            file: {name, path: `Show/${name}`, ext: name.slice(-4), size: '1024'},
            epsNo: i === 2 ? null : i + 1,
            role: i === 2 ? 'skip' : 'video'
        }));
        root = fixture.nativeElement;
        fixture.detectChanges();
        await fixture.whenStable();
    });

    afterEach(() => http.verify());

    function click(selector: string): void {
        root.querySelector<HTMLElement>(selector).click();
        fixture.detectChanges();
    }

    it('submits only bound videos and explicitly selected extras in partial mode', () => {
        click('ui-toggle label');
        click('.footer .small.button');
        click('input[aria-label="附加文件 Show/sub.ass"]');
        click('.footer .primary');
        http.expectNone(url);
        click('input[aria-label="绑定视频 Show/02.mkv"]');
        click('.footer .primary');
        const request = http.expectOne(url);
        expect(request.request.body).toEqual({
            bangumiId: 'show', rgId: 'group', urlEpsList: [binding],
            partialDownload: true, otherFiles: ['Show/sub.ass']
        });
        request.flush({prepared: 1, skipped: 0});
    });

    it('keeps roles exclusive and restores the original full-download payload when switched off', () => {
        expect(root.querySelector('input[aria-label^="附加文件"]')).toBeNull();
        click('ui-toggle label');
        click('input[aria-label="附加文件 Show/01.mkv"]');
        expect(root.querySelector<HTMLInputElement>('input[aria-label="绑定视频 Show/01.mkv"]').checked).toBeFalse();
        click('ui-toggle label');
        click('.footer .primary');
        const request = http.expectOne(url);
        expect(request.request.body).toEqual({bangumiId: 'show', rgId: 'group', urlEpsList: [binding]});
        request.flush({prepared: 1, skipped: 0});
    });
});
