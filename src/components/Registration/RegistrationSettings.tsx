import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Add from '@mui/icons-material/Add';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import TranslateOutlined from '@mui/icons-material/TranslateOutlined';
import Spinner from '../Spinner/Spinner';
import { appURL } from '../../appConfig';
import { snackbar } from '../Snackbar';
import { Card } from '../Card';
import { M3Button } from '../M3Button';
import { M3Select } from '../M3Select';
import { IconButton } from '../IconButton';
import { Modal } from '../Modal';
import { allLinksOf, linkPath, type Journey, type JourneyLink, type JourneyTopic } from '../Journeys/journey';
import { nextId } from '../Journeys/ids';
import type { JourneyStore } from '../Journeys/journeyStore';
import type { JourneyBase } from '../Journeys/useJourneyWorkspace';
import { LanguageRadioGroup } from '../Journeys/LanguageTabs';
import { adminTranslator } from '../Journeys/journeyTranslation';
import { getTranslationErrorKey } from '../Tenants/LegalSettings/utils/translationErrors';
import { MODULE_LANGUAGES, MODULE_SOURCE_LANGUAGE } from '../ConversationModules/conversationModule';
import {
    asOneFlow,
    defaultProcessOf,
    findProcess,
    linksOfMail,
    registrationHints,
    removeLink,
    replaceJourney,
    saveLink,
    topicNames,
} from './registration';
import { completeLanguages, translateProcess } from './processTranslation';
import { FlowCanvas } from './FlowCanvas';
import { PagePreview, type PreviewDevice } from './PagePreview';
import { LinkDialog } from './LinkDialog';
import type { AgencyChoice } from './AgencyRules';
import { useRegistration } from './useRegistration';
import { linkView } from './linkView';
import styles from './styles.module.scss';

interface FlowEditorProps {
    journeys: Journey[];
    base: JourneyBase;
    flowId: string;
    topics: JourneyTopic[];
    agencies: AgencyChoice[];
    saving: boolean;
    failure?: string;
    onSave: (next: Journey[], base: JourneyBase) => Promise<boolean>;
    onReload: () => void;
    onDismissFailure: () => void;
}

interface OpenLink {
    link: JourneyLink;
    isNew: boolean;
}

/**
 * The registration as one flowchart of pages and the conditions between them (ADR-040), with the
 * links that enter it. It runs every offered topic; topic choices branch inside it.
 */
