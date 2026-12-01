import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { M3Button } from '../M3Button';
import { M3Select } from '../M3Select';
import { M3Switch } from '../M3Switch';
import type { AgencyListSettings, JourneyStep } from '../Journeys/journey';
import { JourneyQuestionsEditor } from '../Journeys/JourneyQuestionsEditor';
import { TranslatableField } from '../Journeys/TranslatableField';
import styles from './styles.module.scss';

interface StepEditorProps {
    step: JourneyStep;
    language: string;
    onApply: (step: JourneyStep) => void;
    onCancel: () => void;
}

/** One block, edited in the language chosen above the pages; other languages show the original. */
export const StepEditor = ({ step, language, onApply, onCancel }: StepEditorProps) => {
    const { t } = useTranslation();
    const [draft, setDraft] = useState<JourneyStep>(step);
    const fromPlatform = step.kind === 'core' || step.kind === 'addon';
    const machine = draft.machine ?? [];
    const listSettings: AgencyListSettings = draft.agencyList ?? { scope: 'all', autoSelectSingle: true };

    return (
        <div className={styles.stepEditor} data-testid={`registration-step-editor-${step.id}`}>
            <p className={styles.help}>
                {t(fromPlatform ? 'registration.step.platformHelp' : 'registration.step.questionHelp')}
            </p>
            <TranslatableField
                label={t('registration.step.heading')}
                value={draft.title}
                language={language}
                machine={machine.includes(language)}
                onChange={(title) => setDraft({ ...draft, title })}
            />
            <TranslatableField
                label={t('registration.step.line')}
                value={draft.description}
                language={language}
                machine={machine.includes(language)}
                onChange={(description) => setDraft({ ...draft, description })}
            />
            {draft.core === 'agencyList' && (
                <div className={styles.cardBody}>
                    <M3Select<AgencyListSettings['scope']>
                        aria-label={t('registration.agencyList.scope')}
                        value={listSettings.scope}
                        options={[
                            { value: 'all', label: t('registration.agencyList.scopeAll') },
                            { value: 'withoutPostcode', label: t('registration.agencyList.scopeWithoutPostcode') },
                        ]}
                        onChange={(scope: AgencyListSettings['scope']) =>
                            setDraft({ ...draft, agencyList: { ...listSettings, scope } })
                        }
                    />
                    <M3Switch
                        label={t('registration.agencyList.autoSelectSingle')}
                        checked={listSettings.autoSelectSingle}
                        onChange={(autoSelectSingle: boolean) =>
                            setDraft({ ...draft, agencyList: { ...listSettings, autoSelectSingle } })
                        }
                    />
                </div>
            )}
            {draft.kind === 'question' && (
                <JourneyQuestionsEditor
                    questions={draft.questions ?? []}
                    language={language}
                    machine={machine}
                    onChange={(questions) => setDraft({ ...draft, questions })}
                />
            )}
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
