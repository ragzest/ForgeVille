import { useEffect, useState } from 'react';
import { agentsRunnerStore, startAgentsRunner } from '../office/agentsRunner.ts';
import { liveSessionsStore, startLiveSessions } from '../office/liveSessions.ts';
import { repoSyncStore, startRepoSync } from '../office/repoSync.ts';
import { createMockWorkflowService } from '../services/mock/index.ts';
import { WorkflowProvider } from '../store/WorkflowProvider.tsx';
import { createWorkflowStore, type WorkflowStore } from '../store/workflowStore.ts';
import { readScenarioQuery } from './scenarioQuery.ts';
import { AppShell } from './shell/AppShell.tsx';
import type { ShellEnvironment } from './shell/environment.ts';
import './shell/shell.css';

interface AppProps {
  environment?: ShellEnvironment;
  store?: WorkflowStore;
}

export function App({ environment, store }: AppProps) {
  // Start on the scenario named in `?scenario=`, or the default when it is absent or unknown.
  const [workflow] = useState(
    () =>
      store ??
      createWorkflowStore(
        createMockWorkflowService(readScenarioQuery(environment?.search ?? window.location.search).id),
      ),
  );
  // Keeps connected GitHub repositories in sync while the app is open.
  useEffect(() => startRepoSync(repoSyncStore), []);
  // Reads the owner's real coding sessions from the local helper, once paired.
  useEffect(() => startLiveSessions(liveSessionsStore), []);
  // Follows the agents you hired, once the agent runner is paired.
  useEffect(() => startAgentsRunner(agentsRunnerStore), []);
  return (
    <WorkflowProvider store={workflow}>
      {environment ? <AppShell environment={environment} /> : <AppShell />}
    </WorkflowProvider>
  );
}
