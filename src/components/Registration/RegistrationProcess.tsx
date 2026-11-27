import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import Spinner from '../Spinner/Spinner';
import { Card } from '../Card';
import { M3Button } from '../M3Button';
import { M3Select } from '../M3Select';
import { IconButton } from '../IconButton';
import { Modal } from '../Modal';
import { FloatingLabelInput } from '../FloatingLabelInput';
import routePathNames from '../../appConfig';
import {
    addStep,
    canMoveBy,
    canRemoveStep,
    moveStep,
    removeStep,
    updateStep,
    type Journey,
    type JourneyTopic,
    type NewStep,
} from '../Journeys/journey';
import { nextId } from '../Journeys/ids';
import { stepTitle } from '../Journeys/stepText';
import type { JourneyStore } from '../Journeys/journeyStore';
import type { JourneyBase } from '../Journeys/useJourneyWorkspace';
import {
    addableSteps,
    canDeleteProcess,
    defaultProcessOf,
    deleteProcess,
    findProcess,
    registrationSteps,
    replaceJourney,
    topicNames,
} from './registration';
import { StepStatus } from './StepStatus';
import { StepEditor } from './StepEditor';
import { processLabel, useRegistration } from './useRegistration';
import styles from './styles.module.scss';

const LANGUAGE = 'de';
const popupContainer = (node: HTMLElement) => node.parentElement ?? document.body;
const overviewPath = `${routePathNames.themeSettings}/registration`;

const newStepLabelKey = (draft: NewStep) => {
    if (draft.kind === 'core') return `journeys.core.${draft.core}`;
    if (draft.kind === 'addon') return `journeys.addon.${draft.addon}`;
    return 'registration.add.question';
};

const newStepKey = (draft: NewStep) => {
    if (draft.kind === 'core') return `core:${draft.core}`;
    if (draft.kind === 'addon') return `addon:${draft.addon}`;
    return draft.kind;
};

interface EditorProps {
    stored: Journey;
    journeys: Journey[];
    base: JourneyBase;
    topics: JourneyTopic[];
    saving: boolean;
    failure?: string;
    onSave: (next: Journey[], base: JourneyBase) => Promise<boolean>;
    onReload: () => void;
}

