import { HttpErrorResponse } from '@angular/common/http';
import {
    captureException,
    createErrorHandler,
    init,
    withScope,
    type BrowserOptions,
    type ErrorHandlerOptions,
    type Scope,
    type SentryErrorHandler,
    type SeverityLevel,
} from '@sentry/angular';
import { BaseError } from './error/BaseError';

export interface SentryInitConfig {
    dsn?: string;
    environment?: string;
    release?: string;
}

export interface ReportErrorOptions {
    context: string;
    extra?: Record<string, unknown>;
    tags?: Record<string, string>;
    level?: SeverityLevel;
    logToConsole?: boolean;
}

export interface NormalizedError {
    error: Error;
    extra?: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN = /token|password|secret|authorization|cookie|code|state/i;

export const sentryBridge = {
    init: (options: BrowserOptions) => init(options),
    createErrorHandler: (options?: ErrorHandlerOptions) => createErrorHandler(options),
    withScope: (callback: (scope: Scope) => void) => withScope(callback),
    captureException: (exception: unknown) => captureException(exception),
};

export function initSentry(config: SentryInitConfig): boolean {
    const dsn = config.dsn?.trim();
    if (!dsn) {
        return false;
    }

    sentryBridge.init({
        dsn,
        environment: config.environment?.trim() || undefined,
        release: config.release?.trim() || undefined,
        dataCollection: {
            userInfo: false,
            cookies: false,
            httpHeaders: false,
            httpBodies: [],
            urlQueryParams: false,
        },
    });
    return true;
}

export function createSentryErrorHandler(): SentryErrorHandler {
    return sentryBridge.createErrorHandler({
        logErrors: true,
        showDialog: false,
        extractor: (error, defaultExtractor) => extractErrorForSentry(error, defaultExtractor),
    });
}

export function extractErrorForSentry(
    error: unknown,
    defaultExtractor: (error: unknown) => unknown
): unknown {
    const unwrapped = unwrapZoneError(error);
    if (unwrapped instanceof BaseError || unwrapped instanceof HttpErrorResponse) {
        return normalizeErrorForReporting(unwrapped).error;
    }
    return defaultExtractor(error);
}

export function isExpectedMediaPlayError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
        return false;
    }
    const name = (error as { name?: unknown }).name;
    return name === 'NotAllowedError' || name === 'AbortError';
}

export function normalizeErrorForReporting(error: unknown): NormalizedError {
    if (error instanceof Error) {
        return { error };
    }

    if (error instanceof HttpErrorResponse) {
        const err = new Error(extractHttpMessage(error));
        err.name = 'HttpErrorResponse';
        const extra: Record<string, unknown> = {
            status: error.status,
            statusText: error.statusText,
        };
        const sanitizedUrl = stripUrlQueryAndHash(error.url);
        if (sanitizedUrl) {
            extra['url'] = sanitizedUrl;
        }
        return { error: err, extra };
    }

    if (error instanceof BaseError) {
        const err = new Error(error.message || error.name || 'Application error');
        err.name = error.name || 'BaseError';
        const extra: Record<string, unknown> = {};
        if (typeof error.status === 'number') {
            extra['status'] = error.status;
        }
        return {
            error: err,
            extra: Object.keys(extra).length > 0 ? extra : undefined,
        };
    }

    if (typeof error === 'string') {
        return { error: new Error(error || 'Unknown error') };
    }

    if (error && typeof error === 'object') {
        const record = error as Record<string, unknown>;
        const name = readString(record['name']) || readString(record['type']) || 'Error';
        const message = extractObjectMessage(record) || name;
        const err = new Error(message);
        err.name = name;
        const safeExtra = sanitizeRecord(record);
        return {
            error: err,
            extra: Object.keys(safeExtra).length > 0 ? safeExtra : undefined,
        };
    }

    return { error: new Error(String(error ?? 'Unknown error')) };
}

export function reportError(error: unknown, options: ReportErrorOptions): void {
    if (options.logToConsole !== false) {
        console.error(`[${options.context}]`, error);
    }

    const normalized = normalizeErrorForReporting(error);
    const mergedExtra = mergeExtras(normalized.extra, options.extra);

    sentryBridge.withScope((scope) => {
        scope.setTag('error.context', options.context);
        if (options.tags) {
            for (const [key, value] of Object.entries(options.tags)) {
                scope.setTag(key, value);
            }
        }
        if (options.level) {
            scope.setLevel(options.level);
        }
        if (mergedExtra) {
            scope.setContext('error_details', mergedExtra);
        }
        sentryBridge.captureException(normalized.error);
    });
}

function unwrapZoneError(error: unknown): unknown {
    if (error && typeof error === 'object' && 'ngOriginalError' in error) {
        const original = (error as { ngOriginalError?: unknown }).ngOriginalError;
        if (original !== undefined) {
            return original;
        }
    }
    return error;
}

function extractHttpMessage(error: HttpErrorResponse): string {
    if (error.error && typeof error.error === 'object') {
        const bodyMessage = readString((error.error as Record<string, unknown>)['message']);
        if (bodyMessage) {
            return `HTTP ${error.status}: ${bodyMessage}`;
        }
    }
    if (typeof error.error === 'string' && error.error.trim()) {
        return `HTTP ${error.status}: ${error.error.trim()}`;
    }
    return error.message || `HTTP ${error.status} ${error.statusText}`.trim();
}

function extractObjectMessage(record: Record<string, unknown>): string | undefined {
    const directMessage = readString(record['message'])
        || readString(record['error'])
        || readString(record['reason']);
    if (directMessage) {
        return directMessage;
    }

    const reason = record['reason'];
    if (reason instanceof Error) {
        return reason.message;
    }
    if (reason && typeof reason === 'object') {
        const reasonRecord = reason as Record<string, unknown>;
        return readString(reasonRecord['message']) || readString(reasonRecord['error']);
    }

    return undefined;
}

function sanitizeRecord(record: Record<string, unknown>): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(record)) {
        if (SENSITIVE_KEY_PATTERN.test(key)) {
            continue;
        }
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
            result[key] = value;
        }
    }
    return result;
}

function stripUrlQueryAndHash(url: string | null | undefined): string | undefined {
    if (!url) {
        return undefined;
    }
    return url.split(/[?#]/, 1)[0];
}

function mergeExtras(
    base?: Record<string, unknown>,
    extra?: Record<string, unknown>
): Record<string, unknown> | undefined {
    const merged: Record<string, unknown> = {};
    if (base) {
        Object.assign(merged, base);
    }
    if (extra) {
        for (const [key, value] of Object.entries(extra)) {
            if (!SENSITIVE_KEY_PATTERN.test(key) && value !== undefined) {
                merged[key] = value;
            }
        }
    }
    return Object.keys(merged).length > 0 ? merged : undefined;
}

function readString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}
