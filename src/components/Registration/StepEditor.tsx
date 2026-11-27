import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { M3Button } from '../M3Button';
import { FloatingLabelInput } from '../FloatingLabelInput';
import { MODULE_SOURCE_LANGUAGE } from '../ConversationModules/conversationModule';
import type { JourneyStep } from '../Journeys/journey';
import { JourneyQuestionsEditor } from '../Journeys/JourneyQuestionsEditor';
import styles from './styles.module.scss';

const LANGUAGE = MODULE_SOURCE_LANGUAGE;

interface StepEditorProps {
    step: JourneyStep;
    onApply: (step: JourneyStep) => void;
    onCancel: () => void;
}

export const StepEditor = ({ step, onApply, onCancel }: StepEditorProps) => {
    const { t } = useTranslation();
    const [draft, setDraft] = useState<JourneyStep>(step);
    const fromPlatform = step.kind === 'core' || step.kind === 'addon';

    return (
        <div className={styles.stepEditor} data-testid={`registration-step-editor-${step.id}`}>
            <p className={styles.help}>
                {t(fromPlatform ? 'registration.step.platformHelp' : 'registration.step.questionHelp')}
            </p>
            <FloatingLabelInput
                label={t('registration.step.heading')}
                value={draft.title[LANGUAGE] ?? ''}
                onChange={(event) => setDraft({ ...draft, title: { ...draft.title, [LANGUAGE]: event.target.value } })}
            />
            <FloatingLabelInput
                label={t('registration.step.line')}
                value={draft.description[LANGUAGE] ?? ''}
                onChange={(event) =>
                    setDraft({ ...draft, description: { ...draft.description, [LANGUAGE]: event.target.value } })
                }
            />
            {draft.kind === 'question' && (
                <JourneyQuestionsEditor
                    questions={draft.questions ?? []}
                    language={LANGUAGE}
                    machine={[]}
                    onChange={(questions) => setDraft({ ...draft, questions })}
                />
            )}
            <p className={styles.help}>{t('registration.step.languagesHint')}</p>
            <div className={styles.footer}>
                <M3Button variant="text" onClick={onCancel}>
                    {t('registration.action.cancel')}
                </M3Button>
                <M3Button variant="tonal" onClick={() => onApply(draft)}>
                    {t('registration.action.apply')}
                </M3Button>
            </div>
        </div>
    );
};
