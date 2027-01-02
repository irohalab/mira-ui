import { BaseService } from '../../../helpers/base.service';
import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DownloadJobStatus } from '../../entity/DownloadJobStatus';
import { Observable, of, throwError } from 'rxjs';
import { DownloadJob } from '../../entity/DownloadJob';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { FileMapping } from '../../entity/FileMapping';
import { Bangumi } from '../../entity';
import { AdminService } from '../admin.service';
import { TorrentFile } from '../../entity/TorrentFile';
import { environment } from '../../../environments/environment';
import { FinishMessageResendState } from '../../entity/FinishMessageResendState';
import { BangumiAdminEntity } from '../../entity/admin/BangumiAdminEntity';
import { reportError } from '../../../helpers/error-reporting';
import { ClientError } from '../../../helpers/error/ClientError';
import { extractErrorMessage } from '../../../helpers/http-error-helper';

type ReqData = {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    url: string;
    body?: any;
    params?: { [key: string]: string };
}

const baseUrl = `${environment.resourceProvider}/admin/download`;

@Injectable({
    providedIn: 'root'
})
export class DownloadManagerService extends BaseService {
    private bangumiDict: { [bgmId: string]: BangumiAdminEntity };

    constructor(private _httpClient: HttpClient, private _adminService: AdminService) {
        super();
        this.bangumiDict = {};
    }

    private sendRequest<T>(reqData: ReqData): Observable<T> {
        return this._httpClient.post<T>(`${baseUrl}/proxy`, reqData)
            .pipe(
                catchError(error => {
                    if (error instanceof HttpErrorResponse && error.status === 400) {
                        return throwError(() => new ClientError(extractErrorMessage(error), error.status));
                    }
                    return this.handleError(error);
                })
            );
    }

    public list_jobs(status: DownloadJobStatus | 'all', bangumiId?: string): Observable<DownloadJob[]> {
        const reqData: ReqData = {
            method: 'GET',
            url: '/download/job',
            params: {status, bangumiId},
        };
        return this.sendRequest<{ data: DownloadJob[], total: number }>(reqData)
            .pipe(
                map(res => {
                    return res.data.map(job => {
                        job.progress = Math.floor(job.progress * 100 * 10) / 10;
                        return job;
                    });
                }),
                switchMap(jobs => {
                    const idsDict: { [key: string]: boolean } = {};
                    jobs.forEach(job => {
                        idsDict[job.bangumiId] = true;
                    });
                    return this.getBangumiFromIds(Object.keys(idsDict))
                        .pipe(map((bangumiList: BangumiAdminEntity[]) => {
                            jobs.forEach(job => {
                                job.bangumi = bangumiList.find(bangumi => bangumi.id === job.bangumiId);
                            });
                            return jobs;
                        }));
                }),
                catchError((err) => {
                    reportError(err, {
                        context: 'DownloadManagerService.list_jobs',
                        extra: { status, bangumiId },
                    });
                    return of([] as DownloadJob[]);
                }));
    }

    public getJob(jobId: string): Observable<DownloadJob> {
        const reqData: ReqData = {
            method: 'GET',
            url: `/download/job/${jobId}`
        };
        return this.sendRequest<{ data: DownloadJob, status: number }>(reqData)
            .pipe(switchMap(res => {
                const job = res.data;
                job.progress = Math.floor(job.progress * 100 * 10) / 10;
                return this.getBangumiFromIds([job.bangumiId])
                    .pipe(map((bangumiList: BangumiAdminEntity[]) => {
                        job.bangumi = bangumiList[0];
                        return job;
                    }));
            }));
    }

    public jobOperation(jobId: string, operation: 'pause' | 'resume' | 'delete'): Observable<any> {
        const reqData: ReqData = {
            method: 'PUT',
            url: `/download/job/${jobId}`,
            body: {
                action: operation
            }
        };
        return this.sendRequest<{ message: string, status: number }>(reqData)
            .pipe(map(res => res.message));
    }

    public enhance_file_mapping(fileMapping: FileMapping[]): Observable<FileMapping[]> {
        return this._httpClient.post<{ data: FileMapping[], total: number }>(`${baseUrl}/file-mapping`, fileMapping)
            .pipe(map(res => res.data),
                catchError(this.handleError));
    }

    public resendJobCompleteMessage(jobId: string, videoIds?: string[]): Observable<FinishMessageResendState> {
        const reqData: ReqData = {
            method: 'PUT',
            url: `/download/job/${jobId}/resend-finish-message`
        };
        if (videoIds !== undefined) {
            reqData.body = {videoIds};
        }
        return this.sendRequest<{data: FinishMessageResendState, message: string, status: number}>(reqData)
            .pipe(
                map(res => {
                    if (!res.data) {
                        throw new Error(res.message || 'Unable to start message resend');
                    }
                    return res.data;
                })
            );
    }

    public getJobCompleteMessageResend(jobId: string): Observable<FinishMessageResendState | null> {
        const reqData: ReqData = {
            method: 'GET',
            url: `/download/job/${jobId}/resend-finish-message`
        };
        return this.sendRequest<{data: FinishMessageResendState | null, status: number}>(reqData)
            .pipe(map(res => res.data), catchError(this.handleError));
    }

    public getJobContent(jobId: string): Observable<TorrentFile[]> {
        const reqData: ReqData = {
            method: 'GET',
            url: `/download/job/${jobId}/content`
        };
        return this.sendRequest<{data: TorrentFile[], status: number}>(reqData)
            .pipe(map(res => res.data), catchError(this.handleError));
    }

    public getBangumi(id: string): Observable<BangumiAdminEntity> {
        if (this.bangumiDict[id]) {
            return of(this.bangumiDict[id]);
        } else {
            return this._adminService.getBangumi(id)
                .pipe(tap(bangumi => {
                    this.bangumiDict[id] = bangumi;
                }));
        }
    }

    public getBangumiFromIds(ids: string[]): Observable<BangumiAdminEntity[]> {
        const nonCachedIds = ids.filter(id => {
            return !this.bangumiDict.hasOwnProperty(id);
        });
        if (nonCachedIds.length > 0) {
            return this._httpClient.post<{ data: BangumiAdminEntity[], total: number }>(`${baseUrl}/bangumi`, {
                ids: nonCachedIds
            }).pipe(
                map((res) => {
                    res.data.forEach(bgm => {
                        this.bangumiDict[bgm.id] = bgm;
                    });
                    return ids.map(id => this.bangumiDict[id]).filter(bgm => !!bgm);
                }));
        } else {
            return of(ids.filter(id => {
                return this.bangumiDict.hasOwnProperty(id);
            }).map(id => this.bangumiDict[id]));
        }
    }
}
