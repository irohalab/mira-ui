import { FormBuilder } from '@angular/forms';
import { EventEmitter } from '@angular/core';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { DARK_THEME, DarkThemeService, UIDialog, UIDialogRef, UIToast } from '@irohalab/deneb-ui';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { DownloadJob } from '../../../../entity/DownloadJob';
import { DownloadJobStatus } from '../../../../entity/DownloadJobStatus';
import { VideoFileAdminEntity } from '../../../../entity/admin/VideoFileAdminEntity';
import { ResourceGroup } from '../../../../entity/ResourceGroup';
import { VideoProcessJob } from '../../../../entity/VideoProcessJob';
import { VideoProcessJobStatus } from '../../../../entity/VideoProcessJobStatus';
import { VideoProcessRule } from '../../../../entity/VideoProcessRule';
import { DownloadManagerService } from '../../../download-manager/download-manager.service';
import { DownloadJobDetailComponent } from '../../../download-manager/download-job-detail/download-job-detail.component';
import { VideoProcessManagerService } from '../../../video-process-manager/video-process-manager.service';
import { AdminService } from '../../../admin.service';
import { VideoProcessRuleService } from '../../video-processs-rule/video-process-rule.service';
import { VideoFileDetailPanelComponent } from './video-file-detail-panel.component';
import { EpisodeAdminEntity } from '../../../../entity/admin/EpisodeAdminEntity';
import { BangumiAdminEntity } from '../../../../entity/admin/BangumiAdminEntity';
import { User } from '../../../../entity/user';
import { UserService } from '../../../../user-service/user.service';

