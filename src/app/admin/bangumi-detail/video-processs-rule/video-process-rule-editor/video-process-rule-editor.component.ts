import { Component, HostBinding, Input, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { AbstractControl, AsyncValidatorFn, FormBuilder, FormControl, FormGroup, ValidationErrors, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { VideoProcessRuleService } from '../video-process-rule.service';
import { ActionType } from '../../../../entity/action-type';
import { ProfileType } from '../../../../entity/ProfileType';
import { UIDialogRef, UIToast, UIToastComponent, UIToastRef, UIToggle, DARK_THEME, DarkThemeService } from '@irohalab/deneb-ui';
import { Observable, Subscription } from 'rxjs';
import { AgentConfig, VideoProcessRule } from '../../../../entity/VideoProcessRule';
import { map } from 'rxjs/operators';
import { ActionMap } from '../../../../entity/action-map';
import { ActionEditorComponent } from '../action-editor/action-editor.component';
import { NgClass } from '@angular/common';

@Component({
    selector: 'video-process-rule-editor',
    templateUrl: './video-process-rule-editor.html',
    styleUrls: ['./video-process-rule-editor.less'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [FormsModule, ReactiveFormsModule, NgClass, UIToggle, ActionEditorComponent]
})
export class VideoProcessRuleEditorComponent implements OnInit, OnDestroy {
    private _subscription = new Subscription();
    private _toastRef: UIToastRef<UIToastComponent>;

    @HostBinding('class.dark-theme')
    isDarkTheme: boolean;

    @Input()
    bangumiId: string;

    @Input()
    videoId: string = null;

    @Input()
    rule: VideoProcessRule;

    @Input()
    saveOnClose: boolean = false;

    basicInfoForm: FormGroup;
    agentConfigForm: FormGroup;
    useAgent = false;

    actions: ActionMap;

    eActionType = ActionType;

    eProfileType = ProfileType;
    fontList: string[];

    @ViewChild(ActionEditorComponent) _actionEditor?: ActionEditorComponent;

    constructor(private _fb: FormBuilder,
                private _videoProcessRuleService: VideoProcessRuleService,
                private _dialogRef: UIDialogRef<VideoProcessRuleEditorComponent>,
                private _darkThemeService: DarkThemeService,
                toastService: UIToast) {
        this._toastRef = toastService.makeText();
    }

    ngOnDestroy(): void {
        this._subscription.unsubscribe();
    }

    ngOnInit(): void {
        this._subscription.add(
            this._darkThemeService.themeChange
                .subscribe(theme => { this.isDarkTheme = theme === DARK_THEME; })
        );
        this._subscription.add(
            this._videoProcessRuleService.listFonts()
                .subscribe(fonts => this.fontList = fonts)
        );
        if (this.rule) {
            this.basicInfoForm = this._fb.group({
                name: [this.rule.name],
                condition: new FormControl(this.rule.condition, {asyncValidators: this.ruleConditionValidator()})
            }, {updateOn: 'blur'});
            this.useAgent = Boolean(this.rule.useAgent);
            this.actions = this.rule.actions;
            this.bangumiId = this.rule.bangumiId;
            this.videoId = this.rule.videoFileId;
        } else {
            this.basicInfoForm = this._fb.group({
                name: [''],
                condition: new FormControl('', {asyncValidators: this.ruleConditionValidator()})
            }, {updateOn: 'blur'});
        }
        const cfg = this.rule?.agentConfig || {};
        this.agentConfigForm = this._fb.group({
            targetSubtitleLanguage: [cfg.targetSubtitleLanguage || ''],
            subtitleRequired: [Boolean(cfg.subtitleRequired)],
            preferredAudioLanguage: [cfg.preferredAudioLanguage || ''],
            requirement: [cfg.requirement || ''],
            allowAiTranslation: [Boolean(cfg.allowAiTranslation)],
            translationFormat: [cfg.translationFormat || 'vtt'],
            translationPrompt: [cfg.translationPrompt || '']
        });
    }

    onUseAgentChange(enabled: boolean): void {
        if (enabled && this._actionEditor) {
            this.actions = this._actionEditor.actions;
        }
        this.useAgent = enabled;
    }

    private buildAgentConfig(): AgentConfig {
        const raw = this.agentConfigForm.value;
        const cfg: AgentConfig = {
            subtitleRequired: Boolean(raw.subtitleRequired)
        };
        if (raw.targetSubtitleLanguage?.trim()) {
            cfg.targetSubtitleLanguage = raw.targetSubtitleLanguage.trim();
        }
        if (raw.preferredAudioLanguage?.trim()) {
            cfg.preferredAudioLanguage = raw.preferredAudioLanguage.trim();
        }
        if (raw.requirement?.trim()) {
            cfg.requirement = raw.requirement.trim();
        }
        if (raw.allowAiTranslation) {
            cfg.allowAiTranslation = true;
            cfg.translationFormat = raw.translationFormat;
            if (raw.translationPrompt?.trim()) {
                cfg.translationPrompt = raw.translationPrompt.trim();
            }
        }
        return cfg;
    }

    save(): void {
        let condition: string|null = this.videoId ? null : this.basicInfoForm.value.condition;
        const name = this.basicInfoForm.value.name;
        const useAgent = Boolean(this.useAgent);
        const actions = useAgent ? null : (this._actionEditor?.actions ?? this.actions);
        const agentConfig = useAgent ? this.buildAgentConfig() : null;

        if (!useAgent && (!actions || Object.keys(actions).length === 0)) {
            this._toastRef.show('Please add at least one action or enable AI Agent Mode');
            return;
        }

        if (this.rule) {
            this.rule.name = name;
            this.rule.condition = condition;
            this.rule.useAgent = useAgent;
            this.rule.actions = actions;
            this.rule.agentConfig = agentConfig;
            if (this.saveOnClose) {
                this._subscription.add(
                    this._videoProcessRuleService
                        .editRule(this.rule)
                        .subscribe({
                            next: (rule) => {
                                this._toastRef.show('Update Successful');
                                this._dialogRef.close(rule);
                            },
                            error: (err) => {
                                this._toastRef.show(err?.message || 'Failed to update rule');
                            }
                        })
                );
            } else {
                this._dialogRef.close(this.rule);
            }
        } else {
            const rule = {
                name: name,
                bangumiId: this.bangumiId,
                videoFileId: this.videoId,
                condition: condition,
                useAgent: useAgent,
                actions: actions,
                agentConfig: agentConfig,
                priority: 0
            } as VideoProcessRule;
            if (this.saveOnClose) {
                this._subscription.add(
                    this._videoProcessRuleService.addRule(rule)
                        .subscribe({
                            next: (rule) => {
                                this._toastRef.show('Add Successful');
                                this._dialogRef.close(rule);
                            },
                            error: (err) => {
                                this._toastRef.show(err?.message || 'Failed to add rule');
                            }
                        })
                );
            } else {
                this._dialogRef.close(rule);
            }
        }
    }

    cancel(): void {
        this._dialogRef.close();
    }

    ruleConditionValidator(): AsyncValidatorFn {
        return (control: AbstractControl) : Observable<ValidationErrors | null> => {
            const condition = control.value;
            return this._videoProcessRuleService.checkCondition(condition)
                .pipe(
                    map<any, ValidationErrors | null>(result => {
                        if (result.status === 0) {
                            return null;
                        } else {
                            return {
                                condition: result.data
                            }
                        }
                    })
                );
        }
    }
}
