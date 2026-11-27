import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Add from '@mui/icons-material/Add';
import DeleteOutline from '@mui/icons-material/DeleteOutlineOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import HowToRegOutlined from '@mui/icons-material/HowToRegOutlined';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import Spinner from '../Spinner/Spinner';
import { Card } from '../Card';
import { M3Button } from '../M3Button';
import { M3Switch } from '../M3Switch';
import { IconButton } from '../IconButton';
import { Modal } from '../Modal';
import { useTenantTopics } from '../../hooks/useTenantTopics';
import { useAgenciesData } from '../../hooks/useAgencysData';
import { httpJourneyStore } from '../../api/journeys/journeys';
import { allLinksOf, linkPath, type Journey, type JourneyLink, type JourneyTopic } from '../Journeys/journey';
import { nextId } from '../Journeys/ids';
import type { JourneyStore } from '../Journeys/journeyStore';
import { useJourneyWorkspace, type JourneyBase } from '../Journeys/useJourneyWorkspace';
import {
    isOffered,
    linksOfMail,
    prepareForSave,
    removeLink,
    saveLink,
    setTopicOffered,
    sharingWith,
    topicNames,
    type EntryPoint,
} from './registration';
import { EntryDialog, type AgencyChoice } from './EntryDialog';
import styles from './styles.module.scss';

interface Opened {
    entry: EntryPoint;
    isNew: boolean;
    base: JourneyBase;
    journeys: Journey[];
}