const FlowEditor = ({
    journeys,
    base,
    flowId,
    topics,
    agencies,
    saving,
    failure,
    onSave,
    onReload,
    onDismissFailure,
}: FlowEditorProps) => {
    const { t } = useTranslation();
    const activeTopics = topics.filter((topic) => topic.active !== false);
    const oneFlow = (next: Journey[]) =>
        asOneFlow(
            next,
            flowId,
            activeTopics.map((topic) => topic.id),
        );
    const [draft, setDraft] = useState<Journey[]>(journeys);
    const [selectedPage, setSelectedPage] = useState(0);
    const [device, setDevice] = useState<PreviewDevice>('phone');
    const [language, setLanguage] = useState<string>(MODULE_SOURCE_LANGUAGE);
    const [translating, setTranslating] = useState(false);
    const [translationError, setTranslationError] = useState<string>();
    const [editing, setEditing] = useState(false);
    const [openLink, setOpenLink] = useState<OpenLink>();
    const [removing, setRemoving] = useState<JourneyLink>();
    const [viewedLinkId, setViewedLinkId] = useState('');
    const flow = findProcess(draft, flowId) as Journey;
    const complete = completeLanguages(flow);
    const dirty = JSON.stringify(oneFlow(draft)) !== JSON.stringify(journeys);
    const setFlow = (next: Journey) => setDraft(replaceJourney(draft, next));
    const links = linksOfMail(draft);
    const linkUrl = (link: JourneyLink) => `${appURL.replace(/\/$/, '')}${linkPath(link, allLinksOf(draft))}`;
    const copyLink = (link: JourneyLink) =>
        navigator.clipboard
            .writeText(linkUrl(link))
            .then(() => snackbar.success({ message: t('registration.links.copied') }))
            .catch(() => snackbar.error({ message: t('registration.links.copyFailed') }));
    const viewedLink = links.find((link) => link.id === viewedLinkId);
    const hints = registrationHints(flow);
    const findsNoCentre = hints.includes('noCentre');
    const saveNow = (next: Journey[]) => onSave(oneFlow(next), base);

    useEffect(() => {
        if (!dirty) return undefined;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);

    const failureNotice = failure && (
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
    );

    return (
        <div className={styles.processPage}>
            {!openLink && failureNotice}
            <Card
                headerIcon={<AccountTreeOutlined />}
                titleKey="registration.flow.title"
                variant="dialog"
                autoHeight
                dataTestId="registration-flow"
            >
                <div className={styles.cardBody}>
                    <p className={styles.help}>{t('registration.flow.intro')}</p>
                    <div className={device === 'desktop' ? styles.builderStacked : styles.builderLayout}>
                        <section className={styles.cardBody} aria-label={t('registration.flow.pagesTitle')}>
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
                                            setFlow(await translateProcess(flow, adminTranslator));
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
                            {links.length > 0 && (
                                <div className={styles.linkViewBar}>
                                    <M3Select<string>
                                        aria-label={t('registration.linkView.label')}
                                        value={viewedLink?.id ?? ''}
                                        options={[
                                            { value: '', label: t('registration.linkView.registration') },
                                            ...links.map((link) => ({
                                                value: link.id,
                                                label: t('registration.linkView.link', {
                                                    name: link.name || t('registration.link.unnamed'),
                                                }),
                                            })),
                                        ]}
                                        onChange={setViewedLinkId}
                                    />
                                    {viewedLink && (
                                        <span className={styles.help} data-testid="registration-link-view-summary">
                                            {[
                                                viewedLink.topicIds.length === 1
                                                    ? t('registration.linkView.topicFixed', {
                                                          topic: topicNames(topics, viewedLink.topicIds)[0],
                                                      })
                                                    : t('registration.linkView.topicChosen'),
                                                viewedLink.agencyName
                                                    ? t('registration.linkView.centreFixed', {
                                                          centre: viewedLink.agencyName,
                                                      })
                                                    : t('registration.linkView.centreChosen'),
                                            ].join(' ')}
                                        </span>
                                    )}
                                </div>
                            )}
                            <FlowCanvas
                                linkView={viewedLink ? linkView(flow, viewedLink) : undefined}
                                language={language}
                                journey={flow}
                                topics={activeTopics}
                                agencies={agencies}
                                onChange={setFlow}
                                selectedPage={selectedPage}
                                onSelectPage={setSelectedPage}
                                onEditing={setEditing}
                            />
                        </section>
                        <PagePreview
                            journey={flow}
                            pageIndex={selectedPage}
                            onPageIndex={setSelectedPage}
                            device={device}
                            onDevice={setDevice}
                            language={language}
                        />
                    </div>
                </div>
            </Card>

            <Card
                headerIcon={<LinkOutlined />}
                titleKey="registration.links.title"
                variant="dialog"
                autoHeight
                dataTestId="registration-links"
                footer={
                    <M3Button
                        variant="tonal"
                        icon={<Add />}
                        onClick={() =>
                            setOpenLink({ link: { id: nextId('link'), name: '', topicIds: [] }, isNew: true })
                        }
                    >
                        {t('registration.links.add')}
                    </M3Button>
                }
            >
                <div className={styles.cardBody}>
                    <p className={styles.help}>{t('registration.links.intro')}</p>
                    {links.length === 0 ? (
                        <p className={styles.help}>{t('registration.links.empty')}</p>
                    ) : (
                        <ul className={styles.rows}>
                            {links.map((link) => (
                                <li key={link.id} className={styles.row} data-testid={`registration-link-${link.id}`}>
                                    <span className={styles.rowText}>
                                        <strong>{link.name || t('registration.link.unnamed')}</strong>
                                        <span className={styles.linkUrl}>{linkUrl(link)}</span>
                                        <span className={styles.help}>
                                            {[
                                                link.agencyName ?? t('registration.link.anyAgency'),
                                                link.topicIds.length > 0
                                                    ? topicNames(topics, link.topicIds).join(', ')
                                                    : t('registration.link.noTopic'),
                                            ].join(', ')}
                                        </span>
                                    </span>
                                    <IconButton
                                        icon={<ContentCopyOutlined />}
                                        size={40}
                                        ariaLabel={t('registration.links.copy', { name: link.name })}
                                        onClick={() => copyLink(link)}
                                    />
                                    <IconButton
                                        icon={<EditOutlined />}
                                        size={40}
                                        ariaLabel={t('registration.links.edit', { name: link.name })}
                                        onClick={() => setOpenLink({ link, isNew: false })}
                                    />
                                    <IconButton
                                        icon={<DeleteOutline />}
                                        size={40}
                                        ariaLabel={t('registration.links.remove', { name: link.name })}
                                        onClick={() => setRemoving(link)}
                                    />
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </Card>

            {hints.length > 0 && (
                <div
                    className={findsNoCentre ? styles.warning : styles.notice}
                    role={findsNoCentre ? 'alert' : 'status'}
                    data-testid="registration-hints"
                >
                    {hints.map((hint) => (
                        <p key={hint}>{t(`registration.hint.${hint}`)}</p>
                    ))}
                </div>
            )}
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
                        disabled={!dirty || editing || findsNoCentre}
                        onClick={() => saveNow(draft)}
                    >
                        {t('registration.action.save')}
                    </M3Button>
                </div>
            </div>

            {openLink && (
                <LinkDialog
                    link={openLink.link}
                    processId={flowId}
                    isNew={openLink.isNew}
                    journeys={draft}
                    topics={topics}
                    agencies={agencies}
                    saving={saving}
                    notice={failureNotice}
                    onSave={async (link) => {
                        if (await saveNow(saveLink(draft, link, flowId))) setOpenLink(undefined);
                    }}
                    onClose={() => {
                        onDismissFailure();
                        setOpenLink(undefined);
                    }}
                />
            )}
            {removing && (
                <Modal
                    titleKey="registration.links.removeTitle"
                    contentKey="registration.links.removeText"
                    contentKeyOptions={{ name: removing.name, path: linkPath(removing, allLinksOf(draft)) }}
                    okLabelKey="registration.links.removeConfirm"
                    cancelLabelKey="registration.action.cancel"
                    onConfirm={async () => {
                        await saveNow(removeLink(draft, removing.id));
                        setRemoving(undefined);
                    }}
                    onClose={() => setRemoving(undefined)}
                />
            )}
        </div>
    );
};

export const RegistrationSettings = ({ store }: { store?: JourneyStore }) => {
    const { t } = useTranslation();
    const { status, topics, agencies, workspace, save } = useRegistration(store);

    if (status === 'loading') return <Spinner />;
    const flow = status === 'ready' ? defaultProcessOf(workspace.journeys) : undefined;
    if (status !== 'ready' || !flow) {
        return (
            <p className={styles.help} role="alert">
                {t(status === 'forbidden' ? 'registration.noAccess' : 'registration.notLoaded')}
            </p>
        );
    }
    const versions = workspace.base.stored.map((entry) => entry.version).join('.');
    return (
        <FlowEditor
            key={versions}
            journeys={workspace.journeys}
            base={workspace.base}
            flowId={flow.id}
            topics={topics}
            agencies={agencies}
            saving={workspace.saving}
            failure={workspace.failure}
            onSave={async (next, base) => (await save(next, base)).ok}
            onReload={workspace.reload}
            onDismissFailure={workspace.dismissFailure}
        />
    );
};
