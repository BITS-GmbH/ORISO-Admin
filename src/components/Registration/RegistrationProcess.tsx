import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ArrowBack from '@mui/icons-material/ArrowBack';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import TranslateOutlined from '@mui/icons-material/TranslateOutlined';
import Spinner from '../Spinner/Spinner';
import { Card } from '../Card';
import { M3Button } from '../M3Button';
import { Modal } from '../Modal';
import { FloatingLabelInput } from '../FloatingLabelInput';
import { InputChipPicker } from '../InputChipPicker';
import routePathNames from '../../appConfig';
import type { Journey, JourneyTopic } from '../Journeys/journey';
import type { JourneyStore } from '../Journeys/journeyStore';
import type { JourneyBase } from '../Journeys/useJourneyWorkspace';
import {
    canDeleteProcess,
    defaultProcessOf,
    deleteProcess,
    findProcess,
    processOfTopic,
    processesOf,
    replaceJourney,
    runEveryTopic,
    setTopicOffered,
    setTopicProcess,
} from './registration';
import { PageBuilder } from './PageBuilder';
import { PageFlow } from './PageFlow';
import type { AgencyChoice } from './AgencyRules';
import type { PageResult } from './registrationPages';
import { asksTopicLater } from './registrationPages';
import { completeLanguages, translateProcess } from './processTranslation';
import { LanguageRadioGroup } from '../Journeys/LanguageTabs';
import { adminTranslator } from '../Journeys/journeyTranslation';
import { getTranslationErrorKey } from '../Tenants/LegalSettings/utils/translationErrors';
import { MODULE_LANGUAGES, MODULE_SOURCE_LANGUAGE } from '../ConversationModules/conversationModule';
import { PagePreview, type PreviewDevice } from './PagePreview';
import { processLabel, useRegistration } from './useRegistration';
import styles from './styles.module.scss';

const overviewPath = `${routePathNames.themeSettings}/registration`;

/** The topics of /registrierung that run `processId`, as the editor sets them. */
const withTopics = (journeys: Journey[], processId: string, topicIds: number[]): Journey[] => {
    const current = findProcess(journeys, processId)?.routes.registration ?? [];
    const removed = current.filter((id) => !topicIds.includes(id));
    const kept = removed.reduce((next, id) => setTopicOffered(next, id, false), journeys);
    return topicIds.reduce((next, id) => setTopicProcess(next, id, processId), kept);
};

interface EditorProps {
    stored: Journey;
    journeys: Journey[];
    base: JourneyBase;
    topics: JourneyTopic[];
    agencies: AgencyChoice[];
    saving: boolean;
    failure?: string;
    onSave: (next: Journey[], base: JourneyBase) => Promise<boolean>;
    onReload: () => void;
    view: EditorView;
    onView: (view: EditorView) => void;
}

type EditorView = 'pages' | 'flow';

