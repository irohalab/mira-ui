import { Component, ElementRef, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { MediaFile } from '../../../../entity/MediaFile';
import { UIDialogRef, UIToast, UIToastComponent, UIToastRef, UIToggle, DARK_THEME, DarkThemeService } from '@irohalab/deneb-ui';
import { finalize, Subscription } from 'rxjs';
import { AdminService } from '../../../admin.service';
import { copyElementValueToClipboard } from '../../../../../helpers/clipboard';
import { FormsModule } from '@angular/forms';
import { ReadableUnit } from '../../../../pipes/readable-unit';
import { NgClass } from '@angular/common';

@Component({
    selector: 'download-editor',
    templateUrl: './download-editor.html',
    styleUrls: ['./download-editor.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [FormsModule, ReadableUnit, NgClass, UIToggle]
})
export class DownloadEditorComponent implements OnInit, OnDestroy {
    private subscription = new Subscription();
    private toastRef: UIToastRef<UIToastComponent>;

    isDarkTheme: boolean;

    torrentTitle: string;
    downloadUrl: string;

    files: {file: MediaFile, epsNo: number | null, role: 'video' | 'other' | 'skip'}[] = [];
    partialDownload = false;
    submitting = false;

    bangumiId: string;

    resourceGroupId: string;

    @ViewChild('downloadUrlTextBox', {static: true}) _downloadUrlTextBoxRef: ElementRef;

    constructor(private adminService: AdminService,
                private dialogRef: UIDialogRef<DownloadEditorComponent>,
                private _darkThemeService: DarkThemeService,
                toast: UIToast) {
        this.toastRef = toast.makeText();
    }
    ngOnInit(): void {
        this.subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
    }
    copyDownloadUrlToClipboard(): void {
        const downloadUrlInput = this._downloadUrlTextBoxRef.nativeElement;
        copyElementValueToClipboard(downloadUrlInput)
        this.toastRef.show('已经复制到剪贴板');
    }
    setPartialDownload(enabled: boolean): void {
        this.partialDownload = enabled;
        if (!enabled) {
            for (const row of this.files) {
                if (row.role === 'other') row.role = 'skip';
            }
        }
    }

    clearSelection(): void {
        for (const row of this.files) row.role = 'skip';
    }

    download(): void {
        if (this.submitting) return;
        const videos = this.files.filter(row => row.role === 'video');
        if (!videos.length || videos.some(row => !Number.isFinite(row.epsNo))) {
            this.toastRef.show('请至少选择一个视频，并填写对应集数');
            return;
        }
        if (new Set(videos.map(row => row.epsNo)).size !== videos.length) {
            this.toastRef.show('每集只能选择一个视频');
            return;
        }
        const bindings = videos.map(({file, epsNo}) => ({
            downloadUrl: this.downloadUrl, epsNo, filePath: file.path, fileName: file.name
        }));
        const otherFiles = this.files.filter(row => row.role === 'other').map(row => row.file.path);
        this.submitting = true;
        this.subscription.add(
            this.adminService.downloadDirectly(this.bangumiId, this.resourceGroupId, bindings, this.partialDownload, otherFiles)
                .pipe(finalize(() => this.submitting = false))
                .subscribe({
                    next: result => this.dialogRef.close(result),
                    error: (error) => {
                        this.toastRef.show(error?.error?.message || error.message);
                    }
                })
        );
    }

    cancel(): void {
        this.dialogRef.close(false);
    }

    ngOnDestroy(): void {
        this.subscription.unsubscribe();
    }
}
