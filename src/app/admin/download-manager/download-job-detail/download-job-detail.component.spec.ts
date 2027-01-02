import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DarkThemeService, UIDialogRef, UIToast } from '@irohalab/deneb-ui';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { DownloadJob } from '../../../entity/DownloadJob';
import { DownloadJobStatus } from '../../../entity/DownloadJobStatus';
import { AdminService } from '../../admin.service';
import { DownloadManagerService } from '../download-manager.service';
import { DownloadJobDetailComponent } from './download-job-detail.component';

describe('Download job complete message', () => {
    const base = `${environment.resourceProvider}/admin/download`;
    const proxy = `${base}/proxy`;
    const resend = {method: 'PUT', url: '/download/job/job-1/resend-finish-message'};
    const mapping = [
        {videoId: 'v1', filePath: '01.mkv', episodeNo: '1'},
        {videoId: 'v2', filePath: '02.mkv', episodeNo: '2.5'}
    ];
    let fixture: ComponentFixture<DownloadJobDetailComponent>;
    let http: HttpTestingController;
    let root: HTMLElement;
    let toast: jasmine.Spy;

    beforeEach(() => {
        toast = jasmine.createSpy('show');
        TestBed.configureTestingModule({
            imports: [DownloadJobDetailComponent],
            providers: [
                provideHttpClient(withXhr()), provideHttpClientTesting(),
                {provide: AdminService, useValue: {}},
                {provide: DarkThemeService, useValue: {themeChange: of('light')}},
                {provide: UIDialogRef, useValue: {}},
                {provide: UIToast, useValue: {makeText: () => ({show: toast})}}
            ]
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DownloadJobDetailComponent);
        root = fixture.nativeElement;
        const job = Object.assign(new DownloadJob(), {id: 'job-1', status: DownloadJobStatus.Complete, fileMapping: mapping});
        fixture.componentInstance.job = job;
        const manager = TestBed.inject(DownloadManagerService);
        spyOn(manager, 'getJob').and.returnValue(of(job));
        spyOn(manager, 'getJobContent').and.returnValue(of([]));
    });

    afterEach(() => http.verify());

    function click(selector: string): void {
        root.querySelector<HTMLElement>(selector).click();
        fixture.detectChanges();
    }

    function openSelection(): void {
        fixture.detectChanges();
        click('.job-actions .labeled');
        http.expectNone(proxy);
        http.expectOne(`${base}/file-mapping`).flush({data: [
            {...mapping[0], episode: {name: 'First'}},
            {...mapping[1], episode: {episodeNo: 3, nameCn: 'Special'}}
        ]});
        fixture.detectChanges();
    }

    it('defaults to all from the job list and resends only checked IDs after confirmation', () => {
        openSelection();
        expect(root.querySelector<HTMLInputElement>('#resend-all').checked).toBeTrue();
        expect(root.querySelector('.resend-files').textContent).toContain('First');
        const second = root.querySelector('label[for="resend-v2"]').textContent;
        expect(second).toContain('Episode 2.5');
        expect(second).toContain('Special');
        expect(second).toContain('v2');
        click('#resend-all');
        expect(root.querySelector<HTMLButtonElement>('.primary').disabled).toBeTrue();
        click('#resend-v1');
        click('.primary');
        const request = http.expectOne(proxy);
        expect(request.request.body).toEqual({...resend, body: {videoIds: ['v1']}});
        request.flush({data: {status: 'succeeded'}});
        expect(toast).toHaveBeenCalledWith('Complete message sent.');
    });

    it('defaults to the active video on every open and never widens a failed resend', () => {
        fixture.componentInstance.defaultVideoId = 'v2';
        openSelection();
        expect(root.querySelector<HTMLInputElement>('#resend-v1').checked).toBeFalse();
        expect(root.querySelector<HTMLInputElement>('#resend-v2').checked).toBeTrue();
        click('#resend-v1');
        click('.resend-selection button:not(.primary)');
        openSelection();
        click('.primary');
        const request = http.expectOne(proxy);
        expect(request.request.body).toEqual({...resend, body: {videoIds: ['v2']}});
        request.flush({message: 'Mapping changed'}, {status: 400, statusText: 'Bad Request'});
        expect(toast).toHaveBeenCalledWith('Mapping changed');
    });

    it('blocks a stale video context rather than selecting the entire mapping', () => {
        fixture.componentInstance.defaultVideoId = 'removed';
        fixture.detectChanges();
        click('.job-actions .labeled');
        expect(toast).toHaveBeenCalledWith(jasmine.stringMatching(/no longer linked/));
        fixture.componentInstance.job.fileMapping = null;
        click('.job-actions .labeled');
        expect(toast).toHaveBeenCalledTimes(2);
    });

    it('keeps the single click and bodyless resend for an unmapped job', () => {
        fixture.componentInstance.job.fileMapping = null;
        fixture.componentInstance.job.videoId = 'v1';
        fixture.componentInstance.defaultVideoId = 'v1';
        fixture.detectChanges();
        click('.job-actions .labeled');
        const request = http.expectOne(proxy);
        expect(request.request.body).toEqual(resend);
        request.flush({data: {status: 'succeeded'}});
    });
});
