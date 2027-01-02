import { ElementRef, provideZoneChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { DARK_THEME, DarkThemeService, UIDialog, UIDialogRef, UIToast } from '@irohalab/deneb-ui';
import { of, Subject } from 'rxjs';
import { AgentLogStreamEvent } from '../../entity/AgentPlanningLog';
import { VideoProcessJob } from '../../entity/VideoProcessJob';
import { VideoProcessJobStatus } from '../../entity/VideoProcessJobStatus';
import { AdminService } from '../admin.service';
import { VideoProcessManagerService } from '../video-process-manager/video-process-manager.service';
import { VideoProcessJobDetailComponent } from './video-process-job-detail.component';

describe('VideoProcessJobDetailComponent', () => {
    let managerService: jasmine.SpyObj<VideoProcessManagerService>;
    let adminService: jasmine.SpyObj<AdminService>;
    let router: jasmine.SpyObj<Router>;
    let title: jasmine.SpyObj<Title>;
    let job: VideoProcessJob;

    beforeEach(() => {
        job = {
            id: 'job-1',
            status: VideoProcessJobStatus.Finished,
            jobMessage: {bangumiId: 'bangumi-1', videoId: 'video-1'},
            stateHistory: []
        } as VideoProcessJob;
        managerService = jasmine.createSpyObj<VideoProcessManagerService>('VideoProcessManagerService', [
            'getJob',
            'getVertices',
            'streamingAgentLog',
            'cancelJob',
            'pauseJob',
            'resumeJob'
        ]);
        managerService.getJob.and.returnValue(of(job));
        managerService.getVertices.and.returnValue(of([]));
        managerService.streamingAgentLog.and.returnValue(of());
        adminService = jasmine.createSpyObj<AdminService>('AdminService', ['getBangumi', 'listResourceGroups']);
        adminService.getBangumi.and.returnValue(of({id: 'bangumi-1', episodes: []} as any));
        adminService.listResourceGroups.and.returnValue(of([]));
        router = jasmine.createSpyObj<Router>('Router', ['navigate']);
        title = jasmine.createSpyObj<Title>('Title', ['setTitle']);
    });

    it('loads the job from ActivatedRoute in normal page mode', () => {
        const component = createComponent({params: of({id: 'route-job'})} as unknown as ActivatedRoute);

        component.ngOnInit();

        expect(managerService.getJob).toHaveBeenCalledWith('route-job');
        expect(title.setTitle).toHaveBeenCalled();
        expect(component.isDialogMode).toBeFalse();
        component.ngOnDestroy();
    });

    it('loads the job from the replayed input and closes locally in dialog mode', () => {
        const dialogRef = jasmine.createSpyObj<UIDialogRef<VideoProcessJobDetailComponent>>('UIDialogRef', ['close']);
        const component = createComponent({params: of({id: 'bangumi-route-id'})} as unknown as ActivatedRoute, dialogRef);
        component.jobId = 'input-job';

        component.ngOnInit();
        component.closeDialog();

        expect(managerService.getJob).toHaveBeenCalledWith('input-job');
        expect(managerService.getJob).not.toHaveBeenCalledWith('bangumi-route-id');
        expect(title.setTitle).not.toHaveBeenCalled();
        expect(dialogRef.close).toHaveBeenCalledOnceWith(null);
        expect(component.isDialogMode).toBeTrue();
        component.ngOnDestroy();
    });

    it('keeps process actions available in dialog mode', () => {
        const dialogRef = jasmine.createSpyObj<UIDialogRef<VideoProcessJobDetailComponent>>('UIDialogRef', ['close']);
        const component = createComponent({params: of({})} as unknown as ActivatedRoute, dialogRef);
        component.job = job;
        managerService.cancelJob.and.returnValue(of(null));

        component.cancelJob();

        expect(managerService.cancelJob).toHaveBeenCalledOnceWith(job.id);
        component.ngOnDestroy();
    });

    it('does not open a planner log for a fixed retranslation graph', () => {
        job.jobMessage.useAgent = true;
        job.jobMessage.operation = 'retranslate';
        const component = createComponent({params: of({id: job.id})} as unknown as ActivatedRoute);
        component.ngOnInit();
        component.startStreamingAgentLog();
        expect(component.hasPlanner).toBeFalse();
        expect(managerService.streamingAgentLog).not.toHaveBeenCalled();
        component.ngOnDestroy();
    });

    it('streams AI Agent events in real time over WebSocket and surfaces abort diagnostics in errorInfo', () => {
        const stream$ = new Subject<AgentLogStreamEvent>();
        job.status = VideoProcessJobStatus.Running;
        job.jobMessage.useAgent = true;
        managerService.streamingAgentLog.and.returnValue(stream$.asObservable());

        const component = createComponent({params: of({id: 'job-1'})} as unknown as ActivatedRoute);
        component.ngOnInit();

        expect(managerService.streamingAgentLog).toHaveBeenCalledOnceWith('job-1');
        expect(component.agentLogStreaming).toBeTrue();

        stream$.next({
            type: 'start',
            timestamp: '2026-12-11T15:00:00.000Z',
            model: 'gpt-6-luna',
            initialPrompt: 'Plan conversion'
        });
        expect(component.agentLog?.status).toBe('running');
        expect(component.agentLog?.model).toBe('gpt-6-luna');

        stream$.next({
            type: 'assistant_turn',
            turn: 1,
            timestamp: '2026-12-11T15:00:01.000Z',
            assistantContent: null,
            toolCalls: [{ toolCallId: 'tc_1', toolName: 'inspect_job_media', arguments: {} }]
        });
        expect(component.agentLog?.turns[0].toolCalls[0].pending).toBeTrue();

        stream$.next({
            type: 'tool_result',
            turn: 1,
            timestamp: '2026-12-11T15:00:01.050Z',
            toolCallId: 'tc_1',
            toolName: 'inspect_job_media',
            durationMs: 50,
            output: { subtitleStreamCount: 0 }
        });
        expect(component.agentLog?.turns[0].toolCalls[0].pending).toBeFalse();
        expect(component.agentLog?.turns[0].toolCalls[0].durationMs).toBe(50);

        stream$.next({
            type: 'finish',
            timestamp: '2026-12-11T15:00:02.000Z',
            status: 'aborted',
            abortCode: 'MISSING_REQUIRED_STREAM',
            errorMessage: 'No Chinese subtitle stream found',
            errorEvidence: 'Only Japanese audio track present'
        });
        stream$.complete();

        expect(component.agentLogStreaming).toBeFalse();
        expect(component.agentLog?.status).toBe('aborted');
        expect(component.errorInfo?.errorType).toBe('MISSING_REQUIRED_STREAM');
        expect(component.errorInfo?.message).toBe('No Chinese subtitle stream found');
        component.ngOnDestroy();
    });

    it('shows the actual calls and matched tool results without needing assistant text', () => {
        const {stream, fixture, chat, timestamp} = setupChat();
        const args = {nodes: [{id: 'v', type: 'validate'}]};
        stream.next({
            type: 'assistant_turn', turn: 1, timestamp, assistantContent: null,
            toolCalls: [
                {toolCallId: 'inspect', toolName: 'inspect_job_media', arguments: {}},
                {toolCallId: 'compile', toolName: 'compile_and_dry_run_plan', arguments: args}
            ]
        });
        fixture.detectChanges();
        const [inspect, compile] = chat.querySelectorAll<HTMLElement>('.agent-tool-item');
        expect(inspect.innerText).toContain('inspect_job_media');
        expect(inspect.innerText).not.toContain('Arguments');
        expect(compile.innerText).toContain('compile_and_dry_run_plan');
        expect(compile.innerText).toContain('validate');
        expect(JSON.parse(compile.querySelector('pre').textContent)).toEqual(args);
        expect(chat.innerText).toContain('Running...');

        stream.next({
            type: 'tool_result', turn: 1, timestamp, toolCallId: 'compile', toolName: 'compile_and_dry_run_plan',
            durationMs: 50, output: {valid: true, actionIds: ['v']}
        });
        stream.next({
            type: 'tool_result', turn: 1, timestamp, toolCallId: 'inspect', toolName: 'inspect_job_media',
            durationMs: 21, output: {videoFile: {subtitleStreamCount: 0, title: '<em>title</em>'}}
        });
        const summary = 'Verified passthrough.';
        stream.next({type: 'assistant_turn', turn: 2, timestamp, assistantContent: summary, toolCalls: []});
        stream.next({type: 'finish', timestamp, status: 'succeeded', summary});
        stream.complete();
        fixture.detectChanges();
        expect(inspect.innerText).toContain('subtitleStreamCount');
        expect(inspect.innerText).toContain('<em>title</em>');
        expect(inspect.querySelector('pre em')).toBeNull();
        expect(compile.innerText).toContain('actionIds');
        expect(compile.innerText).toContain('Dry-run verified');
        expect(chat.textContent.split(summary).length).toBe(2);
        expect(chat.innerText).not.toContain('Running...');
        inspect.querySelector('summary').click();
        expect(inspect.innerText).not.toContain('subtitleStreamCount');
    });

    it('distinguishes missing historical tool payloads from a live call and keeps errors visible', () => {
        const {stream, fixture, chat, timestamp} = setupChat();
        stream.next({
            type: 'assistant_turn', turn: 1, timestamp, assistantContent: null,
            toolCalls: [{toolCallId: 'sample', toolName: 'sample_subtitle', arguments: {}}]
        });
        stream.next({
            type: 'tool_result', turn: 1, timestamp, toolCallId: 'sample', toolName: 'sample_subtitle',
            durationMs: 21, output: {}
        });
        stream.next({type: 'finish', timestamp, status: 'aborted', errorMessage: 'Missing audio track'});
        fixture.detectChanges();
        expect(chat.innerText).toContain('Arguments not recorded');
        expect(chat.innerText).toContain('Tool output not recorded');
        expect(chat.querySelector('.agent-tool-item details')).toBeNull();
        expect(chat.querySelector('.agent-assistant-msg')).toBeNull();
        expect(chat.innerText).toContain('Missing audio track');
    });

    function setupChat() {
        const stream = new Subject<AgentLogStreamEvent>();
        job.jobMessage.useAgent = true;
        managerService.streamingAgentLog.and.returnValue(stream);
        TestBed.configureTestingModule({
            imports: [VideoProcessJobDetailComponent],
            providers: [
                provideZoneChangeDetection(),
                {provide: ActivatedRoute, useValue: {params: of({id: job.id})}},
                {provide: Router, useValue: router},
                {provide: Title, useValue: title},
                {provide: UIDialog, useValue: {}},
                {provide: UIToast, useValue: {makeText: () => ({show: jasmine.createSpy('show')})}},
                {provide: DarkThemeService, useValue: {themeChange: of(DARK_THEME)}},
                {provide: VideoProcessManagerService, useValue: managerService},
                {provide: AdminService, useValue: adminService}
            ]
        });
        const fixture = TestBed.createComponent(VideoProcessJobDetailComponent);
        fixture.detectChanges();
        const timestamp = '2026-12-11T15:00:00.000Z';
        stream.next({type: 'start', timestamp, model: 'planner', initialPrompt: ''});
        fixture.detectChanges();
        const chat = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[role=log]');
        return {stream, fixture, chat, timestamp};
    }

    function createComponent(route: ActivatedRoute,
                             dialogRef?: UIDialogRef<VideoProcessJobDetailComponent>): VideoProcessJobDetailComponent {
        const component = new VideoProcessJobDetailComponent(
            managerService,
            adminService,
            route,
            router,
            jasmine.createSpyObj<UIDialog>('UIDialog', ['open']),
            {themeChange: of(DARK_THEME)} as DarkThemeService,
            {makeText: () => ({show: jasmine.createSpy('show')})} as any as UIToast,
            title,
            dialogRef
        );
        component.jobLogContainerRef = new ElementRef(document.createElement('div'));
        return component;
    }
});