export const RegistrationSettings = ({ store = httpJourneyStore }: { store?: JourneyStore }) => {
    const { t } = useTranslation();
    const topicQuery = useTenantTopics(false, true, { failClosed: true });
    const topics = useMemo<JourneyTopic[] | undefined>(
        () =>
            topicQuery.data
                ?.filter((topic): topic is typeof topic & { id: number } => typeof topic.id === 'number')
                .map((topic) => ({ id: topic.id, name: topic.name })),
        [topicQuery.data],
    );
    const agencyQuery = useAgenciesData({ pageSize: 1000 });
    const agencies = useMemo<AgencyChoice[]>(
        () => (agencyQuery.data?.data ?? []).map((agency) => ({ id: Number(agency.id), name: String(agency.name) })),
        [agencyQuery.data],
    );
    const workspace = useJourneyWorkspace(store, { level: 'platform' }, topics);
    const [opened, setOpened] = useState<Opened>();
    const [removing, setRemoving] = useState<JourneyLink>();

    if (workspace.status === 'loading' || topicQuery.isPending) return <Spinner />;
    if (workspace.status !== 'ready' || topicQuery.isError || !topics) {
        return (
            <p className={styles.help} role="alert">
                {t(workspace.status === 'forbidden' ? 'registration.noAccess' : 'registration.notLoaded')}
            </p>
        );
    }

    const { journeys, base } = workspace;
    const links = linksOfMail(journeys);
    const save = async (next: Journey[], from: JourneyBase) => {
        const prepared = prepareForSave(
            next,
            from.stored.map((entry) => entry.journey),
        );
        return (await workspace.save(prepared, from)).ok;
    };
    const open = (entry: EntryPoint, isNew = false, start: Journey[] = journeys) =>
        setOpened({ entry, isNew, base, journeys: start });
    const openNewLink = () => {
        const id = nextId('link');
        open({ kind: 'link', linkId: id }, true, saveLink(journeys, { id, name: '', topicIds: [] }));
    };
    const failure = workspace.failure && (
        <div className={styles.warning} role="alert" data-testid="registration-save-failure">
            <p className={styles.noticeTitle}>{t(`journeys.saveFailure.${workspace.failure}.title`)}</p>
            <p>{t(`journeys.saveFailure.${workspace.failure}.text`)}</p>
            {workspace.failure === 'conflict' && (
                <div>
                    <M3Button
                        variant="tonal"
                        onClick={() => {
                            workspace.reload();
                            setOpened(undefined);
                        }}
                    >
                        {t('journeys.saveFailure.conflict.reload')}
                    </M3Button>
                </div>
            )}
        </div>
    );
    const questionsLabel = (entry: EntryPoint) => {
        const shared = sharingWith(journeys, entry).length;
        return shared > 0
            ? t('registration.questions.sharedShort', { count: shared })
            : t('registration.questions.ownShort');
    };

    return (
        <div className={styles.page}>
            {!opened && failure}
            <Card
                headerIcon={<HowToRegOutlined />}
                titleKey="registration.topics.title"
                variant="dialog"
                autoHeight
                dataTestId="registration-topics"
            >
                <div className={styles.cardBody}>
                    <p className={styles.help}>{t('registration.topics.intro')}</p>
                    <ul className={styles.rows}>
                        {topics.map((topic) => {
                            const entry: EntryPoint = { kind: 'topic', topicId: topic.id };
                            const offered = isOffered(journeys, topic.id);
                            return (
                                <li
                                    key={topic.id}
                                    className={styles.row}
                                    data-testid={`registration-topic-${topic.id}`}
                                >
                                    <span className={styles.rowText}>
                                        <strong>{topic.name}</strong>
                                        <span className={styles.help}>
                                            {offered ? questionsLabel(entry) : t('registration.topics.notOffered')}
                                        </span>
                                    </span>
                                    <M3Switch
                                        label={t('registration.topics.offered', { name: topic.name })}
                                        checked={offered}
                                        disabled={workspace.saving}
                                        onChange={(on) => save(setTopicOffered(journeys, topic.id, on), base)}
                                    />
                                    <IconButton
                                        icon={<EditOutlined />}
                                        size={40}
                                        ariaLabel={t('registration.topics.edit', { name: topic.name })}
                                        disabled={!offered}
                                        onClick={() => open(entry)}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </Card>

            <Card
                headerIcon={<LinkOutlined />}
                titleKey="registration.links.title"
                variant="dialog"
                autoHeight
                dataTestId="registration-links"
                footer={
                    <M3Button variant="filled" icon={<Add />} onClick={openNewLink}>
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
                            {links.map((link) => {
                                const entry: EntryPoint = { kind: 'link', linkId: link.id };
                                const details = [
                                    linkPath(link, allLinksOf(journeys)),
                                    link.agencyName ?? t('registration.link.anyAgency'),
                                    link.topicIds.length > 0
                                        ? topicNames(topics, link.topicIds).join(', ')
                                        : t('registration.link.noTopic'),
                                    questionsLabel(entry),
                                ];
                                return (
                                    <li
                                        key={link.id}
                                        className={styles.row}
                                        data-testid={`registration-link-${link.id}`}
                                    >
                                        <span className={styles.rowText}>
                                            <strong>{link.name || t('registration.link.unnamed')}</strong>
                                            {details.map((detail) => (
                                                <span key={detail} className={styles.help}>
                                                    {detail}
                                                </span>
                                            ))}
                                        </span>
                                        <IconButton
                                            icon={<EditOutlined />}
                                            size={40}
                                            ariaLabel={t('registration.links.edit', { name: link.name })}
                                            onClick={() => open(entry)}
                                        />
                                        <IconButton
                                            icon={<DeleteOutline />}
                                            size={40}
                                            ariaLabel={t('registration.links.remove', { name: link.name })}
                                            onClick={() => setRemoving(link)}
                                        />
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </Card>

            {opened && (
                <EntryDialog
                    entry={opened.entry}
                    isNew={opened.isNew}
                    journeys={opened.journeys}
                    topics={topics}
                    agencies={agencies}
                    saving={workspace.saving}
                    notice={failure}
                    onSave={async (next) => {
                        if (await save(next, opened.base)) setOpened(undefined);
                    }}
                    onClose={() => {
                        workspace.dismissFailure();
                        setOpened(undefined);
                    }}
                />
            )}
            {removing && (
                <Modal
                    titleKey="registration.links.removeTitle"
                    contentKey="registration.links.removeText"
                    contentKeyOptions={{ name: removing.name, path: linkPath(removing, allLinksOf(journeys)) }}
                    okLabelKey="registration.links.removeConfirm"
                    cancelLabelKey="registration.action.cancel"
                    onConfirm={async () => {
                        await save(removeLink(journeys, removing.id), base);
                        setRemoving(undefined);
                    }}
                    onClose={() => setRemoving(undefined)}
                />
            )}
        </div>
    );
};