describe('VideoFileDetailPanelComponent', () => {
    let component: VideoFileDetailPanelComponent;
    let adminService: jasmine.SpyObj<AdminService>;
    let dialog: jasmine.SpyObj<UIDialog>;
    let dialogRef: jasmine.SpyObj<UIDialogRef<VideoFileDetailPanelComponent>>;
    let ruleService: jasmine.SpyObj<VideoProcessRuleService>;
    let downloadManagerService: jasmine.SpyObj<DownloadManagerService>;
    let videoProcessManagerService: jasmine.SpyObj<VideoProcessManagerService>;
    let router: jasmine.SpyObj<Router>;
    let toastShow: jasmine.Spy;
    let videoFile: VideoFileAdminEntity;
    let user: BehaviorSubject<User>;

    const episode = Object.assign(new EpisodeAdminEntity(), {
        id: '20000000-0000-4000-8000-000000000002',
        episodeNo: 3,
        bangumi: {id: '10000000-0000-4000-8000-000000000001'}
    });

    const resourceGroup = {
        id: '30000000-0000-4000-8000-000000000003',
        displayName: 'Primary source',
        videoFiles: []
    } as ResourceGroup;

    beforeEach(() => {
        videoFile = {
            id: 'video-1',
            bangumi: {id: episode.bangumi.id},
            episode: {id: episode.id},
            resourceGroup: {id: resourceGroup.id},
            fileName: 'episode-03.mkv',
            filePath: '/video/episode-03.mkv',
            torrentId: 'torrent-1',
            downloadUrl: 'magnet:?xt=1',
            status: VideoFileAdminEntity.STATUS_DOWNLOADED,
            resolutionW: 1920,
            resolutionH: 1080,
            duration: 1440,
            label: '1080p',
            taskId: 'task-1',
            kfTileSize: 10,
            kfFrameWidth: 160,
            kfFrameHeight: 90,
            kfImagePathList: ['s3://frames/a.jpg', 's3://frames/b.jpg'],
            blobStorageUrlV0: 's3://video/episode-03.mkv'
        };

        adminService = jasmine.createSpyObj<AdminService>('AdminService', [
            'getEpisodeVideoFiles',
            'addVideoFile',
            'updateVideoFile',
            'deleteVideoFile',
            'getBangumi',
            'listEpisode',
            'listResourceGroups'
        ]);
        dialog = jasmine.createSpyObj<UIDialog>('UIDialog', ['open']);
        dialog.open.and.returnValue({
            componentInstance: {},
            afterClosed: () => of(undefined)
        } as any);
        dialogRef = jasmine.createSpyObj<UIDialogRef<VideoFileDetailPanelComponent>>('UIDialogRef', ['close']);
        ruleService = jasmine.createSpyObj<VideoProcessRuleService>('VideoProcessRuleService', [
            'listRulesByBangumi',
            'deleteRule',
            'createJobFromVideoFile',
            'retranslateSubtitles'
        ]);
        downloadManagerService = jasmine.createSpyObj<DownloadManagerService>('DownloadManagerService', [
            'list_jobs',
            'getJob'
        ]);
        videoProcessManagerService = jasmine.createSpyObj<VideoProcessManagerService>('VideoProcessManagerService', [
            'listJobs',
            'getJob'
        ]);
        router = jasmine.createSpyObj<Router>('Router', ['navigate']);
        toastShow = jasmine.createSpy('show');

        adminService.getEpisodeVideoFiles.and.returnValue(of([videoFile]));
        ruleService.listRulesByBangumi.and.returnValue(of([]));
        downloadManagerService.list_jobs.and.returnValue(of([]));
        videoProcessManagerService.listJobs.and.returnValue(of([]));
        adminService.getBangumi.and.returnValue(of(Object.assign(new BangumiAdminEntity(), {id: episode.bangumi.id, name: 'Source'})));
        adminService.listEpisode.and.returnValue(of([episode]));
        adminService.listResourceGroups.and.returnValue(of([resourceGroup]));
        user = new BehaviorSubject(new User('test-user', 'Test', User.SUPER_ADMIN_ROLE, '', false));

        component = new VideoFileDetailPanelComponent(
            dialogRef,
            adminService,
            new FormBuilder(),
            dialog,
            ruleService,
            downloadManagerService,
            videoProcessManagerService,
            {themeChange: of(DARK_THEME)} as DarkThemeService,
            router,
            {makeText: () => ({show: toastShow})} as any as UIToast,
            jasmine.createSpyObj<UserService>('UserService', [], {userInfo: user.asObservable()})
        );
        component.episode = episode;
        component.resourceGroup = resourceGroup;
    });

    afterEach(() => component.ngOnDestroy());

    it('shows translated and archived subtitle S3 URLs as read-only details for an Admin', () => {
        user.next(new User('test-user', 'Test', User.ADMIN_ROLE, '', false));
        videoFile.subtitleStorage = [
            {origin: 'ai', language: 'zh-Hans', url: 's3://subtitles/translated.vtt'},
            {origin: 'source', language: 'en', url: 's3://archives/original.srt'}
        ];
        TestBed.configureTestingModule({
            imports: [VideoFileDetailPanelComponent],
            providers: [
                {provide: UIDialogRef, useValue: dialogRef},
                {provide: AdminService, useValue: adminService},
                {provide: UIDialog, useValue: dialog},
                {provide: VideoProcessRuleService, useValue: ruleService},
                {provide: DownloadManagerService, useValue: downloadManagerService},
                {provide: VideoProcessManagerService, useValue: videoProcessManagerService},
                {provide: DarkThemeService, useValue: {themeChange: of(DARK_THEME)}},
                {provide: Router, useValue: router},
                {provide: UIToast, useValue: {makeText: () => ({show: toastShow})}},
                {provide: UserService, useValue: {userInfo: user.asObservable()}}
            ]
        });
        const fixture = TestBed.createComponent(VideoFileDetailPanelComponent);
        fixture.componentRef.setInput('episode', episode);
        fixture.componentRef.setInput('resourceGroup', resourceGroup);
        fixture.detectChanges();

        const host: HTMLElement = fixture.nativeElement;
        const details = Array.from(host.querySelectorAll('dt'), term =>
            [term.innerText.trim(), term.nextElementSibling?.textContent.trim()]);
        expect(details).toContain(['Translated subtitle S3 URL (zh-Hans)', 's3://subtitles/translated.vtt']);
        expect(details).toContain(['Archived original subtitle S3 URL (en)', 's3://archives/original.srt']);
    });

    it('locks system-managed controls while keeping presentation fields editable', () => {
        component.ngOnInit();

        expect(component.videoFileForm.get('status').disabled).toBeTrue();
        expect(component.videoFileForm.get('kfImagePathList').disabled).toBeTrue();
        expect(component.videoFileForm.get('filePath').disabled).toBeTrue();
        expect(component.videoFileForm.get('fileName').enabled).toBeTrue();
        expect(component.videoFileForm.get('label').enabled).toBeTrue();
        expect(component.videoFileForm.get('downloadUrl').enabled).toBeTrue();

        component.setSystemFieldsUnlocked(true);

        expect(component.videoFileForm.get('status').enabled).toBeTrue();
        expect(component.videoFileForm.get('kfImagePathList').enabled).toBeTrue();
    });

    it('normalizes keyframe paths to a string array in the update payload', () => {
        const updatedVideoFile = {...videoFile, kfImagePathList: ['s3://frames/c.jpg', 's3://frames/d.jpg']};
        adminService.getEpisodeVideoFiles.and.returnValues(of([videoFile]), of([updatedVideoFile]));
        adminService.updateVideoFile.and.returnValue(of(null));
        component.ngOnInit();
        component.setSystemFieldsUnlocked(true);
        component.videoFileForm.get('kfImagePathList').setValue('  s3://frames/c.jpg  \n\n s3://frames/d.jpg\r\n');

        component.save();

        const payload = adminService.updateVideoFile.calls.mostRecent().args[0];
        expect(payload.kfImagePathList).toEqual(['s3://frames/c.jpg', 's3://frames/d.jpg']);
        expect(payload.filePath).toBe(videoFile.filePath);
        expect(component.videoFile.kfImagePathList).toEqual(updatedVideoFile.kfImagePathList);
        expect(component.videoFileForm.pristine).toBeTrue();
    });

    it('does not allow a rule until a new VideoFile has been persisted', () => {
        adminService.getEpisodeVideoFiles.and.returnValues(of([]), of([videoFile]));
        adminService.addVideoFile.and.returnValue(of(videoFile.id));
        component.ngOnInit();

        component.addRule();
        expect(dialog.open).not.toHaveBeenCalled();

        component.save();

        expect(adminService.addVideoFile).toHaveBeenCalled();
        expect(component.isPersisted).toBeTrue();
        component.addRule();
        expect(dialog.open).toHaveBeenCalled();
    });

    it('blocks rule mutation when the API returns duplicate rules for the VideoFile', () => {
        const firstRule = {id: 'rule-1', bangumiId: 'bangumi-1', videoFileId: videoFile.id} as VideoProcessRule;
        const secondRule = {id: 'rule-2', bangumiId: 'bangumi-1', videoFileId: videoFile.id} as VideoProcessRule;
        ruleService.listRulesByBangumi.and.returnValue(of([firstRule, secondRule]));

        component.ngOnInit();
        component.addRule();

        expect(component.ruleInvariantError).toContain('found 2');
        expect(component.videoProcessRule).toBeUndefined();
        expect(dialog.open).not.toHaveBeenCalled();
    });

    it('accepts either the attached rule or a Bangumi-wide rule for reprocessing', () => {
        const fallbackRule = {id: 'rule-fallback', bangumiId: 'bangumi-1', videoFileId: null} as VideoProcessRule;
        ruleService.listRulesByBangumi.and.returnValue(of([fallbackRule]));

        component.ngOnInit();

        expect(component.videoProcessRule).toBeUndefined();
        expect(component.hasBangumiWideRule).toBeTrue();
        expect(component.hasApplicableRule).toBeTrue();
    });

    it('requests only a published language and links the new job instead of an older conversion', fakeAsync(() => {
        videoFile.retranslatableLanguages = ['zh-Hans'];
        const accepted = new Subject<{requestId: string}>();
        ruleService.retranslateSubtitles.and.returnValue(accepted);
        const previous = {
            id: 'old', status: VideoProcessJobStatus.Finished, jobMessage: {videoId: videoFile.id}
        } as VideoProcessJob;
        const replacement = {
            id: 'new', status: VideoProcessJobStatus.Finished,
            jobMessage: {videoId: videoFile.id, operation: 'retranslate', requestId: 'request'}
        } as VideoProcessJob;
        videoProcessManagerService.listJobs.and.returnValues(of([previous]), of([previous]), of([previous, replacement]));
        component.ngOnInit();
        component.retranslateSubtitles('fr');
        component.retranslateSubtitles('zh-Hans');
        component.retranslateSubtitles('zh-Hans');
        expect(ruleService.retranslateSubtitles).toHaveBeenCalledOnceWith(videoFile.id, 'zh-Hans');
        expect(ruleService.createJobFromVideoFile).not.toHaveBeenCalled();
        expect(toastShow).not.toHaveBeenCalled();
        accepted.next({requestId: 'request'});
        accepted.complete();
        tick();
        expect(toastShow).toHaveBeenCalledWith('Retranslation requested.');
        expect(component.videoProcessJob).toBe(previous);
        tick(5000);
        expect(component.videoProcessJob).toBe(replacement);
    }));

    it('resolves one linked job of each type using the existing video ID predicates', () => {
        const downloadJob = {
            id: 'download-1',
            status: DownloadJobStatus.Complete,
            fileMapping: [{videoId: videoFile.id}]
        } as DownloadJob;
        const processJob = {
            id: 'process-1',
            status: VideoProcessJobStatus.Finished,
            jobMessage: {videoId: videoFile.id}
        } as VideoProcessJob;
        downloadManagerService.list_jobs.and.returnValue(of([downloadJob]));
        videoProcessManagerService.listJobs.and.returnValue(of([processJob]));

        component.ngOnInit();

        expect(component.downloadJob).toBe(downloadJob);
        expect(component.videoProcessJob).toBe(processJob);
    });

    it('passes the currently selected video to the download job after switching files', () => {
        const second = {...videoFile, id: 'video-2'};
        const job = Object.assign(new DownloadJob(), {
            status: DownloadJobStatus.Complete,
            fileMapping: [videoFile, second].map(file => ({videoId: file.id, filePath: file.filePath}))
        });
        const detail = jasmine.createSpyObj<DownloadJobDetailComponent>('detail', [], {
            navigationRequested: new EventEmitter<string[]>()
        });
        const ref = jasmine.createSpyObj<UIDialogRef<DownloadJobDetailComponent>>('dialog', ['afterClosed'], {componentInstance: detail});
        ref.afterClosed.and.returnValue(of(null));
        dialog.open.and.returnValue(ref);
        adminService.getEpisodeVideoFiles.and.returnValue(of([videoFile, second]));
        downloadManagerService.list_jobs.and.returnValue(of([job]));
        component.videoFileId = videoFile.id;
        component.ngOnInit();
        component.selectVideoFile(second);
        component.openDownloadJobDetail();

        expect(detail.job).toBe(job);
        expect(detail.defaultVideoId).toBe(second.id);
    });

    it('deletes the one attached rule after deleting its VideoFile', () => {
        const attachedRule = {id: 'rule-1', bangumiId: 'bangumi-1', videoFileId: videoFile.id} as VideoProcessRule;
        ruleService.listRulesByBangumi.and.returnValue(of([attachedRule]));
        adminService.deleteVideoFile.and.returnValue(of(null));
        ruleService.deleteRule.and.returnValue(of(null));
        component.ngOnInit();

        component.deleteVideoFile();

        expect(adminService.deleteVideoFile).toHaveBeenCalledOnceWith(videoFile.id);
        expect(ruleService.deleteRule).toHaveBeenCalledOnceWith(attachedRule.id);
        expect(dialogRef.close).toHaveBeenCalledWith({action: 'deleted', videoFileId: videoFile.id});
    });

    it('cleans every matching rule when deleting a VideoFile in an invalid duplicate-rule state', () => {
        const firstRule = {id: 'rule-1', bangumiId: 'bangumi-1', videoFileId: videoFile.id} as VideoProcessRule;
        const secondRule = {id: 'rule-2', bangumiId: 'bangumi-1', videoFileId: videoFile.id} as VideoProcessRule;
        ruleService.listRulesByBangumi.and.returnValue(of([firstRule, secondRule]));
        adminService.deleteVideoFile.and.returnValue(of(null));
        ruleService.deleteRule.and.returnValue(of(null));
        component.ngOnInit();

        component.deleteVideoFile();

        expect(ruleService.deleteRule).toHaveBeenCalledTimes(2);
        expect(ruleService.deleteRule).toHaveBeenCalledWith(firstRule.id);
        expect(ruleService.deleteRule).toHaveBeenCalledWith(secondRule.id);
        expect(dialogRef.close).toHaveBeenCalledWith({action: 'deleted', videoFileId: videoFile.id});
    });

    it('loads multiple scoped VideoFiles without error and allows switching between them', () => {
        const secondFile: VideoFileAdminEntity = {
            ...videoFile,
            id: 'video-2',
            fileName: null,
            label: '黑白字幕组',
            filePath: 's3://public-video/migration/second.mp4'
        };
        const firstRule = {id: 'rule-1', bangumiId: episode.bangumi.id, videoFileId: videoFile.id} as VideoProcessRule;
        const secondRule = {id: 'rule-2', bangumiId: episode.bangumi.id, videoFileId: secondFile.id} as VideoProcessRule;
        const firstDownload = {id: 'download-1', status: DownloadJobStatus.Complete, videoId: videoFile.id} as DownloadJob;
        const secondDownload = {id: 'download-2', status: DownloadJobStatus.Complete, videoId: secondFile.id} as DownloadJob;
        const firstProcess = {id: 'process-1', status: VideoProcessJobStatus.Finished, jobMessage: {videoId: videoFile.id}} as VideoProcessJob;
        const secondProcess = {id: 'process-2', status: VideoProcessJobStatus.Finished, jobMessage: {videoId: secondFile.id}} as VideoProcessJob;

        adminService.getEpisodeVideoFiles.and.returnValue(of([videoFile, secondFile]));
        ruleService.listRulesByBangumi.and.returnValue(of([firstRule, secondRule]));
        downloadManagerService.list_jobs.and.returnValue(of([firstDownload, secondDownload]));
        videoProcessManagerService.listJobs.and.returnValue(of([firstProcess, secondProcess]));

        component.ngOnInit();

        expect(component.loadError).toBeUndefined();
        expect(component.hasMultipleVideoFiles).toBeTrue();
        expect(component.scopedVideoFiles).toEqual([videoFile, secondFile]);
        expect(component.videoFile).toEqual(videoFile);
        expect(component.videoProcessRule).toBe(firstRule);
        expect(component.downloadJob).toBe(firstDownload);
        expect(component.videoProcessJob).toBe(firstProcess);
        expect(component.videoFileDisplayName(secondFile)).toBe('黑白字幕组');

        component.videoFileForm.get('label').setValue('modified');
        component.selectVideoFile(secondFile);

        expect(component.videoFile).toEqual(secondFile);
        expect(component.videoFileForm.get('fileName').value).toBe('');
        expect(component.videoFileForm.get('label').value).toBe('黑白字幕组');
        expect(component.videoFileForm.pristine).toBeTrue();
        expect(component.videoProcessRule).toBe(secondRule);
        expect(component.downloadJob).toBe(secondDownload);
        expect(component.videoProcessJob).toBe(secondProcess);
    });

    it('keeps all scoped VideoFiles updated after saving one of multiple files in the same group', () => {
        const secondFile: VideoFileAdminEntity = {...videoFile, id: 'video-2', label: '黑白字幕组'};
        const updatedSecondFile: VideoFileAdminEntity = {...secondFile, label: 'Updated Label'};
        adminService.getEpisodeVideoFiles.and.returnValues(
            of([videoFile, secondFile]),
            of([videoFile, updatedSecondFile])
        );
        adminService.updateVideoFile.and.returnValue(of(null));

        component.ngOnInit();
        component.selectVideoFile(secondFile);
        component.videoFileForm.get('label').setValue('Updated Label');

        component.save();

        expect(component.videoFile).toEqual(updatedSecondFile);
        expect(component.scopedVideoFiles).toEqual([videoFile, updatedSecondFile]);
        expect(component.videoFileForm.get('label').value).toBe('Updated Label');
        expect(component.videoFileForm.pristine).toBeTrue();
    });

    it('shows an error when an explicitly requested VideoFile ID is not in the scoped group', () => {
        adminService.getEpisodeVideoFiles.and.returnValue(of([videoFile]));
        component.videoFileId = 'missing-video';

        component.ngOnInit();

        expect(component.loadError).toContain('no longer belongs');
        expect(component.videoFileForm).toBeUndefined();
    });

    it('opens the explicitly selected VideoFile when a resource group contains multiple files', () => {
        adminService.getEpisodeVideoFiles.and.returnValue(of([{...videoFile, id: 'other-video'}, videoFile]));
        component.videoFileId = videoFile.id;

        component.ngOnInit();

        expect(component.videoFile).toEqual(videoFile);
        expect(component.hasMultipleVideoFiles).toBeTrue();
        expect(component.loadError).toBeUndefined();
    });

    it('can explicitly create a new file without selecting an existing file in the same group', () => {
        component.createNew = true;

        component.ngOnInit();

        expect(adminService.getEpisodeVideoFiles).not.toHaveBeenCalled();
        expect(component.isPersisted).toBeFalse();
        expect(component.videoFileForm).toBeDefined();
    });

    it('transfers all three parent references and reloads by destination before closing', () => {
        const targetBangumi = Object.assign(new BangumiAdminEntity(), {id: '40000000-0000-4000-8000-000000000004', name: 'Destination'});
        const targetEpisode = Object.assign(new EpisodeAdminEntity(), {id: '50000000-0000-4000-8000-000000000005', bangumi: {id: targetBangumi.id}});
        const targetGroup = Object.assign(new ResourceGroup(), {id: '60000000-0000-4000-8000-000000000006', bangumi: {id: targetBangumi.id}});
        const transferredFile = {...videoFile, bangumi: {id: targetBangumi.id}, episode: {id: targetEpisode.id}, resourceGroup: {id: targetGroup.id}};
        adminService.getEpisodeVideoFiles.and.returnValues(of([videoFile]), of([{...transferredFile, id: 'other-video'}, transferredFile]));
        adminService.updateVideoFile.and.returnValue(of(null));
        component.ngOnInit();
        component.setOwnershipEditing(true);
        adminService.getBangumi.and.returnValue(of(targetBangumi));
        adminService.listEpisode.and.returnValue(of([targetEpisode]));
        adminService.listResourceGroups.and.returnValue(of([targetGroup]));
        component.videoFileForm.patchValue({bangumiId: targetBangumi.id});
        component.onDestinationBangumiChange();
        expect(component.videoFileForm.get('episodeId').value).toBe('');
        expect(component.destinationReady).toBeFalse();
        component.loadOwnershipDestination();
        component.videoFileForm.patchValue({episodeId: targetEpisode.id, resourceGroupId: targetGroup.id});

        component.save();

        expect(adminService.updateVideoFile.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
            id: videoFile.id, bangumiId: targetBangumi.id, episodeId: targetEpisode.id, resourceGroupId: targetGroup.id,
            filePath: videoFile.filePath, blobStorageUrlV0: videoFile.blobStorageUrlV0
        }));
        expect(adminService.getEpisodeVideoFiles).toHaveBeenCalledWith(targetEpisode.id, targetGroup.id);
        expect(dialogRef.close).toHaveBeenCalledWith({action: 'saved', videoFileId: videoFile.id, transferred: true});
        expect(ruleService.deleteRule).not.toHaveBeenCalled();
    });

    it('restores original ownership when the transfer controls are locked again', () => {
        component.ngOnInit();
        component.setOwnershipEditing(true);
        component.videoFileForm.patchValue({bangumiId: '40000000-0000-4000-8000-000000000004'});

        component.setOwnershipEditing(false);

        expect(component.ownershipChanged).toBeFalse();
        expect(component.videoFileForm.get('bangumiId').disabled).toBeTrue();
        expect(component.videoFileForm.get('episodeId').value).toBe(episode.id);
    });

    it('does not unlock ownership controls for Admin', () => {
        user.next(new User('test-user', 'Test', User.ADMIN_ROLE, '', false));
        component.ngOnInit();

        component.setOwnershipEditing(true);

        expect(component.ownershipEditing).toBeFalse();
        expect(component.videoFileForm.get('bangumiId').disabled).toBeTrue();
        expect(adminService.getBangumi).not.toHaveBeenCalled();
    });

    it('surfaces destination failures and keeps transfers unavailable', () => {
        component.ngOnInit();
        adminService.getBangumi.and.returnValue(throwError(() => new Error('Destination unavailable')));

        component.setOwnershipEditing(true);

        expect(component.destinationError).toContain('Destination unavailable');
        expect(component.destinationReady).toBeFalse();
        expect(component.destinationLoading).toBeFalse();
        component.save();
        expect(adminService.updateVideoFile).not.toHaveBeenCalled();
    });
});