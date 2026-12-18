import { Image } from '../image';

export interface BangumiCardItem {
    id?: string;
    name?: string;
    nameCn?: string;
    summary?: string;
    coverImage?: Image | null;
    image?: string;
    airDate?: string | null;
    eps?: number;
    deleteMark?: string;
    deleteEta?: string;
}

export interface BangumiSearchResult extends BangumiCardItem {
    itemId: string;
    bgmId: number;
    type: string;
}

export type BangumiPreview = Pick<BangumiSearchResult, 'itemId' | 'name' | 'nameCn' | 'coverImage' | 'airDate' | 'summary'>;