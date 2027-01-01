import { Component, ElementRef, HostBinding, Input, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { LogType, TranslatorReply } from '../../video-process-manager/LogType';
import { Vertex } from '../../../entity/Vertex';
import { Subject, Subscription } from 'rxjs';
import { VideoProcessManagerService } from '../../video-process-manager/video-process-manager.service';
import {
    getMaxCharacterPerLineForContainer,
    processLineForStreamLogViewer
} from '../stream-log-viewer/stream-log-helper';
import { ActionType } from '../../../entity/action-type';
import { ProfileType } from '../../../entity/ProfileType';
import { DARK_THEME, DarkThemeService, UIDialogRef } from '@irohalab/deneb-ui';
import { StreamLogViewerComponent } from '../stream-log-viewer/stream-log-viewer.component';
import { DatePipe, JsonPipe, NgClass, TitleCasePipe } from '@angular/common';
import { FfmpegLog } from './ffmpeg-log';

@Component({
    selector: 'vertex-info-panel',
    templateUrl: './vertex-info-panel.html',
    styleUrls: ['./vertex-info-panel.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [StreamLogViewerComponent, NgClass, DatePipe, JsonPipe, TitleCasePipe]
})
export class VertexInfoPanelComponent implements OnInit, OnDestroy {
    private _subscription = new Subscription();
    private vertexLogContainerMaxCharacter: number;

    eActionType = ActionType;
    eProfileType = ProfileType;

    vertexLogLines = new Subject<LogType>();

    @Input()
    vertex: Vertex;
    shouldShowVertexLog = false;
    ffmpeg?: FfmpegLog;
    vertexLogError = false;
    showingTranslatorChat = false;
    translatorReplies?: TranslatorReply[];
    translatorStreaming = false;
    translatorLogError = false;

    @HostBinding('class.dark-theme')
    isDarkTheme: boolean;

    @ViewChild('vertexLogWrapper') vertexLogContainer: ElementRef;

    constructor(private _videoProcessManagerService: VideoProcessManagerService,
                private _darkThemeService: DarkThemeService,
                private _dialogRef: UIDialogRef<VertexInfoPanelComponent>) {
    }

    ngOnInit(): void {
        this._subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
    }

    ngOnDestroy(): void {
        this._subscription.unsubscribe();
    }

    showTranslatorChat(): void {
        this.showingTranslatorChat = true;
        if (this.translatorReplies && !this.translatorLogError) {
            return;
        }
        this.translatorReplies = [];
        this.translatorLogError = false;
        this.translatorStreaming = true;
        this._subscription.add(
            this._videoProcessManagerService.streamingTranslatorLog(this.vertex.jobId, this.vertex.id)
                .subscribe({
                    next: reply => this.translatorReplies.push(reply),
                    error: () => {
                        this.translatorStreaming = false;
                        this.translatorLogError = true;
                    },
                    complete: () => { this.translatorStreaming = false; }
                })
        );
    }

    showLog(): void {
        const containerElement = this.vertexLogContainer.nativeElement as HTMLElement;
        this.vertexLogContainerMaxCharacter = getMaxCharacterPerLineForContainer(containerElement);
        if (this.vertex.actionType === ActionType.Convert) {
            this.ffmpeg = new FfmpegLog();
        }
        this._subscription.add(
            this._videoProcessManagerService.streamingVertexLog(this.vertex.jobId, this.vertex.id)
                .subscribe({
                    next: line => this.appendLogLines(this.ffmpeg ? this.ffmpeg.read(line) : [line]),
                    complete: () => this.appendLogLines(this.ffmpeg?.flush() ?? []),
                    error: () => {
                        this.appendLogLines(this.ffmpeg?.flush() ?? []);
                        this.vertexLogError = true;
                    }
                })
        );
        this.shouldShowVertexLog = true;
    }

    private appendLogLines(lines: LogType[]): void {
        const logLines: LogType[] = [];
        for (const line of lines) {
            processLineForStreamLogViewer(line, this.vertexLogContainerMaxCharacter, logLines);
        }
        logLines.forEach(line => this.vertexLogLines.next(line));
    }

    closePanel(): void {
        this._dialogRef.close();
    }
}
