import { FormBuilder } from '@angular/forms';
import { DARK_THEME, DarkThemeService, UIDialogRef, UIToast } from '@irohalab/deneb-ui';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { ClientError } from '../../../../../helpers/error/ClientError';
import { ActionType } from '../../../../entity/action-type';
import { VideoProcessRule } from '../../../../entity/VideoProcessRule';
import { VideoProcessRuleService } from '../video-process-rule.service';
import { VideoProcessRuleEditorComponent } from './video-process-rule-editor.component';

describe('VideoProcessRuleEditorComponent', () => {
    let ruleService: jasmine.SpyObj<VideoProcessRuleService>;
    let dialogRef: jasmine.SpyObj<UIDialogRef<VideoProcessRuleEditorComponent>>;
    let toastSpy: jasmine.Spy;
    let theme$: BehaviorSubject<string>;

    function createComponent(): VideoProcessRuleEditorComponent {
        const darkThemeService = { themeChange: theme$.asObservable() } as unknown as DarkThemeService;
        const toastService = {
            makeText: () => ({ show: toastSpy })
        } as unknown as UIToast;
        return new VideoProcessRuleEditorComponent(
            new FormBuilder(),
            ruleService,
            dialogRef,
            darkThemeService,
            toastService
        );
    }

    beforeEach(() => {
        theme$ = new BehaviorSubject<string>(DARK_THEME);
        toastSpy = jasmine.createSpy('show');
        dialogRef = jasmine.createSpyObj<UIDialogRef<VideoProcessRuleEditorComponent>>('UIDialogRef', ['close']);
        ruleService = jasmine.createSpyObj<VideoProcessRuleService>('VideoProcessRuleService', [
            'listFonts',
            'addRule',
            'editRule',
            'checkCondition'
        ]);
        ruleService.listFonts.and.returnValue(of(['TestFont']));
        ruleService.checkCondition.and.returnValue(of({ status: 0, data: {} }));
    });

    it('creates an AI Agent rule with normalized agentConfig and null actions', () => {
        ruleService.addRule.and.callFake((r) => of({ ...r, id: 'rule-agent-1' }));
        const component = createComponent();
        component.bangumiId = 'bgm-1';
        component.saveOnClose = true;
        component.ngOnInit();

        component.basicInfoForm.patchValue({ name: 'Auto CHS', condition: '' });
        component.onUseAgentChange(true);
        component.agentConfigForm.patchValue({
            targetSubtitleLanguage: '  zh-Hans  ',
            subtitleRequired: true,
            preferredAudioLanguage: ' ja ',
            requirement: '  Prefer 1080p Japanese audio  '
        });

        component.save();

        expect(ruleService.addRule).toHaveBeenCalledTimes(1);
        const submitted = ruleService.addRule.calls.mostRecent().args[0];
        expect(submitted.useAgent).toBeTrue();
        expect(submitted.actions).toBeNull();
        expect(submitted.agentConfig).toEqual({
            targetSubtitleLanguage: 'zh-Hans',
            subtitleRequired: true,
            preferredAudioLanguage: 'ja',
            requirement: 'Prefer 1080p Japanese audio'
        });
        expect(dialogRef.close).toHaveBeenCalled();
        component.ngOnDestroy();
    });

    it('round-trips AI translation settings independently of required subtitles and conversion notes', () => {
        const component = createComponent();
        component.bangumiId = 'bgm-1';
        component.ngOnInit();
        component.onUseAgentChange(true);
        component.agentConfigForm.patchValue({
            allowAiTranslation: true, translationFormat: 'srt',
            translationPrompt: '  Keep titles  ', requirement: 'Prefer Japanese audio'
        });
        component.save();
        const saved = dialogRef.close.calls.mostRecent().args[0] as VideoProcessRule;
        expect(saved.agentConfig).toEqual({
            subtitleRequired: false, allowAiTranslation: true, translationFormat: 'srt',
            translationPrompt: 'Keep titles', requirement: 'Prefer Japanese audio'
        });
        const editor = createComponent();
        editor.rule = saved;
        editor.ngOnInit();
        expect(editor.agentConfigForm.value).toEqual(jasmine.objectContaining(saved.agentConfig));
        editor.agentConfigForm.patchValue({allowAiTranslation: false, subtitleRequired: true});
        editor.save();
        expect(saved.agentConfig).toEqual({subtitleRequired: true, requirement: 'Prefer Japanese audio'});
        component.ngOnDestroy();
        editor.ngOnDestroy();
    });

    it('blocks saving a manual rule with empty actions and preserves actions across toggle changes', () => {
        const component = createComponent();
        component.bangumiId = 'bgm-1';
        component.saveOnClose = true;
        component.ngOnInit();

        // Empty actions in manual mode should show toast and not call addRule
        component.save();
        expect(ruleService.addRule).not.toHaveBeenCalled();
        expect(toastSpy).toHaveBeenCalledWith('Please add at least one action or enable AI Agent Mode');

        // Simulate existing manual actions preserved across toggling useAgent true -> false
        const sampleActions: any = {
            a1: { id: 'a1', type: ActionType.Extract, extractorId: 'File' }
        };
        component._actionEditor = { actions: sampleActions } as any;
        component.onUseAgentChange(true);
        component._actionEditor = undefined;
        component.onUseAgentChange(false);

        ruleService.addRule.and.callFake((r) => of({ ...r, id: 'rule-manual-1' }));
        component.save();

        const submitted = ruleService.addRule.calls.mostRecent().args[0];
        expect(submitted.useAgent).toBeFalse();
        expect(submitted.agentConfig).toBeNull();
        expect(submitted.actions).toEqual(sampleActions);
        component.ngOnDestroy();
    });

    it('loads an existing Agent rule into agentConfigForm and clears agentConfig when switched to manual', () => {
        const existing: VideoProcessRule = {
            id: 'rule-existing',
            name: 'Existing Agent Rule',
            bangumiId: 'bgm-2',
            videoFileId: null,
            condition: null,
            useAgent: true,
            actions: null,
            agentConfig: {
                targetSubtitleLanguage: 'zh-Hant',
                subtitleRequired: false,
                requirement: 'Burn TC ASS'
            },
            priority: 1
        };
        ruleService.editRule.and.callFake((r) => of(r));
        const component = createComponent();
        component.rule = existing;
        component.saveOnClose = true;
        component.ngOnInit();

        expect(component.useAgent).toBeTrue();
        expect(component.agentConfigForm.value.targetSubtitleLanguage).toBe('zh-Hant');

        // Switch to manual with an action
        component.onUseAgentChange(false);
        component.actions = { conv1: { id: 'conv1', type: ActionType.Convert } as any };
        component.save();

        expect(ruleService.editRule).toHaveBeenCalledTimes(1);
        const updated = ruleService.editRule.calls.mostRecent().args[0];
        expect(updated.useAgent).toBeFalse();
        expect(updated.agentConfig).toBeNull();
        expect(updated.actions).toEqual({ conv1: { id: 'conv1', type: ActionType.Convert } as any });
        component.ngOnDestroy();
    });

    it('surfaces the detailed 400 validation message from RuleController when save fails', () => {
        ruleService.addRule.and.returnValue(
            throwError(() => new ClientError('Extract action "ext_1" is missing required extractorId', 400))
        );
        const component = createComponent();
        component.bangumiId = 'bgm-1';
        component.saveOnClose = true;
        component.ngOnInit();

        component.actions = { ext_1: { id: 'ext_1', type: ActionType.Extract } as any };
        component.save();

        expect(toastSpy).toHaveBeenCalledWith('Extract action "ext_1" is missing required extractorId');
        expect(dialogRef.close).not.toHaveBeenCalled();
        component.ngOnDestroy();
    });
});
