import { HttpErrorResponse } from '@angular/common/http';
import type { Scope } from '@sentry/angular';
import { ServerError } from './error/ServerError';
import {
    extractErrorForSentry,
    initSentry,
    isExpectedMediaPlayError,
    normalizeErrorForReporting,
    reportError,
    sentryBridge,
} from './error-reporting';

describe('error-reporting', () => {
    describe('initSentry', () => {
        it('does not initialize Sentry when DSN is empty or whitespace', () => {
            const initSpy = spyOn(sentryBridge, 'init');

            expect(initSentry({ dsn: '' })).toBeFalse();
            expect(initSentry({ dsn: '   ' })).toBeFalse();
            expect(initSpy).not.toHaveBeenCalled();
        });

        it('initializes Sentry with privacy-preserving dataCollection when DSN is provided', () => {
            const initSpy = spyOn(sentryBridge, 'init');

            const initialized = initSentry({
                dsn: ' https://public@sentry.example.com/1 ',
                environment: 'production',
                release: 'mira-ui@4.0.0',
            });

            expect(initialized).toBeTrue();
            expect(initSpy).toHaveBeenCalledWith({
                dsn: 'https://public@sentry.example.com/1',
                environment: 'production',
                release: 'mira-ui@4.0.0',
                dataCollection: {
                    userInfo: false,
                    cookies: false,
                    httpHeaders: false,
                    httpBodies: [],
                    urlQueryParams: false,
                },
            });
        });
    });

    describe('normalizeErrorForReporting', () => {
        it('returns native Error instances unchanged', () => {
            const original = new TypeError('unexpected null');
            const result = normalizeErrorForReporting(original);

            expect(result.error).toBe(original);
            expect(result.extra).toBeUndefined();
        });

        it('converts BaseError subclasses to Error with status metadata', () => {
            const serverError = new ServerError('Server offline', 502);
            const result = normalizeErrorForReporting(serverError);

            expect(result.error instanceof Error).toBeTrue();
            expect(result.error.name).toBe('ServerError');
            expect(result.error.message).toBe('Server offline');
            expect(result.extra).toEqual({ status: 502 });
        });

        it('converts HttpErrorResponse and strips query parameters from url', () => {
            const httpError = new HttpErrorResponse({
                status: 500,
                statusText: 'Internal Server Error',
                url: 'https://box.moe/api/v2/account/info?code=secret&state=xyz',
                error: { message: 'boom' },
            });

            const result = normalizeErrorForReporting(httpError);

            expect(result.error instanceof Error).toBeTrue();
            expect(result.error.name).toBe('HttpErrorResponse');
            expect(result.error.message).toBe('HTTP 500: boom');
            expect(result.extra).toEqual({
                status: 500,
                statusText: 'Internal Server Error',
                url: 'https://box.moe/api/v2/account/info',
            });
        });

        it('omits sensitive keys when normalizing plain error objects', () => {
            const oauthLikeError = {
                type: 'token_refresh_error',
                reason: 'invalid_grant',
                status: 400,
                refresh_token: 'secret-refresh-token',
                access_token: 'secret-access-token',
                code: 'auth-code',
                state: 'csrf-state',
            };

            const result = normalizeErrorForReporting(oauthLikeError);

            expect(result.error.name).toBe('token_refresh_error');
            expect(result.error.message).toBe('invalid_grant');
            expect(result.extra).toEqual({
                type: 'token_refresh_error',
                reason: 'invalid_grant',
                status: 400,
            });
        });
    });

    describe('extractErrorForSentry', () => {
        it('unwraps ngOriginalError and normalizes BaseError instances', () => {
            const fallback = jasmine.createSpy('defaultExtractor');
            const wrapped = { ngOriginalError: new ServerError('Gateway error', 502) };

            const extracted = extractErrorForSentry(wrapped, fallback) as Error;

            expect(extracted instanceof Error).toBeTrue();
            expect(extracted.name).toBe('ServerError');
            expect(extracted.message).toBe('Gateway error');
            expect(fallback).not.toHaveBeenCalled();
        });

        it('delegates native errors to defaultExtractor', () => {
            const nativeError = new Error('boom');
            const fallback = jasmine.createSpy('defaultExtractor').and.returnValue(nativeError);

            const extracted = extractErrorForSentry(nativeError, fallback);

            expect(extracted).toBe(nativeError);
            expect(fallback).toHaveBeenCalledWith(nativeError);
        });
    });

    describe('isExpectedMediaPlayError', () => {
        it('identifies NotAllowedError and AbortError as expected', () => {
            expect(isExpectedMediaPlayError(new DOMException('blocked', 'NotAllowedError'))).toBeTrue();
            expect(isExpectedMediaPlayError(new DOMException('interrupted', 'AbortError'))).toBeTrue();
        });

        it('treats other playback errors as unexpected', () => {
            expect(isExpectedMediaPlayError(new DOMException('unsupported', 'NotSupportedError'))).toBeFalse();
            expect(isExpectedMediaPlayError(new Error('decode failed'))).toBeFalse();
            expect(isExpectedMediaPlayError(null)).toBeFalse();
        });
    });

    describe('reportError', () => {
        it('sets context tag, strips sensitive extras, logs, and captures normalized error', () => {
            const consoleSpy = spyOn(console, 'error');
            const scope = jasmine.createSpyObj<Scope>('Scope', ['setTag', 'setLevel', 'setContext']);
            spyOn(sentryBridge, 'withScope').and.callFake((cb) => cb(scope));
            const captureSpy = spyOn(sentryBridge, 'captureException');

            const sourceError = new ServerError('Network Error', 0);
            reportError(sourceError, {
                context: 'WatchService.synchronizeWatchProgress',
                extra: { batchSize: 3, access_token: 'must-not-be-sent' },
                tags: { area: 'watch' },
                level: 'error',
            });

            expect(consoleSpy).toHaveBeenCalledWith('[WatchService.synchronizeWatchProgress]', sourceError);
            expect(scope.setTag).toHaveBeenCalledWith('error.context', 'WatchService.synchronizeWatchProgress');
            expect(scope.setTag).toHaveBeenCalledWith('area', 'watch');
            expect(scope.setLevel).toHaveBeenCalledWith('error');
            expect(scope.setContext).toHaveBeenCalledWith('error_details', {
                status: 0,
                batchSize: 3,
            });
            expect(captureSpy).toHaveBeenCalledTimes(1);
            const captured = captureSpy.calls.mostRecent().args[0] as Error;
            expect(captured instanceof Error).toBeTrue();
            expect(captured.name).toBe('ServerError');
            expect(captured.message).toBe('Network Error');
        });
    });
});
