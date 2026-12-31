import { provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DarkThemeService, UIDialogRef } from '@irohalab/deneb-ui';
import { of, Subject } from 'rxjs';
import { ActionType } from '../../../entity/action-type';
import { TranslatorReply } from '../../video-process-manager/LogType';
import { VideoProcessManagerService } from '../../video-process-manager/video-process-manager.service';
import { VertexInfoPanelComponent } from './vertex-info-panel.component';

describe('Vertex translator chat', () => {
    function setup(actionType: ActionType) {
        const replies = new Subject<TranslatorReply>();
        const stream = jasmine.createSpy('streamingTranslatorLog').and.returnValue(replies);
        TestBed.configureTestingModule({
            imports: [VertexInfoPanelComponent],
            providers: [
                provideZoneChangeDetection(),
                {provide: UIDialogRef, useValue: {close: jasmine.createSpy('close')}},
                {provide: DarkThemeService, useValue: {themeChange: of('light')}},
                {provide: VideoProcessManagerService, useValue: {streamingTranslatorLog: stream}},
            ],
        });
        const fixture = TestBed.createComponent(VertexInfoPanelComponent);
        fixture.componentRef.setInput('vertex', {id: 'vertex-1', jobId: 'job-1', actionType, action: {}});
        fixture.detectChanges();
        return {fixture, element: fixture.nativeElement as HTMLElement, replies, stream};
    }

    it('loads replies for this translation vertex on demand and keeps them separate from progress', () => {
        const {fixture, element, replies, stream} = setup(ActionType.TranslateSubtitle);
        expect(stream).not.toHaveBeenCalled();
        const tabs = element.querySelectorAll<HTMLButtonElement>('.vertex-log-container .menu button');
        tabs[1].click();
        fixture.detectChanges();
        expect(stream).toHaveBeenCalledOnceWith('job-1', 'vertex-1');
        replies.next({
            stage: 'recheck', range: 'c14-c273', attempt: 2, timestamp: '2026-12-29T20:42:55Z', model: 'translator',
            response: {issues: [{id: 'c17', reason: 'address', correction: '<em>水野同学</em>'}]}
        });
        replies.complete();
        fixture.detectChanges();
        expect(element.querySelector('summary').textContent).toContain('Recheck');
        expect(element.querySelector('summary').textContent).toContain('c14-c273');
        expect(element.querySelector('pre').textContent).toContain('address');
        expect(element.querySelector('pre').textContent).toContain('<em>水野同学</em>');
        expect(element.querySelector('pre em')).toBeNull();
        tabs[0].click();
        fixture.detectChanges();
        expect(element.querySelector('.translator-chat')).toBeNull();
        tabs[1].click();
        fixture.detectChanges();
        expect(stream).toHaveBeenCalledTimes(1);
        expect(element.querySelector('pre').textContent).toContain('c17');
    });

    it('does not offer the translator chat for a conversion vertex', () => {
        const {element, stream} = setup(ActionType.Convert);
        expect(element.textContent).not.toContain('Translator Chat');
        expect(element.textContent).toContain('Show Vertex Log');
        expect(stream).not.toHaveBeenCalled();
    });

    it('shows the exact unparsed listener reply as text with its window and attempt', () => {
        const {fixture, element, replies} = setup(ActionType.TranslateSubtitle);
        element.querySelectorAll<HTMLButtonElement>('.vertex-log-container .menu button')[1].click();
        const content = '  ```json\n{"note":"<em>incomplete</em>"\n```  ';
        replies.next({
            stage: 'listen', range: 'c1-c26', attempt: 3, timestamp: '2026-12-31T17:21:45Z', model: 'listener',
            response: {windowId: 'w1', content}
        });
        fixture.detectChanges();
        const summary = element.querySelector('summary').textContent;
        expect(summary).toContain('w1');
        expect(summary).toContain('c1-c26');
        expect(summary).toContain('Attempt 3');
        expect(element.querySelector('pre').textContent).toBe(content);
        expect(element.querySelector('pre em')).toBeNull();
    });

    it('distinguishes a failed stream from a vertex with no recorded replies', () => {
        const {fixture, element, replies, stream} = setup(ActionType.TranslateSubtitle);
        element.querySelectorAll<HTMLButtonElement>('.vertex-log-container .menu button')[1].click();
        fixture.detectChanges();
        replies.error(new Error('private details'));
        fixture.detectChanges();
        expect(element.querySelector('[role=alert]').textContent).toContain('Could not load');
        expect(element.textContent).not.toContain('private details');
        stream.and.returnValue(of());
        element.querySelector<HTMLButtonElement>('[role=alert] button').click();
        fixture.detectChanges();
        expect(element.textContent).toContain('No translator replies were recorded');
    });
});