const ProcessEditor = ({
    stored,
    journeys,
    base,
    topics,
    agencies,
    saving,
    failure,
    onSave,
    onReload,
    view,
    onView,
}: EditorProps) => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [draft, setDraft] = useState<Journey[]>(journeys);
    const [selectedPage, setSelectedPage] = useState(0);
    const [device, setDevice] = useState<PreviewDevice>('phone');
    const [language, setLanguage] = useState<string>(MODULE_SOURCE_LANGUAGE);
    const [translating, setTranslating] = useState(false);
    const [translationError, setTranslationError] = useState<string>();
    const [editing, setEditing] = useState(false);
    const [flowRefusal, setFlowRefusal] = useState<string>();
    const [deleting, setDeleting] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const process = findProcess(draft, stored.id) ?? stored;
    const complete = completeLanguages(process);
    const dirty = JSON.stringify(draft) !== JSON.stringify(journeys);
    const isDefault = defaultProcessOf(journeys)?.id === stored.id;
    const setProcess = (next: Journey) => setDraft(replaceJourney(draft, next));
    const elsewhere = (topicId: number) => {
        const other = processOfTopic(draft, topicId);
        return other && other.id !== stored.id ? processLabel(other, t) : undefined;
    };
    const moving = process.routes.registration.filter((id) => processOfTopic(journeys, id)?.id !== stored.id);
    const othersHoldingTopics = asksTopicLater(process)
        ? processesOf(draft).filter((other) => other.id !== stored.id && other.routes.registration.length > 0)
        : [];
    const takeEveryTopic = () =>
        setDraft(
            runEveryTopic(
                draft,
                stored.id,
                topics.filter((topic) => topic.active !== false).map((topic) => topic.id),
            ),
        );
    const processTopicIds = new Set([
        ...process.routes.registration,
        ...process.routes.links.flatMap((link) => link.topicIds),
    ]);
    const conditionTopics = topics.filter((topic) =>
        processTopicIds.size > 0 ? processTopicIds.has(topic.id) : topic.active !== false,
    );
    const applyFlow = (result: PageResult) => {
        if (result.ok === false) {
            setFlowRefusal(result.reason);
            return false;
        }
        setFlowRefusal(undefined);
        setProcess(result.journey);
        return true;
    };
    const back = () => (dirty ? setLeaving(true) : navigate(overviewPath));

    useEffect(() => {
        if (!dirty) return undefined;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    return (
        <div className={styles.processPage}>
            <div>
                <M3Button variant="text" icon={<ArrowBack />} onClick={back}>
                    {t('registration.process.back')}
                </M3Button>
            </div>
            {failure && (
                <div className={styles.warning} role="alert" data-testid="registration-save-failure">
                    <p className={styles.noticeTitle}>{t(`registration.saveFailure.${failure}.title`)}</p>
                    <p>{t(`registration.saveFailure.${failure}.text`)}</p>
                    {failure === 'conflict' && (
                        <div>
                            <M3Button variant="tonal" onClick={onReload}>
                                {t('registration.saveFailure.conflict.reload')}
                            </M3Button>
                        </div>
                    )}
                </div>
            )}
            <Card
                titleKey="registration.process.title"
                title={processLabel(process, t)}
                variant="dialog"
                autoHeight
                dataTestId="registration-process"
            >
                <div className={styles.cardBody}>
                    <FloatingLabelInput
                        label={t('registration.process.name')}
                        supportingText={t('registration.process.nameHelp')}
                        value={process.name}
                        onChange={(event) => setProcess({ ...process, name: event.target.value })}
                    />
                    <section className={styles.usedBy} aria-labelledby="registration-topics-heading">
                        <h3 className={styles.blockTitle} id="registration-topics-heading">
                            {t('registration.process.topics')}
                        </h3>
                        <InputChipPicker
                            ariaLabel={t('registration.process.topics')}
                            options={topics
                                .filter(
                                    (topic) => topic.active !== false || process.routes.registration.includes(topic.id),
                                )
                                .map((topic) => {
                                    const other = elsewhere(topic.id);
                                    return {
                                        value: topic.id,
                                        label: other
                                            ? t('registration.process.topicElsewhere', {
                                                  name: topic.name,
                                                  process: other,
                                              })
                                            : topic.name,
                                    };
                                })}
                            value={process.routes.registration}
                            onChange={(topicIds) => setDraft(withTopics(draft, stored.id, topicIds))}
                            addLabel={t('registration.process.addTopic')}
                            removeLabel={(label) => t('registration.process.removeTopic', { name: label })}
                        />
                        <p className={styles.help}>
                            {moving.length > 0
                                ? t('registration.process.topicsMoving', { count: moving.length })
                                : t('registration.process.topicsHelp')}
                        </p>
                        {process.routes.links.length > 0 && (
                            <p className={styles.help}>
                                {t('registration.process.usedByLinks', {
                                    names: process.routes.links
                                        .map((link) => link.name || t('registration.link.unnamed'))
                                        .join(', '),
                                })}
                            </p>
                        )}
                    </section>

                    <div className={device === 'desktop' ? styles.builderStacked : styles.builderLayout}>
                        <section className={styles.cardBody} aria-labelledby="registration-pages-heading">
                            <h3 className={styles.blockTitle} id="registration-pages-heading">
                                {t('registration.page.heading')}
                            </h3>
                            <p className={styles.help}>{t('registration.page.intro')}</p>
                            <div className={styles.languageBar}>
                                <LanguageRadioGroup
                                    label={t('registration.language.label')}
                                    value={language}
                                    onChange={setLanguage}
                                    options={MODULE_LANGUAGES.map((code) => ({
                                        language: code,
                                        state: complete.includes(code)
                                            ? t('registration.language.complete')
                                            : t('registration.language.incomplete'),
                                        mark: complete.includes(code) ? '✓' : undefined,
                                    }))}
                                />
                                <M3Button
                                    variant="tonal"
                                    icon={<TranslateOutlined />}
                                    loading={translating}
                                    disabled={editing || complete.length === MODULE_LANGUAGES.length}
                                    onClick={async () => {
                                        setTranslationError(undefined);
                                        setTranslating(true);
                                        try {
                                            setProcess(await translateProcess(process, adminTranslator));
                                        } catch (error) {
                                            setTranslationError(getTranslationErrorKey(error));
                                        } finally {
                                            setTranslating(false);
                                        }
                                    }}
                                >
                                    {t('registration.language.translate')}
                                </M3Button>
                            </div>
                            {translationError && (
                                <div className={styles.warning} role="alert">
                                    <p>{t(translationError)}</p>
                                </div>
                            )}
                            {othersHoldingTopics.length > 0 && (
                                <div className={styles.warning} role="alert" data-testid="registration-topic-later">
                                    <p className={styles.noticeTitle}>{t('registration.topicLater.title')}</p>
                                    <p>
                                        {t('registration.topicLater.text', {
                                            names: othersHoldingTopics.map((other) => other.name).join(', '),
                                        })}
                                    </p>
                                    <M3Button variant="tonal" onClick={takeEveryTopic}>
                                        {t('registration.topicLater.takeAll')}
                                    </M3Button>
                                </div>
                            )}
                            <div className={styles.viewSwitch}>
                                {(['pages', 'flow'] as const).map((candidate) => (
                                    <M3Button
                                        key={candidate}
                                        variant={view === candidate ? 'tonal' : 'text'}
                                        onClick={() => onView(candidate)}
                                    >
                                        {t(`registration.view.${candidate}`)}
                                    </M3Button>
                                ))}
                            </div>
                            {view === 'pages' ? (
                                <PageBuilder
                                    language={language}
                                    journey={process}
                                    topics={conditionTopics}
                                    onChange={setProcess}
                                    selectedPage={selectedPage}
                                    onSelectPage={setSelectedPage}
                                    onEditing={setEditing}
                                />
                            ) : (
                                <>
                                    {flowRefusal && (
                                        <div className={styles.warning} role="alert">
                                            <p>{t(`registration.refusal.${flowRefusal}`)}</p>
                                        </div>
                                    )}
                                    <PageFlow
                                        journey={process}
                                        topics={conditionTopics}
                                        agencies={agencies}
                                        language={language}
                                        selectedPage={selectedPage}
                                        onSelectPage={setSelectedPage}
                                        onChange={applyFlow}
                                    />
                                </>
                            )}
                            <p className={styles.help}>{t('registration.questions.runtimeHint')}</p>
                        </section>
                        <PagePreview
                            journey={process}
                            pageIndex={selectedPage}
                            onPageIndex={setSelectedPage}
                            device={device}
                            onDevice={setDevice}
                            language={language}
                        />
                    </div>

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
            <div className={styles.saveBar} data-testid="registration-save-bar">
                <span className={styles.help}>
                    {dirty ? t('registration.process.unsaved') : t('registration.process.saved')}
                </span>
                <div className={styles.footer}>
                    <M3Button variant="text" disabled={!dirty} onClick={() => setDraft(journeys)}>
                        {t('registration.action.discard')}
                    </M3Button>
                    <M3Button
                        variant="filled"
                        loading={saving}
                        disabled={!dirty || editing || !process.name.trim() || othersHoldingTopics.length > 0}
                        onClick={() => onSave(draft, base)}
                    >
                        {t('registration.action.save')}
                    </M3Button>
                </div>
            </div>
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
                    titleKey="registration.discard.title"
                    contentKey="registration.discard.text"
                    okLabelKey="registration.discard.discard"
                    cancelLabelKey="registration.discard.keep"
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
    const { status, topics, agencies, workspace, save } = useRegistration(store);
    // Kept outside the editor: it is mounted anew after every save.
    const [view, setView] = useState<EditorView>('pages');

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
    const versions = workspace.base.stored.map((entry) => entry.version).join('.');
    return (
        <ProcessEditor
            key={`${processId}:${versions}`}
            stored={stored}
            journeys={workspace.journeys}
            base={workspace.base}
            topics={topics}
            agencies={agencies}
            saving={workspace.saving}
            failure={workspace.failure}
            onSave={async (next, base) => (await save(next, base)).ok}
            onReload={workspace.reload}
            view={view}
            onView={setView}
        />
    );
};
