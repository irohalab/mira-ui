import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { TranslationGuideComponent } from './translation-guide.component';
import { TranslationGuide } from './video-process-rule.service';

describe('Translation guide', () => {
    it('submits reviewed decisions through the admin proxy and retains edits on a stale revision', () => {
        TestBed.configureTestingModule({
            imports: [TranslationGuideComponent],
            providers: [provideZoneChangeDetection(), provideHttpClient(withXhr()), provideHttpClientTesting()]
        });
        const http = TestBed.inject(HttpTestingController);
        const proxy = `${environment.resourceProvider}/admin/video-process/proxy`;
        const url = '/rule/bangumi/series/translation-guide/zh-Hans';
        const fixture = TestBed.createComponent(TranslationGuideComponent);
        fixture.componentRef.setInput('bangumiId', 'series');
        fixture.detectChanges();
        const read = http.expectOne(proxy);
        expect(read.request.body).toEqual({method: 'GET', url});
        const guide: TranslationGuide = {
            prompt: '', revision: 4, approvedTerms: [],
            suggestions: [{id: '1', source: 'Mizuno', target: '水野'}, {id: '2', source: 'Watch', target: '守夜人'}]
        };
        read.flush({status: 0, data: guide});
        const editor = fixture.componentInstance;
        editor.guide.prompt = 'Keep honorifics';
        editor.suggestions[1].decision = 'correct';
        editor.suggestions[1].replacement = '监察局';
        editor.save();
        const save = http.expectOne(proxy);
        expect(save.request.body).toEqual({
            method: 'PUT', url, body: {
                revision: 4, prompt: 'Keep honorifics', approvedTerms: [],
                decisions: [{id: '2', action: 'correct', target: '监察局'}]
            }
        });
        save.flush({message: 'Conflict'}, {status: 409, statusText: 'Conflict'});
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Reload');
        expect(editor.guide.prompt).toBe('Keep honorifics');
        expect(editor.suggestions[1].replacement).toBe('监察局');
        editor.load();
        http.expectOne(proxy).flush({status: 0, data: {...guide, revision: 5}});
        expect(editor.conflict).toBeFalse();
        expect(editor.guide.revision).toBe(5);
        http.verify();
    });
});
