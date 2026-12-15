import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { BaseService } from '../../../helpers/base.service';
import { environment } from '../../../environments/environment';
import {
    AdminAlmanacEntryDetail,
    AdminAlmanacEntrySummary,
    AlmanacEntryStatus,
    AlmanacEntryType,
    AlmanacMutationPayload,
} from '../../entity/almanac';

const baseUrl = `${environment.resourceProvider}/admin/almanac`;

@Injectable({
    providedIn: 'root',
})
export class AlmanacAdminService extends BaseService {
    constructor(private httpClient: HttpClient) {
        super();
    }

    listEntries(options: {
        type?: AlmanacEntryType | '';
        status?: AlmanacEntryStatus | '';
        keyword?: string;
        bangumiId?: string;
        offset: number;
        limit: number;
    }): Observable<{ data: AdminAlmanacEntrySummary[]; total: number }> {
        let params = new HttpParams()
            .set('offset', String(options.offset))
            .set('limit', String(options.limit));
        if (options.type) {
            params = params.set('type', options.type);
        }
        if (options.status) {
            params = params.set('status', options.status);
        }
        if (options.keyword?.trim()) {
            params = params.set('keyword', options.keyword.trim());
        }
        if (options.bangumiId) {
            params = params.set('bangumiId', options.bangumiId);
        }
        return this.httpClient
            .get<{ data: AdminAlmanacEntrySummary[]; total: number }>(`${baseUrl}/entries`, { params })
            .pipe(catchError(this.handleError));
    }

    getEntry(id: string): Observable<AdminAlmanacEntryDetail> {
        return this.httpClient
            .get<AdminAlmanacEntryDetail>(`${baseUrl}/entries/${encodeURIComponent(id)}`)
            .pipe(catchError(this.handleError));
    }

    createEntry(payload: AlmanacMutationPayload): Observable<AdminAlmanacEntryDetail> {
        return this.httpClient
            .post<AdminAlmanacEntryDetail>(`${baseUrl}/entries`, payload)
            .pipe(catchError(this.handleError));
    }

    updateEntry(id: string, payload: AlmanacMutationPayload): Observable<AdminAlmanacEntryDetail> {
        return this.httpClient
            .put<AdminAlmanacEntryDetail>(`${baseUrl}/entries/${encodeURIComponent(id)}`, payload)
            .pipe(catchError(this.handleError));
    }

    deleteEntry(id: string): Observable<any> {
        return this.httpClient
            .delete<any>(`${baseUrl}/entries/${encodeURIComponent(id)}`)
            .pipe(catchError(this.handleError));
    }

    uploadImage(file: File): Observable<{ url: string }> {
        const formData = new FormData();
        formData.append('file', file);
        return this.httpClient
            .post<{ url: string }>(`${baseUrl}/images`, formData)
            .pipe(catchError(this.handleError));
    }
}
