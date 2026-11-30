import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn } from 'storybook/test';
import { shippedJourneys, type Journey } from '../Journeys/journey';
import { FlowCanvas } from './FlowCanvas';
import { addBlock, addPage, pagesOf, setPageCondition } from './registrationPages';

const topics = [
    { id: 21, name: 'Alkohol' },
    { id: 24, name: 'Cannabis' },
];
const agencies = [
    { id: 4, name: 'Suchtberatung Gryffindor-Turm' },
    { id: 6, name: 'Suchtberatung Ravenclaw-Turm' },
];

const ok = (result: ReturnType<typeof addPage>) => {
    if (!result.ok) throw new Error(result.reason);
    return result.journey;
};

/** DigiSucht's registration: what brings you, the centre, a page only for relatives, the account. */
const registration = (): Journey => {
    const base = shippedJourneys(topics).find((journey) => journey.conversationType === 'AGENCY_COUNSELLING')!;
    const asked = ok(addPage(base, 'page-concern', { de: 'Ihr Beratungsanliegen' }, pagesOf(base)[0].id));
    const withReason = ok(addBlock(asked, 'page-concern', { kind: 'question' }, 'step-reason'));
    const reason = withReason.phases.departure.find((step) => step.id === 'step-reason')!;
    const withBranch = ok(addPage(withReason, 'page-relatives', { de: 'Für Angehörige' }, 'page-concern'));
    const branchQuestion = ok(addBlock(withBranch, 'page-relatives', { kind: 'question' }, 'step-relatives'));
    return ok(
        setPageCondition(branchQuestion, 'page-relatives', {
            match: 'any',
            rules: [
                {
                    kind: 'answer',
                    stepId: 'step-reason',
                    questionId: reason.questions![0].id,
                    optionIds: [reason.questions![0].options[1].id],
                },
            ],
        }),
    );
};

const Stateful = (props: { initial: Journey; onChange: (journey: Journey) => void }) => {
    const [journey, setJourney] = useState(props.initial);
    const [selected, setSelected] = useState(0);
    return (
        <FlowCanvas
            journey={journey}
            topics={topics}
            agencies={agencies}
            language="de"
            selectedPage={selected}
            onSelectPage={setSelected}
            onChange={(next) => {
                setJourney(next);
                props.onChange(next);
            }}
            onEditing={() => undefined}
        />
    );
};

const meta = {
    component: Stateful,
    args: { initial: registration(), onChange: fn() },
} satisfies Meta<typeof Stateful>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithBranch: Story = {
    play: async ({ canvas }) => {
        await expect(canvas.getByText('Für Angehörige')).toBeVisible();
        await expect(canvas.getAllByText(/Nur wenn/).length).toBeGreaterThan(0);
    },
};

export const Straight: Story = {
    args: {
        initial: shippedJourneys(topics).find((journey) => journey.conversationType === 'AGENCY_COUNSELLING')!,
    },
};

export const OpensAPage: Story = {
    play: async ({ canvas, userEvent, args }) => {
        const [open] = canvas.getAllByRole('button', { name: /Seite öffnen/ });
        await userEvent.click(open);
        await expect(document.querySelector('[data-testid="registration-page-dialog"]')).not.toBeNull();
        await expect(args.onChange).not.toHaveBeenCalled();
    },
};

export const InsertsABranch: Story = {
    play: async ({ canvas, userEvent, args }) => {
        const [insert] = canvas.getAllByRole('button', { name: /Verzweigung einfügen/ });
        await userEvent.click(insert);
        await expect(args.onChange).toHaveBeenCalled();
        await expect(document.querySelector('[data-testid="registration-condition-dialog"]')).not.toBeNull();
    },
};
