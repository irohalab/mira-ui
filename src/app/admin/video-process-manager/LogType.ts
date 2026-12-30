export type LogType = {
    level: number,
    time: string,
    pid?: number,
    hostname?: string,
    msg: string
}

export interface TranslatorReply {
    timestamp: string;
    model: string;
    stage: 'read' | 'reconcile' | 'draft' | 'review' | 'repair' | 'recheck';
    range: string;
    attempt: number;
    response: Record<string, unknown>;
}
