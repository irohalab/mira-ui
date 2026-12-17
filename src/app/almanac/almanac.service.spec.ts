import { HttpErrorResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AlmanacService } from './almanac.service';
import { AlmanacAdminService, getAlmanacErrorMessage } from '../admin/almanac/almanac-admin.service';

describe('AlmanacService & AlmanacAdminService HTTP error propagation', () => {
    let almanacService: AlmanacService;
    let almanacAdminService: AlmanacAdminService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
        });
        almanacService = TestBed.inject(AlmanacService);
        almanacAdminService = TestBed.inject(AlmanacAdminService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('AlmanacService.getEntry preserves HttpErrorResponse status 404', () => {
        let receivedError: unknown;
        almanacService.getEntry('missing-slug').subscribe({
            next: () => fail('expected 404 error'),
            error: (err) => {
                receivedError = err;
            },
        });

        const req = httpMock.expectOne((r) => r.url.endsWith('/almanac/entries/missing-slug'));
        req.flush({ message: 'Content not found' }, { status: 404, statusText: 'Not Found' });

        expect(receivedError instanceof HttpErrorResponse).toBeTrue();
        const httpErr = receivedError as HttpErrorResponse;
        expect(httpErr.status).toBe(404);
        expect(httpErr.error).toEqual({ message: 'Content not found' });
    });

    it('AlmanacAdminService.createEntry preserves HTTP 400 status and backend message without crashing', () => {
        let receivedError: unknown;
        almanacAdminService
            .createEntry({
                type: 'article',
                title: 'Test',
                content: 'Body',
                status: 'draft',
                minRole: 'Invited',
                sortOrder: 0,
            })
            .subscribe({
                next: () => fail('expected 400 error'),
                error: (err) => {
                    receivedError = err;
                },
            });

        const req = httpMock.expectOne((r) => r.url.endsWith('/admin/almanac/entries'));
        req.flush({ message: 'Slug already exists' }, { status: 400, statusText: 'Bad Request' });

        expect(receivedError instanceof HttpErrorResponse).toBeTrue();
        const httpErr = receivedError as HttpErrorResponse;
        expect(httpErr.status).toBe(400);
        expect(httpErr.error).toEqual({ message: 'Slug already exists' });
        expect(getAlmanacErrorMessage(httpErr, '保存失败')).toBe('Slug already exists');
    });

    it('getAlmanacErrorMessage handles string errors and falls back cleanly for empty or generic HttpErrorResponse', () => {
        const stringErr = new HttpErrorResponse({ status: 400, error: '无效参数', url: '/api/almanac' });
        expect(getAlmanacErrorMessage(stringErr, '保存失败')).toBe('无效参数');

        const emptyObjErr = new HttpErrorResponse({ status: 409, error: {}, url: '/api/almanac' });
        expect(getAlmanacErrorMessage(emptyObjErr, '保存失败')).toBe('保存失败');

        const rawServerErr = new HttpErrorResponse({ status: 500, statusText: 'Server Error', url: '/api/almanac' });
        expect(getAlmanacErrorMessage(rawServerErr, '保存失败')).toBe('保存失败');
    });
});
