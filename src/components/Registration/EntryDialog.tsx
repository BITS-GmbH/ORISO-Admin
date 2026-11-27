import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import HowToRegOutlined from '@mui/icons-material/HowToRegOutlined';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { Modal } from '../Modal';
import { M3Button } from '../M3Button';
import { M3Select } from '../M3Select';
import { IconButton } from '../IconButton';
import { FloatingLabelInput } from '../FloatingLabelInput';
import { InputChipPicker } from '../InputChipPicker';
import {
    addStep,
    allLinksOf,
    canMoveBy,
    canRemoveStep,
    isMustStep,
    linkPath,
    moveStep,
    removeStep,
    updateStep,
    type Journey,
    type JourneyStep,
    type JourneyTopic,
    type NewStep,
} from '../Journeys/journey';
import { nextId } from '../Journeys/ids';
import { stepTitle } from '../Journeys/stepText';
import { useDiscardGuard } from '../Journeys/useDiscardGuard';
import {
    addableSteps,
    backToDefaultQuestions,
    defaultJourneyOf,
    entryKey,
    findLink,
    giveOwnQuestions,
    journeyOfEntry,
    registrationSteps,
    replaceJourney,
    saveLink,
    sharingWith,
    topicNames,
    type EntryPoint,
} from './registration';
import { RegistrationStepDialog } from './RegistrationStepDialog';
import styles from './styles.module.scss';

export interface AgencyChoice {
    id: number;
    name: string;
}

interface EntryDialogProps {
    entry: EntryPoint;
    journeys: Journey[];
    topics: JourneyTopic[];
    agencies: AgencyChoice[];
    isNew?: boolean;
    saving: boolean;
    notice?: ReactNode;
    onSave: (journeys: Journey[]) => void;
    onClose: () => void;
}

const LANGUAGE = 'de';
const popupContainer = (node: HTMLElement) => node.parentElement ?? document.body;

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

