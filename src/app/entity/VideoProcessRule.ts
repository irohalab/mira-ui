import { Condition } from './Condition';
import { ActionMap } from './action-map';

export interface AgentConfig {
    requirement?: string;
    targetSubtitleLanguage?: string;
    subtitleRequired?: boolean;
    preferredAudioLanguage?: string;
    allowAiTranslation?: boolean;
    translationFormat?: 'vtt' | 'srt';
    translationPrompt?: string;
}

export class VideoProcessRule {
    public id?: string;
    public name: string;
    public bangumiId: string;
    public videoFileId: string;
    public condition: Condition;

    public actions: ActionMap | null;

    public useAgent?: boolean;
    public agentConfig?: AgentConfig | null;

    public priority: number;
}
