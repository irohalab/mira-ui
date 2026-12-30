import { BaseService } from '../../../helpers/base.service';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { VideoProcessJobStatus } from '../../entity/VideoProcessJobStatus';
import { VideoProcessJob } from '../../entity/VideoProcessJob';
import { Injectable } from '@angular/core';
import { io } from 'socket.io-client';
import { Vertex } from '../../entity/Vertex';
import { AgentLogStreamEvent } from '../../entity/AgentPlanningLog';
import { LogType, TranslatorReply } from './LogType';
import { environment } from '../../../environments/environment';
import { reportError } from '../../../helpers/error-reporting';

type ReqData = {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    url: string;
    body?: any;
    params?: {[key: string]: string};
}

const baseUrl = `${environment.resourceProvider}/admin/video-process/proxy`;

@Injectable({
    providedIn: 'root'
})
export class VideoProcessManagerService extends BaseService {
    private _sessionId: string;
    constructor(private _httpClient: HttpClient) {
        super();
    }

    private sendRequest<T>(reqData: ReqData): Observable<T> {
        return this._httpClient.post<T>(`${baseUrl}`, reqData)
            .pipe(
                catchError(this.handleError)
            );
    }

    listJobs(status: VideoProcessJobStatus | 'all', bangumiId?: string): Observable<VideoProcessJob[]> {
        const reqData: ReqData = {
            method: 'GET',
            url: '/job',
            params: { status, bangumiId }
        };
        return this.sendRequest<{data: VideoProcessJob[]}>(reqData)
            .pipe(
                map(res => res.data)
            );
    }

    getJob(jobId: string): Observable<VideoProcessJob> {
        const reqData: ReqData = {
            method: 'GET',
            url: `/job/${jobId}`
        };
        return this.sendRequest<{data: VideoProcessJob, status: number}>(reqData)
            .pipe(
                map(({data, status}) => {
                    if (status !== 0) {
                        throw new Error('job not found or something goes wrong');
                    } else {
                        return data;
                    }
                })
            );
    }

    pauseJob(jobId: string): Observable<any> {
        const reqData: ReqData = {
            method: 'PUT',
            url: `/job/${jobId}/op`,
            body: {action: 'pause'}
        };
        return this.sendRequest<any>(reqData);
    }

    cancelJob(jobId: string): Observable<any> {
        const reqData: ReqData = {
            method: 'PUT',
            url: `/job/${jobId}/op`,
            body: {action: 'cancel'}
        };
        return this.sendRequest<any>(reqData);
    }

    resumeJob(jobId: string): Observable<any> {
        const reqData: ReqData = {
            method: 'PUT',
            url: `/job/${jobId}/op`,
            body: {action: 'resume'}
        };
        return this.sendRequest<any>(reqData);
    }

    reconcileVideoFiles(videoFileIds: string[]): Observable<{ reconciled: number, skipped: number, jobs: Array<{ jobId: string, videoId: string, bangumiId: string }> }> {
        const reqData: ReqData = {
            method: 'POST',
            url: `/job/reconcile`,
            body: { videoFileIds }
        };
        return this.sendRequest<{data: { reconciled: number, skipped: number, jobs: Array<{ jobId: string, videoId: string, bangumiId: string }> }}>(reqData)
            .pipe(
                map(res => res.data)
            );
    }

    getVertices(jobId: string): Observable<Vertex[]> {
        const reqData: ReqData = {
            method: 'GET',
            url: `/job/${jobId}/vertex`
        };
        return this.sendRequest<{data: Vertex[]}>(reqData)
            .pipe(
                map(res => res.data)
            );
    }

    createSocketSession(): Observable<string> {
        const reqData: ReqData = {
            method: 'POST',
            url: `/job/session`
        };
        return this.sendRequest<{data: string, status: number}>(reqData)
            .pipe(
                map(res => res.data)
            );
    }

    public streamingJobLog(jobId: string): Observable<LogType> {
        return this.streamingLog('/job-log', {
            jobId
        }, false);
    }

    public streamingVertexLog(jobId: string, vertexId: string): Observable<LogType> {
        return this.streamingLog('/vertex-log', {
            jobId,
            vertexId
        }, true);
    }

    public streamingTranslatorLog(jobId: string, vertexId: string): Observable<TranslatorReply> {
        return this.streamingLog<TranslatorReply>('/vertex-log', {jobId, vertexId, translationChat: true}, true);
    }

    public streamingAgentLog(jobId: string): Observable<AgentLogStreamEvent> {
        return this.streamingLog<AgentLogStreamEvent>('/agent-log', {
            jobId
        }, true);
    }

    private streamingLog<T = LogType>(namespace: string, payload: any, disconnectAtLogEnd: boolean): Observable<T> {
        let sessionObservable: Observable<string>;
        if (!this._sessionId) {
            sessionObservable = this.createSocketSession()
                .pipe(tap((sessionId) => {
                    this._sessionId = sessionId;
                }));
        } else {
            sessionObservable = of(this._sessionId);
        }
        return sessionObservable.pipe(
            switchMap((sessionId) => {
                payload.sessionId = sessionId;
                return new Observable<T>(function subscribe(subscriber) {
                    const socket = io(namespace,{
                        path: '/rt-log/'
                    });
                    let isComplete = false;
                    socket.on('connect', () => {
                        socket.emit('log_stream', payload);
                        console.log('connected to socket ' + namespace);
                    });
                    socket.on('connect_error', (err) => {
                        reportError(err, {
                            context: 'VideoProcessManagerService.socketConnectError',
                            extra: { namespace },
                        });
                    });
                    socket.on('disconnect', (reason) => {
                        if (reason !== 'io client disconnect' && !isComplete) {
                            subscriber.error(new Error(reason));
                            console.log(reason);
                        }
                    });
                    socket.on('log:line', (data) => {
                        try {
                            if (data && data.trim()) {
                                const log = JSON.parse(data);
                                if (log && log.msg === 'LOG_END') {
                                    return;
                                }
                                subscriber.next(log as T);
                            }
                        } catch {
                            isComplete = true;
                            socket.disconnect();
                            subscriber.error(new Error('Invalid log entry'));
                        }
                    });
                    socket.on('log:line_end', () => {
                        console.log('line_end');
                        if (disconnectAtLogEnd) {
                            isComplete = true;
                            subscriber.complete();
                        }
                    });

                    socket.on('error', (error) => {
                        reportError(error, {
                            context: 'VideoProcessManagerService.socketError',
                            extra: { namespace },
                        });
                    });

                    return function unsubscribe() {
                        socket.disconnect();
                    };
                });
            })
        );
    }
}