const ProcessEditor = ({ stored, journeys, base, topics, saving, failure, onSave, onReload }: EditorProps) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [draft, setDraft] = useState<Journey>(stored);
    const [editing, setEditing] = useState<string>();
    const [deleting, setDeleting] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const dirty = JSON.stringify(draft) !== JSON.stringify(stored);
    const steps = registrationSteps(draft);
    const isDefault = defaultProcessOf(journeys)?.id === stored.id;

    const addOptions = useMemo(
        () =>
            addableSteps(draft).map((choice) => ({
                value: newStepKey(choice),
                label: t(newStepLabelKey(choice)),
                choice,
            })),
        [draft, t],
    );
    const usedByTopics = topicNames(topics, stored.routes.registration);
    const usedByLinks = stored.routes.links.map((link) => link.name || t('registration.link.unnamed'));
    const back = () => (dirty ? setLeaving(true) : navigate(overviewPath));

    return (
        <div className={styles.page}>
            <div>
                <M3Button variant="text" icon={<ArrowBack />} onClick={back}>
                    {t('registration.process.back')}
                </M3Button>
            </div>
            {failure && (
                <div className={styles.warning} role="alert" data-testid="registration-save-failure">
                    <p className={styles.noticeTitle}>{t(`journeys.saveFailure.${failure}.title`)}</p>
                    <p>{t(`journeys.saveFailure.${failure}.text`)}</p>
                    {failure === 'conflict' && (
                        <div>
                            <M3Button variant="tonal" onClick={onReload}>
                                {t('journeys.saveFailure.conflict.reload')}
                            </M3Button>
                        </div>
                    )}
                </div>
            )}
            <Card
                titleKey="registration.process.title"
                title={processLabel(draft, t)}
                variant="dialog"
                autoHeight
                dataTestId="registration-process"
                footer={
                    <div className={styles.footer}>
                        <M3Button variant="text" disabled={!dirty} onClick={() => setDraft(stored)}>
                            {t('registration.action.discard')}
                        </M3Button>
                        <M3Button
                            variant="filled"
                            loading={saving}
                            disabled={!dirty || editing !== undefined || !draft.name.trim()}
                            onClick={() => onSave(replaceJourney(journeys, draft), base)}
                        >
                            {t('registration.action.save')}
                        </M3Button>
                    </div>
                }
            >
                <div className={styles.cardBody}>
                    <FloatingLabelInput
                        label={t('registration.process.name')}
                        supportingText={t('registration.process.nameHelp')}
                        value={draft.name}
                        onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    />
                    <section className={styles.usedBy} aria-labelledby="registration-used-by">
                        <h3 className={styles.blockTitle} id="registration-used-by">
                            {t('registration.process.usedBy')}
                        </h3>
                        <p className={styles.help}>
                            {usedByTopics.length > 0
                                ? t('registration.process.usedByTopics', { names: usedByTopics.join(', ') })
                                : t('registration.process.noTopics')}
                        </p>
                        {usedByLinks.length > 0 && (
                            <p className={styles.help}>
                                {t('registration.process.usedByLinks', { names: usedByLinks.join(', ') })}
                            </p>
                        )}
                        <p className={styles.help}>{t('registration.process.assignHint')}</p>
                    </section>

                    <section className={styles.cardBody} aria-labelledby="registration-steps-heading">
                        <h3 className={styles.blockTitle} id="registration-steps-heading">
                            {t('registration.questions.heading')}
                        </h3>
                        <ol className={styles.steps} data-testid="registration-steps">
                            {steps.map((step, index) => {
                                const name = stepTitle(step, LANGUAGE, t);
                                const open = editing === step.id;
                                return (
                                    <li
                                        key={step.id}
                                        className={styles.stepItem}
                                        data-testid={`registration-step-${step.id}`}
                                    >
                                        <div className={styles.step}>
                                            <span className={styles.stepNumber}>{index + 1}</span>
                                            <span className={styles.stepText}>
                                                <strong>{name}</strong>
                                                <span className={styles.help}>{step.description[LANGUAGE]}</span>
                                            </span>
                                            <StepStatus step={step} />
                                            <span className={styles.rowActions}>
                                                <IconButton
                                                    icon={<ArrowUpward />}
                                                    size={32}
                                                    ariaLabel={t('registration.step.moveUp', { name })}
                                                    disabled={!canMoveBy(draft, 'departure', step.id, -1)}
                                                    onClick={() =>
                                                        setDraft(moveStep(draft, 'departure', step.id, index - 1))
                                                    }
                                                />
                                                <IconButton
                                                    icon={<ArrowDownward />}
                                                    size={32}
                                                    ariaLabel={t('registration.step.moveDown', { name })}
                                                    disabled={!canMoveBy(draft, 'departure', step.id, 1)}
                                                    onClick={() =>
                                                        setDraft(moveStep(draft, 'departure', step.id, index + 1))
                                                    }
                                                />
                                                <IconButton
                                                    icon={<EditOutlined />}
                                                    size={32}
                                                    ariaLabel={t('registration.step.edit', { name })}
                                                    onClick={() => setEditing(open ? undefined : step.id)}
                                                />
                                                <IconButton
                                                    icon={<DeleteOutline />}
                                                    size={32}
                                                    ariaLabel={t('registration.step.remove', { name })}
                                                    disabled={!canRemoveStep(step)}
                                                    onClick={() => setDraft(removeStep(draft, 'departure', step.id))}
                                                />
                                            </span>
                                        </div>
                                        {open && (
                                            <StepEditor
                                                step={step}
                                                onApply={({ id, ...patch }) => {
                                                    setDraft(updateStep(draft, 'departure', id, patch));
                                                    setEditing(undefined);
                                                }}
                                                onCancel={() => setEditing(undefined)}
                                            />
                                        )}
                                    </li>
                                );
                            })}
                        </ol>
                        {addOptions.length > 0 && (
                            <M3Select<string>
                                aria-label={t('registration.add.label')}
                                placeholder={t('registration.add.label')}
                                value={null as unknown as string}
                                options={addOptions.map(({ value, label }) => ({ value, label }))}
                                onChange={(value: string) => {
                                    const picked = addOptions.find((option) => option.value === value);
                                    if (!picked) return;
                                    const id = nextId('step');
                                    setDraft(addStep(draft, 'departure', picked.choice, id));
                                    if (picked.choice.kind === 'question') setEditing(id);
                                }}
                                getPopupContainer={popupContainer}
                            />
                        )}
                        <p className={styles.help}>{t('registration.questions.runtimeHint')}</p>
                    </section>

                    {!isDefault && (
                        <section className={styles.danger}>
                            <M3Button
                                variant="text"
                                icon={<DeleteOutline />}
                                disabled={!canDeleteProcess(journeys, stored) || dirty}
                                onClick={() => setDeleting(true)}
                            >
                                {t('registration.process.delete')}
                            </M3Button>
                            {!canDeleteProcess(journeys, stored) && (
                                <p className={styles.help}>{t('registration.process.deleteUsed')}</p>
                            )}
                        </section>
                    )}
                </div>
            </Card>
            {deleting && (
                <Modal
                    titleKey="registration.process.deleteTitle"
                    contentKey="registration.process.deleteText"
                    contentKeyOptions={{ name: processLabel(stored, t) }}
                    okLabelKey="registration.process.deleteConfirm"
                    cancelLabelKey="registration.action.cancel"
                    onConfirm={async () => {
                        setDeleting(false);
                        if (await onSave(deleteProcess(journeys, stored.id), base)) navigate(overviewPath);
                    }}
                    onClose={() => setDeleting(false)}
                />
            )}
            {leaving && (
                <Modal
                    titleKey="journeys.discard.title"
                    contentKey="journeys.discard.text"
                    okLabelKey="journeys.discard.discard"
                    cancelLabelKey="journeys.discard.keep"
                    onConfirm={() => navigate(overviewPath)}
                    onClose={() => setLeaving(false)}
                />
            )}
        </div>
    );
};

interface RegistrationProcessProps {
    processId: string;
    store?: JourneyStore;
}

export const RegistrationProcess = ({ processId, store }: RegistrationProcessProps) => {
    const { t } = useTranslation();
    const { status, topics, workspace, save } = useRegistration(store);

    if (status === 'loading') return <Spinner />;
    if (status !== 'ready') {
        return (
            <p className={styles.help} role="alert">
                {t(status === 'forbidden' ? 'registration.noAccess' : 'registration.notLoaded')}
            </p>
        );
    }
    const stored = findProcess(workspace.journeys, processId);
    if (!stored) {
        return (
            <p className={styles.help} role="alert">
                {t('registration.process.missing')}
            </p>
        );
    }
    const version = workspace.base.stored.find((entry) => entry.journey.id === processId)?.version ?? 0;
    return (
        <ProcessEditor
            key={`${processId}:${version}`}
            stored={stored}
            journeys={workspace.journeys}
            base={workspace.base}
            topics={topics}
            saving={workspace.saving}
            failure={workspace.failure}
            onSave={async (next, base) => (await save(next, base)).ok}
            onReload={workspace.reload}
        />
    );
};
