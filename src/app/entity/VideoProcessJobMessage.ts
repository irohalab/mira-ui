import { MQMessage } from './MQMessage';
import { RemoteFile } from './RemoteFile';
import { Action } from './action';
import { JobType } from './JobType';
import { AgentConfig } from './VideoProcessRule';

export class VideoProcessJobMessage implements MQMessage {
    public id: string;
    public bangumiId: string;
    public videoId: string;
    public operation?: 'retranslate';
    public requestId?: string;
    public targetSubtitleLanguage?: string;
    public retranslationError?: string;
    public actions: Action[];
    public useAgent?: boolean;
    public agentConfig?: AgentConfig | null;
    public videoFile: RemoteFile;
    public otherFiles: RemoteFile[];
    public downloadAppId: string;
    public downloadTaskId: string;
    public jobType: JobType;
    public version: string;
}
