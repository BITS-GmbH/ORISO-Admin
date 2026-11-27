import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { Modal } from '../Modal';
import { M3Button } from '../M3Button';
import { FloatingLabelInput } from '../FloatingLabelInput';
import { MODULE_SOURCE_LANGUAGE } from '../ConversationModules/conversationModule';
import type { JourneyStep } from '../Journeys/journey';
import { JourneyQuestionsEditor } from '../Journeys/JourneyQuestionsEditor';
import { useDiscardGuard } from '../Journeys/useDiscardGuard';
import styles from './styles.module.scss';

const LANGUAGE = MODULE_SOURCE_LANGUAGE;

interface RegistrationStepDialogProps {
    step: JourneyStep;
    onApply: (step: JourneyStep) => void;
    onClose: () => void;
}

export const RegistrationStepDialog = ({ step, onApply, onClose }: RegistrationStepDialogProps) => {
    const { t } = useTranslation();
    const [draft, setDraft] = useState<JourneyStep>(step);
    const guard = useDiscardGuard(draft, step, onClose);
    const fromPlatform = step.kind === 'core' || step.kind === 'addon';

    return (
        <Modal
            icon={<EditOutlined />}
            titleKey={fromPlatform ? 'registration.step.platformTitle' : 'registration.step.questionTitle'}
            descriptionKey={fromPlatform ? 'registration.step.platformHelp' : 'registration.step.questionHelp'}
            width={720}
            zIndex={1300}
            scrollableBody
            onClose={onClose}
            onDismiss={guard.onDismiss}
            wrapperTestId="registration-step-dialog"
            footer={
                <div className={styles.footer}>
                    <M3Button variant="text" onClick={onClose}>
                        {t('registration.action.cancel')}
                    </M3Button>
                    <M3Button variant="filled" onClick={() => onApply(draft)}>
                        {t('registration.action.apply')}
                    </M3Button>
                </div>
            }
        >
            <div className={styles.dialogBody}>
                <FloatingLabelInput
                    label={t('registration.step.heading')}
                    value={draft.title[LANGUAGE] ?? ''}
                    onChange={(event) =>
                        setDraft({ ...draft, title: { ...draft.title, [LANGUAGE]: event.target.value } })
                    }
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
            </div>
            {guard.confirm}
        </Modal>
    );
};
