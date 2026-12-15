export const environment = {
    production: true,
    siteTitle: '<%= SITE_TITLE %>',
    sentryDsn: '<%= SENTRY_DSN %>',
    sentryEnvironment: '<%= SENTRY_ENVIRONMENT %>',
    sentryRelease: '<%= SENTRY_RELEASE %>',
    authAudience: '<%= AUTH_AUDIENCE %>',
    authIssuer: 'https://authorization.box.moe',
    authRedirectUri: '<%= AUTH_REDIRECT_URI %>',
    authClientId: '<%= AUTH_CLIENT_ID %>',
    authShowDebugInformation: false,
    authRequireHttps: true,
    resourceProvider: '<%= RESOURCE_PROVIDER %>',
    resourceProviderClientId: '<%= RESOURCE_PROVIDER_CLIENT_ID %>',
    bgmProviderBaseURL: 'https://box.moe',
    legacyApiBaseURL: '/api'
};

