export type LogType = {
    level: number,
    time: string,
    pid?: number,
    hostname?: string,
    msg: string
}

export type TranslatorReply = {
    timestamp: string;
    model: string;
    range: string;
    attempt: number;
} & (
    {stage: 'listen'; response: {windowId: string; content: string}} |
    {stage: 'read' | 'reconcile' | 'draft' | 'review' | 'repair' | 'recheck'; response: Record<string, unknown>}
);
