import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { VideoProcessRule } from '../../../entity/VideoProcessRule';
import { catchError, map } from 'rxjs/operators';
import { BaseService } from '../../../../helpers/base.service';
import { ClientError } from '../../../../helpers/error/ClientError';
import { extractErrorMessage } from '../../../../helpers/http-error-helper';
import { environment } from '../../../../environments/environment';

type ReqData = {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    url: string;
    body?: any;
    params?: {[key: string]: string};
}

const convertUrl = `${environment.resourceProvider}/admin/video-process/proxy`;

@Injectable({
    providedIn: 'root'
})
export class VideoProcessRuleService extends BaseService {

    constructor(private _httpClient: HttpClient) {
        super();
    }

    private sendRequest<T>(reqData: ReqData): Observable<T> {
        return this._httpClient.post<T>(`${convertUrl}`, reqData)
            .pipe(
                catchError((err) => this.handleRuleError(err))
            );
    }

    private handleRuleError(resp: unknown): Observable<never> {
        if (resp instanceof HttpErrorResponse && resp.status === 400) {
            return throwError(() => new ClientError(extractErrorMessage(resp), resp.status));
        }
        return this.handleError(resp);
    }

    addRule(rule: VideoProcessRule): Observable<VideoProcessRule> {
        const reqData: ReqData = {
            method: 'POST',
            url: '/rule',
            body: rule
        };
        return this.sendRequest<{data: VideoProcessRule}>(reqData)
            .pipe(
                map(res => res.data)
            );
    }

    listRulesByBangumi(bangumiId: string): Observable<VideoProcessRule[]> {
        const reqData: ReqData = {
            method: 'GET',
            url: `/rule/bangumi/${bangumiId}`
        };
        return this.sendRequest<{data: VideoProcessRule[]}>(reqData)
            .pipe(
                map(res => res.data)
            );
    }

    editRule(rule: VideoProcessRule): Observable<VideoProcessRule> {
        const reqData: ReqData = {
            method: 'PUT',
            url: `/rule/${rule.id}`,
            body: rule
        };
        return this.sendRequest<{data: VideoProcessRule}>(reqData)
            .pipe(
                map(res => res.data)
            );
    }

    deleteRule(ruleId: string): Observable<any> {
        const reqData: ReqData = {
            method: 'DELETE',
            url: `/rule/${ruleId}`
        };
        return this.sendRequest<any>(reqData);
    }

    checkCondition(condition: string): Observable<any> {
        const reqData: ReqData = {
            method: 'POST',
            url: '/rule/condition',
            body: {condition: condition}
        };
        return this.sendRequest<any>(reqData);
    }

    listFonts(): Observable<string[]> {
        const reqData: ReqData = {
            method: 'GET',
            url: '/rule/font'
        };
        return this.sendRequest<{data: string[]}>(reqData).pipe(map(res => res.data));
    }

    createJobFromVideoFile(videoFileId: string): Observable<any> {
        return this._httpClient.post<any>(
            `${environment.resourceProvider}/admin/video-process/video-file/${videoFileId}`,
            null
        ).pipe(catchError(this.handleError));
    }
}
