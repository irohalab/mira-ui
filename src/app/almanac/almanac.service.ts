import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { BaseService } from '../../helpers/base.service';
import { environment } from '../../environments/environment';
import {
    AlmanacEntryDetail,
    AlmanacEntrySummary,
    AlmanacEntryType,
    AlmanacHomeResponse,
} from '../entity/almanac';

const baseUrl = `${environment.resourceProvider}/almanac`;

@Injectable({
    providedIn: 'root',
})
export class AlmanacService extends BaseService {
    constructor(private httpClient: HttpClient) {
        super();
    }

    getHomeShowcase(): Observable<AlmanacHomeResponse> {
        return this.httpClient.get<AlmanacHomeResponse>(`${baseUrl}/home`).pipe(
            catchError(this.handleError)
        );
    }

    listEntries(options: {
        type?: AlmanacEntryType | '';
        keyword?: string;
        includeStatic?: boolean;
        offset: number;
        limit: number;
    }): Observable<{ data: AlmanacEntrySummary[]; total: number }> {
        let params = new HttpParams()
            .set('offset', String(options.offset))
            .set('limit', String(options.limit));
        if (options.type) {
            params = params.set('type', options.type);
        }
        if (options.keyword?.trim()) {
            params = params.set('keyword', options.keyword.trim());
        }
        if (options.includeStatic) {
            params = params.set('includeStatic', 'true');
        }
        return this.httpClient
            .get<{ data: AlmanacEntrySummary[]; total: number }>(`${baseUrl}/entries`, { params })
            .pipe(catchError(this.handleError));
    }

    getEntry(slugOrId: string): Observable<AlmanacEntryDetail> {
        return this.httpClient
            .get<AlmanacEntryDetail>(`${baseUrl}/entries/${encodeURIComponent(slugOrId)}`)
            .pipe(catchError(this.handleError));
    }

    dismissEntry(entryId: string): Observable<void> {
        return this.httpClient
            .post<void>(`${baseUrl}/entries/${encodeURIComponent(entryId)}/dismiss`, {})
            .pipe(catchError(this.handleError));
    }
}
