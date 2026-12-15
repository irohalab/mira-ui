import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { extractErrorMessage } from '../../../helpers/http-error-helper';
import { environment } from '../../../environments/environment';
import {
    AdminAlmanacEntryDetail,
    AdminAlmanacEntrySummary,
    AlmanacEntryStatus,
    AlmanacEntryType,
    AlmanacMutationPayload,
} from '../../entity/almanac';

const baseUrl = `${environment.resourceProvider}/admin/almanac`;

export function getAlmanacErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
        if (typeof err.error === 'string' && err.error.trim()) {
            return err.error.trim();
        }
        const extracted = extractErrorMessage(err);
        if (typeof extracted === 'string' && extracted.trim() && !extracted.startsWith('Http failure response for ')) {
            return extracted.trim();
        }
        return fallback;
    }
    if (err && typeof err === 'object' && 'message' in err && typeof (err as { message?: unknown }).message === 'string') {
        const msg = (err as { message: string }).message.trim();
        if (msg) {
            return msg;
        }
    }
    return fallback;
}

@Injectable({
    providedIn: 'root',
})
export class AlmanacAdminService {
    constructor(private httpClient: HttpClient) {}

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
        return this.httpClient.get<{ data: AdminAlmanacEntrySummary[]; total: number }>(`${baseUrl}/entries`, {
            params,
        });
    }

    getEntry(id: string): Observable<AdminAlmanacEntryDetail> {
        return this.httpClient.get<AdminAlmanacEntryDetail>(`${baseUrl}/entries/${encodeURIComponent(id)}`);
    }

    createEntry(payload: AlmanacMutationPayload): Observable<AdminAlmanacEntryDetail> {
        return this.httpClient.post<AdminAlmanacEntryDetail>(`${baseUrl}/entries`, payload);
    }

    updateEntry(id: string, payload: AlmanacMutationPayload): Observable<AdminAlmanacEntryDetail> {
        return this.httpClient.put<AdminAlmanacEntryDetail>(`${baseUrl}/entries/${encodeURIComponent(id)}`, payload);
    }

    deleteEntry(id: string): Observable<any> {
        return this.httpClient.delete<any>(`${baseUrl}/entries/${encodeURIComponent(id)}`);
    }

    uploadImage(file: File): Observable<{ url: string }> {
        const formData = new FormData();
        formData.append('file', file);
        return this.httpClient.post<{ url: string }>(`${baseUrl}/images`, formData);
    }
}
