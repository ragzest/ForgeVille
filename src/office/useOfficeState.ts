import { useWorkflow } from '../store/context.ts';
import { useLiveSessions } from './liveSessions.ts';
import { selectOfficeState, type OfficeState } from './officeState.ts';
import { useProjects } from './projectsStore.ts';
import { useRepoSync } from './repoSync.ts';

/** The office as every view should see it. Must be used inside `<WorkflowProvider>`. */
export function useOfficeState(): OfficeState {
  const simulated = useWorkflow((s) => s.snapshot);
  const projects = useProjects((s) => s.projects);
  const repos = useRepoSync((s) => s.repos);
  const sessions = useLiveSessions((s) => s.feed);
  return selectOfficeState({ simulated, projects, repos, sessions });
}
