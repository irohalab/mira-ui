import { BangumiPreview } from './BangumiSearchResult';

export type OnAirType = 'anime' | 'real';

export interface OnAirBangumi extends BangumiPreview {
    bangumiId: string | null;
}

export interface MaintainerAlerts {
    uid: string | null;
    nickName: string | null;
    bangumi: {
        id: string;
        name: string;
        groups: {
            id: string;
            name: string;
            alertThresholdDay: number;
            firstEpisode: number;
            firstAirdate: string;
            episodeCount: number;
        }[];
    }[];
}
