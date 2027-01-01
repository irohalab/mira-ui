export const PREFIX = 'VideoPlayer';

export class CorePlayer {
    static className = 'CorePlayer';
    static prefix = `${PREFIX}:${CorePlayer.className}`;
    static AUTO_PLAY_FROM_LAST_POSITION = `${CorePlayer.prefix}:AutoPlayFromLastPosition`;
    static THEATER_MODE = `${CorePlayer.prefix}:TheaterMode`;
    static SUBTITLES = `${CorePlayer.prefix}:Subtitles`;
}

export const DEFAULT_SUBTITLE_STYLE = {
    fontScale: 100,
    bottomMargin: 5,
    color: '#ffffff',
    opacity: 100,
    outline: true,
    outlineColor: '#000000',
    backdrop: false,
    backdropColor: '#000000',
    backdropOpacity: 60,
    mergeLines: false
};

export type SubtitleStyle = typeof DEFAULT_SUBTITLE_STYLE;

export class Capture {
    static className = 'Capture';
    static prefix = `${PREFIX}:${Capture.className}`;
    static AUTO_REMOVE = `${Capture.prefix}:AutoRemove`;
    static DIRECT_DOWNLOAD = `${Capture.prefix}:DirectDownload`;
}

export class PlayList {
    static className = 'PlayList';
    static prefix = `${PREFIX}:${PlayList.className}`;
    static AUTO_PLAY_NEXT = `${PlayList.prefix}:AutoPlayNext`;
}

export class FloatPlayer {
    static className = 'FloatPlayer';
    static prefix = `${PREFIX}:${FloatPlayer.className}`;
    static AUTO_FLOAT_WHEN_SCROLL = `${FloatPlayer.prefix}:AutoFloatWhenScroll`;
    static AUTO_FLOAT_WHEN_LEAVE = `${FloatPlayer.prefix}:AutoFloatWhenLeave`;
}

export class Routing {
    static className = 'Routing';
    static prefix = `${PREFIX}:${Routing.className}`;
    static PREFERENCE = `${Routing.prefix}:Preference`;
}
