import { useMemo } from 'react';
import type { TFunction } from 'i18next';
import { useTenantTopics } from '../../hooks/useTenantTopics';
import { useAgenciesData } from '../../hooks/useAgencysData';
import { httpJourneyStore } from '../../api/journeys/journeys';
import type { Journey, JourneyTopic } from '../Journeys/journey';
import type { JourneyStore } from '../Journeys/journeyStore';
import { useJourneyWorkspace, type JourneyBase } from '../Journeys/useJourneyWorkspace';
import { prepareForSave } from './registration';

export interface AgencyChoice {
    id: number;
    name: string;
}

export const processLabel = (process: Journey, t: TFunction) =>
    process.name || t('registration.process.unnamed', { number: process.number });

export const useRegistration = (store: JourneyStore = httpJourneyStore) => {
    const topicQuery = useTenantTopics(false, true, { failClosed: true });
    const topics = useMemo<JourneyTopic[] | undefined>(
        () =>
            topicQuery.data
                ?.filter((topic): topic is typeof topic & { id: number } => typeof topic.id === 'number')
                .map((topic) => ({ id: topic.id, name: topic.name, active: topic.status !== 'INACTIVE' })),
        [topicQuery.data],
    );
    const agencyQuery = useAgenciesData({ pageSize: 1000 });
    const agencies = useMemo<AgencyChoice[]>(
        () => (agencyQuery.data?.data ?? []).map((agency) => ({ id: Number(agency.id), name: String(agency.name) })),
        [agencyQuery.data],
    );
    const workspace = useJourneyWorkspace(store, { level: 'platform' }, topics);

    const save = async (next: Journey[], base: JourneyBase) => {
        const prepared = prepareForSave(
            next,
            base.stored.map((entry) => entry.journey),
        );
        return workspace.save(prepared, base);
    };

    let status: 'loading' | 'failed' | 'forbidden' | 'ready' = 'ready';
    if (workspace.status === 'loading' || topicQuery.isPending) status = 'loading';
    else if (workspace.status === 'forbidden') status = 'forbidden';
    else if (workspace.status === 'error' || topicQuery.isError || !topics) status = 'failed';

    return { status, topics: topics ?? [], agencies, workspace, save };
};
