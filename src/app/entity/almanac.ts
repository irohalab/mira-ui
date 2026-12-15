import { Bangumi } from './bangumi';

export type AlmanacEntryType =
    | 'text_banner'
    | 'image_banner'
    | 'bangumi_recommend'
    | 'article'
    | 'static_page';

export type AlmanacEntryStatus = 'draft' | 'published';

export type AlmanacMinRole = 'Public' | 'Guest' | 'Invited' | 'Admin' | 'SuperAdmin';

export const ALMANAC_ENTRY_TYPES: readonly AlmanacEntryType[] = [
    'text_banner',
    'image_banner',
    'bangumi_recommend',
    'article',
    'static_page',
];

export const ALMANAC_MIN_ROLES: readonly AlmanacMinRole[] = [
    'Public',
    'Guest',
    'Invited',
    'Admin',
    'SuperAdmin',
];

export const ALMANAC_TYPE_LABELS: Record<AlmanacEntryType, string> = {
    text_banner: '文字公告',
    image_banner: '图片公告',
    bangumi_recommend: '推荐番组',
    article: '文章',
    static_page: '静态页面',
};

export const ALMANAC_STATUS_LABELS: Record<AlmanacEntryStatus, string> = {
    draft: '草稿',
    published: '已发布',
};

export const ALMANAC_MIN_ROLE_LABELS: Record<AlmanacMinRole, string> = {
    Public: '公开 (无需登录)',
    Guest: 'Guest',
    Invited: 'Invited (默认)',
    Admin: 'Admin',
    SuperAdmin: 'SuperAdmin',
};

export interface AlmanacTextBanner {
    id: string;
    slug: string;
    type: 'text_banner';
    title: string;
    sortOrder: number;
    updatedAt: string;
}

export interface AlmanacImageBanner {
    id: string;
    slug: string;
    type: 'image_banner';
    title: string;
    bannerImageUrl: string;
    sortOrder: number;
    updatedAt: string;
}

export interface AlmanacBangumiRecommend {
    id: string;
    slug: string;
    type: 'bangumi_recommend';
    title: string;
    content: string;
    bangumiId: string;
    bangumi: Bangumi;
    sortOrder: number;
    updatedAt: string;
}

export interface AlmanacHomeResponse {
    textBanners: AlmanacTextBanner[];
    imageBanner: AlmanacImageBanner | null;
    bangumiRecommends: AlmanacBangumiRecommend[];
}

export interface AlmanacEntrySummary {
    id: string;
    slug: string;
    type: AlmanacEntryType;
    title: string;
    minRole: AlmanacMinRole;
    bannerImageUrl: string | null;
    bangumiId: string | null;
    bangumi: Bangumi | null;
    sortOrder: number;
    startTime: string | null;
    endTime: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface AlmanacEntryDetail extends AlmanacEntrySummary {
    content: string;
}

export interface AdminAlmanacEntrySummary extends AlmanacEntrySummary {
    status: AlmanacEntryStatus;
    canEdit: boolean;
    createdBy: string | null;
    updatedBy: string | null;
}

export interface AdminAlmanacEntryDetail extends AdminAlmanacEntrySummary {
    content: string;
}

export interface AlmanacMutationPayload {
    slug?: string;
    type: AlmanacEntryType;
    title: string;
    content: string;
    bannerImageUrl?: string | null;
    bangumiId?: string | null;
    status: AlmanacEntryStatus;
    minRole: AlmanacMinRole;
    sortOrder: number;
    startTime?: string | null;
    endTime?: string | null;
    resetDismissals?: boolean;
}

export function extractPlainTextExcerpt(markdown: string | null | undefined, maxLength = 120): string {
    if (!markdown) {
        return '';
    }
    const stripped = markdown
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[`*_~>#-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (stripped.length <= maxLength) {
        return stripped;
    }
    return `${stripped.slice(0, maxLength).trimEnd()}…`;
}
