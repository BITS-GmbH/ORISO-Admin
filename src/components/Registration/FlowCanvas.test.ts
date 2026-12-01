import { describe, expect, it } from 'vite-plus/test';
import { flowEdges } from './FlowCanvas';

const page = (id: string, branch = false) => ({
    id,
    title: {},
    stepIds: [],
    ...(branch ? { when: { match: 'all' as const, rules: [] } } : {}),
});

describe('flow edges', () => {
    it('goes straight on along the main pages', () => {
        expect(flowEdges([page('a'), page('b')])).toEqual([{ from: 'a', to: 'b', kind: 'next', label: undefined }]);
    });

    it('hangs a branch off the page before and rejoins at the page after', () => {
        expect(flowEdges([page('a'), page('x', true), page('b')])).toEqual([
            { from: 'a', to: 'b', kind: 'next', label: 'otherwise' },
            { from: 'a', to: 'x', kind: 'branch' },
            { from: 'x', to: 'b', kind: 'rejoin' },
        ]);
    });
});
