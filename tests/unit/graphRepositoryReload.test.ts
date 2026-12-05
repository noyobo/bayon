import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import {
  DEMO_BEHIND_REPO_PATH,
  DEMO_EMPTY_REPO_PATH,
  demoFetchDelay,
  demoHistory,
  demoRecents,
  demoRepoAt,
} from '../../apps/desktop/src/core/demo';
import { ipc, type OpOutcome } from '../../apps/desktop/src/core/ipc';
import { useGraph } from '../../apps/desktop/src/features/graph/store';
import { fetchOperation } from '../../apps/desktop/src/features/repository/operations';
import { useRepo } from '../../apps/desktop/src/features/repository/store';

const originalGraph = useGraph.getState();
const originalRepo = useRepo.getState();
const startingPath = DEMO_BEHIND_REPO_PATH;
const destinationPath = DEMO_EMPTY_REPO_PATH;
const historyCalls: string[] = [];
const spies: Array<{ mockRestore(): void }> = [];

function mockHistory() {
  spies.push(
    spyOn(ipc, 'history').mockImplementation(async (path, query) => {
      historyCalls.push(path);
      return demoHistory(query, path);
    }),
    spyOn(ipc, 'historyCount').mockResolvedValue(0),
  );
}

afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  historyCalls.length = 0;
  useGraph.setState(originalGraph);
  useRepo.setState(originalRepo);
});

describe('repository graph reload', () => {
  it('keeps the current graph when Fetch finishes for a different repository', async () => {
    mockHistory();
    let finishFetch!: (outcome: OpOutcome) => void;
    const pendingFetch = new Promise<OpOutcome>((resolve) => {
      finishFetch = resolve;
    });
    spies.push(spyOn(ipc, 'fetch').mockReturnValue(pendingFetch));
    useRepo.setState({ repo: demoRepoAt(startingPath), refresh: async () => {} });
    await useGraph.getState().open(startingPath);

    const fetching = fetchOperation({
      path: startingPath,
      branches: [],
      remotes: [],
      source: 'toolbar',
    });
    try {
      useRepo.setState({ repo: demoRepoAt(destinationPath) });
      await useGraph.getState().open(destinationPath);
    } finally {
      finishFetch({ status: 'ok', message: 'Fetched' });
      await fetching;
    }

    expect(historyCalls).toEqual([startingPath, destinationPath]);
    expect(useGraph.getState().lastPath).toBe(destinationPath);
    expect(useGraph.getState().rows).toEqual([]);

    await useGraph.getState().reload(destinationPath);
    expect(historyCalls).toEqual([startingPath, destinationPath, destinationPath]);
  });

  it('ignores old refreshes after the active repository changes before its graph opens', async () => {
    mockHistory();
    useRepo.setState({ repo: demoRepoAt(startingPath) });
    await useGraph.getState().open(startingPath);
    useRepo.setState({ repo: demoRepoAt(destinationPath) });

    await useGraph.getState().reload(startingPath);

    expect(historyCalls).toEqual([startingPath]);
  });

  it('provides a slow fetch and a visually distinct destination in the demo', () => {
    expect(demoRecents.map((repo) => repo.path)).toContain(startingPath);
    expect(demoRecents.map((repo) => repo.path)).toContain(destinationPath);
    expect(demoFetchDelay(startingPath)).toBeGreaterThanOrEqual(5000);
    expect(demoFetchDelay(destinationPath)).toBe(400);
    expect(demoHistory({ skip: 0, limit: 1, refs: [] }, startingPath).commits).toHaveLength(1);
    expect(demoHistory({ skip: 0, limit: 1, refs: [] }, destinationPath).commits).toHaveLength(0);
  });
});