export const EntryDialog = ({
    entry,
    journeys,
    topics,
    agencies,
    isNew = false,
    saving,
    notice,
    onSave,
    onClose,
}: EntryDialogProps) => {
    const { t } = useTranslation();
    const [draft, setDraft] = useState<Journey[]>(journeys);
    const [editing, setEditing] = useState<JourneyStep>();
    const guard = useDiscardGuard(draft, journeys, onClose);

    const journey = journeyOfEntry(draft, entry);
    const link = entry.kind === 'link' ? findLink(draft, entry.linkId) : undefined;
    const sharing = sharingWith(draft, entry);
    const isDefault = journey?.id === defaultJourneyOf(draft)?.id;
    const steps = journey ? registrationSteps(journey) : [];

    const entryName = (other: EntryPoint) =>
        other.kind === 'topic'
            ? topicNames(topics, [other.topicId])[0]
            : findLink(draft, other.linkId)?.name || t('registration.link.unnamed');
    const title =
        entry.kind === 'topic' ? topicNames(topics, [entry.topicId])[0] : link?.name || t('registration.link.new');

    const changeJourney = (change: (current: Journey) => Journey) => {
        if (journey) setDraft(replaceJourney(draft, change(journey)));
    };
    const setLink = (patch: Partial<NonNullable<typeof link>>) => {
        if (link) setDraft(saveLink(draft, { ...link, ...patch }));
    };

    const addOptions = useMemo(
        () =>
            journey
                ? addableSteps(journey).map((choice) => ({
                      value: newStepKey(choice),
                      label: t(newStepLabelKey(choice)),
                      choice,
                  }))
                : [],
        [journey, t],
    );

    const canSave = entry.kind === 'topic' || Boolean(link?.name.trim());

    return (
        <Modal
            icon={entry.kind === 'topic' ? <HowToRegOutlined /> : <LinkOutlined />}
            title={title}
            descriptionKey={entry.kind === 'topic' ? 'registration.entry.topicHelp' : 'registration.entry.linkHelp'}
            width={800}
            zIndex={1200}
            scrollableBody
            onClose={onClose}
            onDismiss={guard.onDismiss}
            wrapperTestId="registration-entry-dialog"
            footer={
                <div className={styles.footer}>
                    <M3Button variant="text" onClick={onClose}>
                        {t('registration.action.cancel')}
                    </M3Button>
                    <M3Button
                        variant="filled"
                        loading={saving}
                        disabled={!canSave || (!isNew && !guard.dirty)}
                        onClick={() => onSave(draft)}
                    >
                        {t('registration.action.save')}
                    </M3Button>
                </div>
            }
        >
            <div className={styles.dialogBody}>
                {notice}
                {link && (
                    <section className={styles.block} aria-labelledby="registration-link-heading">
                        <h3 className={styles.blockTitle} id="registration-link-heading">
                            {t('registration.link.heading')}
                        </h3>
                        <FloatingLabelInput
                            label={t('registration.link.name')}
                            supportingText={t('registration.link.nameHelp')}
                            value={link.name}
                            onChange={(event) => setLink({ name: event.target.value })}
                        />
                        <p className={styles.help}>
                            {t('registration.link.address', { path: linkPath(link, allLinksOf(draft)) })}
                        </p>
                        <M3Select<number>
                            aria-label={t('registration.link.agency')}
                            placeholder={t('registration.link.anyAgency')}
                            allowClear
                            showSearch
                            optionFilterProp="label"
                            value={link.agencyId}
                            options={agencies.map((agency) => ({ value: agency.id, label: agency.name }))}
                            onChange={(agencyId?: number) =>
                                setLink({
                                    agencyId,
                                    agencyName: agencies.find((agency) => agency.id === agencyId)?.name,
                                })
                            }
                            getPopupContainer={popupContainer}
                        />
                        <p className={styles.help}>{t('registration.link.agencyHelp')}</p>
                        <InputChipPicker
                            ariaLabel={t('registration.link.topics')}
                            options={topics.map((topic) => ({ value: topic.id, label: topic.name }))}
                            value={link.topicIds}
                            onChange={(topicIds) => setLink({ topicIds })}
                            addLabel={t('registration.link.addTopic')}
                            removeLabel={(label) => t('registration.link.removeTopic', { name: label })}
                        />
                        <p className={styles.help}>
                            {link.topicIds.length === 1
                                ? t('registration.link.oneTopic')
                                : t('registration.link.topicsHelp')}
                        </p>
                    </section>
                )}

                <section className={styles.block} aria-labelledby="registration-questions-heading">
                    <h3 className={styles.blockTitle} id="registration-questions-heading">
                        {t('registration.questions.heading')}
                    </h3>
                    {sharing.length > 0 ? (
                        <div className={styles.notice} data-testid="registration-shared">
                            <p>
                                {t('registration.questions.shared', {
                                    count: sharing.length,
                                    names: sharing.slice(0, 4).map(entryName).join(', '),
                                })}
                            </p>
                            <div>
                                <M3Button
                                    variant="tonal"
                                    onClick={() => setDraft(giveOwnQuestions(draft, entry, nextId('journey'), title))}
                                >
                                    {t('registration.questions.makeOwn')}
                                </M3Button>
                            </div>
                        </div>
                    ) : (
                        !isDefault && (
                            <div className={styles.notice}>
                                <p>{t('registration.questions.own')}</p>
                                <div>
                                    <M3Button
                                        variant="text"
                                        onClick={() => setDraft(backToDefaultQuestions(draft, entry))}
                                    >
                                        {t('registration.questions.backToDefault')}
                                    </M3Button>
                                </div>
                            </div>
                        )
                    )}
                    <ol className={styles.steps} data-testid="registration-steps">
                        {steps.map((step, index) => (
                            <li key={step.id} className={styles.step} data-testid={`registration-step-${step.id}`}>
                                <span className={styles.stepNumber}>{index + 1}</span>
                                <span className={styles.stepText}>
                                    <strong>{stepTitle(step, LANGUAGE, t)}</strong>
                                    <span className={styles.help}>{step.description[LANGUAGE]}</span>
                                </span>
                                <span className={styles.stepBadge}>
                                    {isMustStep(step) && <LockOutlined fontSize="inherit" aria-hidden />}
                                    {t(
                                        isMustStep(step)
                                            ? 'registration.badge.required'
                                            : `registration.badge.${
                                                  step.kind === 'question' ? 'question' : 'platform'
                                              }`,
                                    )}
                                </span>
                                <span className={styles.rowActions}>
                                    <IconButton
                                        icon={<ArrowUpward />}
                                        size={32}
                                        ariaLabel={t('registration.step.moveUp', {
                                            name: stepTitle(step, LANGUAGE, t),
                                        })}
                                        disabled={!journey || !canMoveBy(journey, 'departure', step.id, -1)}
                                        onClick={() =>
                                            changeJourney((j) => moveStep(j, 'departure', step.id, index - 1))
                                        }
                                    />
                                    <IconButton
                                        icon={<ArrowDownward />}
                                        size={32}
                                        ariaLabel={t('registration.step.moveDown', {
                                            name: stepTitle(step, LANGUAGE, t),
                                        })}
                                        disabled={!journey || !canMoveBy(journey, 'departure', step.id, 1)}
                                        onClick={() =>
                                            changeJourney((j) => moveStep(j, 'departure', step.id, index + 1))
                                        }
                                    />
                                    <IconButton
                                        icon={<EditOutlined />}
                                        size={32}
                                        ariaLabel={t('registration.step.edit', { name: stepTitle(step, LANGUAGE, t) })}
                                        onClick={() => setEditing(step)}
                                    />
                                    <IconButton
                                        icon={<DeleteOutline />}
                                        size={32}
                                        ariaLabel={t('registration.step.remove', {
                                            name: stepTitle(step, LANGUAGE, t),
                                        })}
                                        disabled={!canRemoveStep(step)}
                                        onClick={() => changeJourney((j) => removeStep(j, 'departure', step.id))}
                                    />
                                </span>
                            </li>
                        ))}
                    </ol>
                    {addOptions.length > 0 && (
                        <M3Select<string>
                            aria-label={t('registration.add.label')}
                            placeholder={t('registration.add.label')}
                            value={null as unknown as string}
                            options={addOptions.map(({ value, label }) => ({ value, label }))}
                            onChange={(value: string) => {
                                const picked = addOptions.find((option) => option.value === value);
                                if (picked)
                                    changeJourney((j) => addStep(j, 'departure', picked.choice, nextId('step')));
                            }}
                            getPopupContainer={popupContainer}
                        />
                    )}
                    <p className={styles.help}>{t('registration.questions.runtimeHint')}</p>
                </section>
            </div>
            {editing && journey && (
                <RegistrationStepDialog
                    key={`${entryKey(entry)}:${editing.id}`}
                    step={editing}
                    onApply={(step) => {
                        const { id, ...patch } = step;
                        changeJourney((j) => updateStep(j, 'departure', id, patch));
                        setEditing(undefined);
                    }}
                    onClose={() => setEditing(undefined)}
                />
            )}
            {guard.confirm}
        </Modal>
    );
};
