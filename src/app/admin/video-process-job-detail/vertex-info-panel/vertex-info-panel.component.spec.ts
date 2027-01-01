import { provideZoneChangeDetection } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { DarkThemeService, UIDialogRef } from '@irohalab/deneb-ui';
import { of, Subject } from 'rxjs';
import { ActionType } from '../../../entity/action-type';
import { LogType, TranslatorReply } from '../../video-process-manager/LogType';
import { VideoProcessManagerService } from '../../video-process-manager/video-process-manager.service';
import { FfmpegLog } from './ffmpeg-log';
import { VertexInfoPanelComponent } from './vertex-info-panel.component';

describe('Vertex info panel', () => {
    function setup(actionType: ActionType) {
        const logs = new Subject<LogType>();
        const replies = new Subject<TranslatorReply>();
        const stream = jasmine.createSpy('streamingTranslatorLog').and.returnValue(replies);
        TestBed.configureTestingModule({
            imports: [VertexInfoPanelComponent],
            providers: [
                provideZoneChangeDetection(),
                {provide: UIDialogRef, useValue: {close: jasmine.createSpy('close')}},
                {provide: DarkThemeService, useValue: {themeChange: of('light')}},
                {provide: VideoProcessManagerService, useValue: {streamingTranslatorLog: stream, streamingVertexLog: () => logs}},
            ],
        });
        const fixture = TestBed.createComponent(VertexInfoPanelComponent);
        fixture.componentRef.setInput('vertex', {id: 'vertex-1', jobId: 'job-1', actionType, action: {}});
        fixture.detectChanges();
        const log = (msg: string) => logs.next({level: 30, time: '2027-01-01T00:00:00Z', msg});
        return {fixture, element: fixture.nativeElement as HTMLElement, replies, stream, log, logs};
    }

    it('updates one FFmpeg line in place without adding reports to the scrolling history', fakeAsync(() => {
        const {fixture, element, log} = setup(ActionType.Convert);
        element.querySelector<HTMLButtonElement>('.vertex-log-action button').click();
        fixture.detectChanges();
        log('Input #0, matroska\n  Dura');
        log('tion: 01:00:00.00, start: 0.0\nInput #1, aac\n  Duration: 00:10:00.00\n');
        log('frame=   12 fps=0.0 q=28.0 size= 0KiB time=N/A bitrate=N/A\r');
        fixture.detectChanges();
        const status = element.querySelector('.ffmpeg-status code');
        expect(status.textContent).toContain('frame=   12');
        expect(element.querySelector('progress')).toBeNull();

        log('frame=120 fps= 40 q=28.0 time=00:00:05.00\r[decoder] warning\nframe=43200 fps= 41 q=28.0 time=00:');
        log('30:00.00 bitrate=2087.5kbits/s speed=1.7x\r');
        tick(100);
        fixture.detectChanges();
        expect(element.querySelector('.ffmpeg-status code')).toBe(status);
        expect(status.textContent).toContain('frame=43200');
        expect(status.textContent).toContain('speed=1.7x');
        expect(element.querySelector('progress').value).toBe(50);
        const history = element.querySelector('stream-log-viewer');
        expect(history.textContent).toContain('[decoder] warning');
        expect(history.textContent).not.toContain('frame=');

        log('frame=86401 fps= 41 q=-1.0 Lsize= 100KiB time=01:00:00.01 bitrate=2087.5kbits/s\n');
        fixture.detectChanges();
        expect(element.querySelector('progress').value).toBeLessThan(100);
        log('vertex finished, output: video.mp4');
        tick(100);
        fixture.detectChanges();
        expect(element.querySelector('progress').value).toBe(100);
        expect(status.textContent).toContain('Lsize=');
        expect(history.textContent).toContain('vertex finished');
    }));

    it('keeps the last frame visible without inventing a duration or treating log end as success', fakeAsync(() => {
        const {fixture, element, log, logs} = setup(ActionType.Convert);
        fixture.componentInstance.showLog();
        fixture.detectChanges();
        log('Duration: N/A, start: 0\nDuration: 00:05:00.00, start: 0\n');
        log('frame=74937 fps= 41 q=28.0 size= 796416KiB time=00:52:05.41 bitrate=2087.5kbits/s\r');
        log('Conversion failed!\n');
        logs.complete();
        tick(100);
        fixture.detectChanges();
        expect(element.querySelector('.ffmpeg-status').textContent).toContain('frame=74937');
        expect(element.querySelector('progress')).toBeNull();
        expect(element.querySelector('stream-log-viewer').textContent).toContain('Conversion failed!');
    }));

    it('handles a stderr chunk boundary anywhere in a status line, including the bitrate and speed', () => {
        const status = 'frame=74937 fps= 41 q=28.0 size= 796416KiB time=00:52:05.41 bitrate=2087.5kbits/s speed=1.7x';
        const entry = {level: 30, time: '2027-01-01T00:00:00Z'};
        for (let split = 1; split < status.length; split++) {
            const ffmpeg = new FfmpegLog();
            const history = ffmpeg.read({...entry, msg: status.slice(0, split)});
            history.push(...ffmpeg.read({...entry, msg: status.slice(split) + '\r'}));
            expect(history).withContext(`split at ${split}`).toEqual([]);
            expect(ffmpeg.status).withContext(`split at ${split}`).toBe(status);
        }
    });

    it('does not move the scrollback or signal success when a running stream fails', fakeAsync(() => {
        const {fixture, element, log, logs} = setup(ActionType.Convert);
        fixture.componentInstance.showLog();
        fixture.detectChanges();
        log('Duration: 00:01:00.00, start: 0\n' + 'normal log line\n'.repeat(60));
        log('frame=1 fps=0.0 time=00:00:00.00\r');
        tick(100);
        fixture.detectChanges();
        const scrollback = element.querySelector('.infinite-list');
        expect(scrollback.scrollHeight).toBeGreaterThan(scrollback.clientHeight);
        scrollback.scrollTop = 100;
        scrollback.dispatchEvent(new Event('scroll'));
        const height = scrollback.scrollHeight;
        for (let frame = 2; frame <= 100; frame++) {
            log(`frame=${frame} fps= 40 time=00:00:15.00\r`);
        }
        tick(100);
        fixture.detectChanges();
        expect(scrollback.scrollHeight).toBe(height);
        expect(scrollback.scrollTop).toBe(100);
        expect(element.querySelector('.ffmpeg-status').textContent).toContain('frame=100');
        logs.error(new Error('disconnected'));
        fixture.detectChanges();
        expect(element.querySelector('[role=alert]').textContent).toContain('Could not stream');
        expect(element.querySelector('progress').value).toBe(25);
    }));

    it('leaves other vertex logs in the scrolling history', fakeAsync(() => {
        const {fixture, element, log} = setup(ActionType.Extract);
        fixture.componentInstance.showLog();
        fixture.detectChanges();
        log('frame=123 fps=24 time=00:00:05.12');
        tick(100);
        fixture.detectChanges();
        expect(element.querySelector('.ffmpeg-status')).toBeNull();
        expect(element.querySelector('stream-log-viewer').textContent).toContain('frame=123');
    }));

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
