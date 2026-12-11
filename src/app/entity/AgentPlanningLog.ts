export interface AgentLogUsage {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
}

export interface AgentToolExecutionRecord {
    toolCallId: string;
    toolName: string;
    arguments: {[key: string]: any};
    output?: {[key: string]: any};
    error?: string;
    durationMs: number | null;
    pending?: boolean;
}

export interface AgentPlanningTurnLog {
    turn: number;
    timestamp: string;
    assistantContent: string | null;
    reasoningSummary?: string | null;
    toolCalls: AgentToolExecutionRecord[];
    usage?: AgentLogUsage;
}

export interface AgentPlanningLog {
    model: string;
    startedAt: string;
    finishedAt?: string;
    status: 'running' | 'succeeded' | 'aborted' | 'failed';
    initialPrompt: string;
    turns: AgentPlanningTurnLog[];
    totalUsage?: AgentLogUsage;
    summary?: string;
    abortCode?: string;
    errorMessage?: string;
    errorEvidence?: string;
}

export interface AgentLogStartEvent {
    type: 'start';
    timestamp: string;
    model: string;
    initialPrompt: string;
}

export interface AgentLogAssistantTurnEvent {
    type: 'assistant_turn';
    turn: number;
    timestamp: string;
    assistantContent: string | null;
    reasoningSummary?: string | null;
    usage?: AgentLogUsage;
    totalUsage?: AgentLogUsage;
    toolCalls: {
        toolCallId: string;
        toolName: string;
        arguments: {[key: string]: any};
    }[];
}

export interface AgentLogToolResultEvent {
    type: 'tool_result';
    turn: number;
    timestamp: string;
    toolCallId: string;
    toolName: string;
    durationMs: number;
    output?: {[key: string]: any};
    error?: string;
}

export interface AgentLogFinishEvent {
    type: 'finish';
    timestamp: string;
    status: 'succeeded' | 'aborted' | 'failed';
    summary?: string;
    totalUsage?: AgentLogUsage;
    abortCode?: string;
    errorMessage?: string;
    errorEvidence?: string;
}

export type AgentLogStreamEvent =
    | AgentLogStartEvent
    | AgentLogAssistantTurnEvent
    | AgentLogToolResultEvent
    | AgentLogFinishEvent;
