import { LogType } from '../../video-process-manager/LogType';

export class FfmpegLog {
    status?: string;
    duration?: string;
    percent?: number;

    private durationSeconds?: number;
    private pending?: LogType;

    read(entry: LogType): LogType[] {
        if (typeof entry.msg !== 'string') {
            return [...this.flush(), entry];
        }

        const history: LogType[] = [];
        const parts = entry.msg.split(/\r\n?|\n/);
        if (this.pending) {
            // Standalone log records need not carry a terminal line ending.
            if (/^\s*(?:frame=|Duration:|vertex )/.test(parts[0])
                || (parts.length === 1 && this.pending.msg.trim() === this.status)) {
                history.push(...this.flush());
            } else {
                parts[0] = this.pending.msg + parts[0];
                this.pending = undefined;
            }
        }
        for (const [index, msg] of parts.entries()) {
            const text = msg.trim();
            if (!text) {
                continue;
            }
            // stderr chunks can split anywhere, even in the fields after time=.
            if (index === parts.length - 1 && ['frame=', 'Duration:'].some(prefix => prefix.startsWith(text) || text.startsWith(prefix))) {
                this.pending = {...entry, msg};
                if (text.startsWith('frame=')) {
                    this.updateStatus(text);
                }
            } else if (!this.updateStatus(text)) {
                history.push({...entry, msg});
            }
        }
        return history;
    }

    flush(): LogType[] {
        const remaining = this.pending;
        this.pending = undefined;
        return remaining && !this.updateStatus(remaining.msg.trim()) ? [remaining] : [];
    }

    private updateStatus(text: string): boolean {
        // Conversion profiles put video first. A second input may be external audio.
        if (this.duration === undefined && text.startsWith('Duration:')) {
            this.duration = text.substring('Duration:'.length).split(',')[0].trim();
            this.durationSeconds = seconds(this.duration);
        }
        if (text.startsWith('vertex finished, output:') && this.percent !== undefined) {
            this.percent = 100;
        }
        const stats = /^frame=\s*\d+\s+fps=\s*\S+.*?\btime=\s*(\S+)/.exec(text);
        if (!stats) {
            return false;
        }
        this.status = text;
        const elapsed = seconds(stats[1]);
        this.percent = this.durationSeconds && elapsed !== undefined
            ? Math.min(99.9, Math.round(elapsed / this.durationSeconds * 1000) / 10)
            : undefined;
        return true;
    }
}

function seconds(time: string): number | undefined {
    const match = /^(\d+):([0-5]\d):([0-5]\d(?:\.\d+)?)$/.exec(time);
    return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : undefined;
}
