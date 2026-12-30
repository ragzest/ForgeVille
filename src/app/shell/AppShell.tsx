import { useCallback, useEffect, useRef, useState } from 'react';
import { bootShell, type BootResult, type ShellStatus } from './boot.ts';
import { browserEnvironment, type ShellEnvironment } from './environment.ts';
import { PreferencesContext, type ShellPreferences } from './preferences.ts';
import { watchShips } from '../../features/board/score.ts';
import { InteractionPanel } from '../../features/navigation/InteractionPanel.tsx';
import { openHiringDesk } from '../../features/agents/hiring.ts';
import { PROJECTS_TARGET } from '../../features/projects/projectsText.ts';
import { useProjects } from '../../office/projectsStore.ts';
import { ScenarioNotice } from '../../features/scenario/ScenarioNotice.tsx';
import { ScenarioSwitcher } from '../../features/scenario/ScenarioSwitcher.tsx';
import type { ScenarioId } from '../../domain/index.ts';
import { interactionStore } from '../../store/interaction.ts';
import { navigationStore, useNavigation } from '../../store/navigation.ts';
import { useWorkflow, useWorkflowStore } from '../../store/context.ts';
import { readScenarioQuery } from '../scenarioQuery.ts';
import { switchScenario } from '../switchScenario.ts';
import { themeCssVars } from '../../ui/themes.ts';
import { useBuildingSync } from '../../features/building/useBuildingSync.ts';
import { useOfficeState } from '../../office/useOfficeState.ts';
import { projectOnFloor } from '../../office/officeState.ts';
import { useBuilding, floorAudience, floorBadge, floorById, floorTitle, occupantOf } from '../../world/building.ts';
import { skyPhase } from '../../world/dayCycle.ts';
import { ErrorView, FallbackView, LoadingView, OfficeView } from './ShellViews.tsx';

interface AppShellProps {
  environment?: ShellEnvironment;
}

/** `crashed` is the 2D view offered after the 3D office failed; it shares the no-WebGL path. */
type ShellState = { status: 'loading' } | BootResult | { status: 'no-webgl'; reason: 'crashed' };

export function AppShell({ environment }: AppShellProps) {
  const [env] = useState<ShellEnvironment>(() => environment ?? browserEnvironment());
  const [preferences, setPreferences] = useState<ShellPreferences>(() => ({ reducedMotion: env.prefersReducedMotion() }));
  // Follow the OS setting if it changes while the office is open.
  useEffect(() => env.watchReducedMotion?.((reducedMotion) => {
    setPreferences({ reducedMotion });
  }), [env]);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<ShellState>({ status: 'loading' });
  const [officeMounted, setOfficeMounted] = useState(false);
  const [unknownScenario, setUnknownScenario] = useState(() => readScenarioQuery(env.search).unknown);

  // The query string as last written, so a switch keeps the other parameters.
  const search = useRef(env.search);
  const workflow = useWorkflowStore();
  // One floor per project when the user has their own projects.
  useBuildingSync();
  // The Kanban board game scores merges wherever they happen.
  useEffect(() => watchShips(workflow), [workflow]);
  const changeScenario = useCallback(
    (id: ScenarioId) => {
      setUnknownScenario(null);
      switchScenario(id, {
        workflow,
        interaction: interactionStore,
        navigation: navigationStore,
        url: {
          read: () => search.current,
          write: (next) => {
            search.current = next;
            env.replaceSearch?.(next);
          },
        },
      });
    },
    [workflow, env],
  );

  // Boot after the loading state has painted.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setState(bootShell(env, attempt));
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [env, attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setOfficeMounted(false);
    setAttempt((n) => n + 1);
  };

  const useTwoD = () => {
    setOfficeMounted(false);
    setState({ status: 'no-webgl', reason: 'crashed' });
  };

  const markOfficeReady = useCallback(() => {
    setOfficeMounted(true);
  }, []);
  const failOffice = useCallback((message: string) => {
    setState({ status: 'error', message });
  }, []);

  // The page chrome takes the current floor's accent.
  useBuilding();
  const floor = floorById(useNavigation((s) => s.floor));
  const office = useOfficeState();
  const simulatedOccupant = useWorkflow((s) => occupantOf(s.snapshot, floor.id)?.name ?? null);
  const occupant = office.mode === 'live' ? (floor.kind === 'project' ? (projectOnFloor(office, floor.level)?.name ?? null) : null) : simulatedOccupant;
  // Once the user has projects, the header says what is real.
  const liveProjects = useProjects((s) => s.projects.length);
  // With "Follow the clock" on, the page says which part of the day the sky shows.
  const followClock = useNavigation((s) => s.followClock);
  const phase = useWorkflow((s) => skyPhase(s.snapshot.clock.now));

  // Ready only once the canvas has mounted.
  const status: ShellStatus = state.status === 'ready' && !officeMounted ? 'loading' : state.status;

  return (
    <PreferencesContext.Provider value={preferences}>
      <div
        className="shell"
        data-shell-status={status}
        data-reduced-motion={preferences.reducedMotion}
        data-floor={floor.id}
        data-sky={followClock ? phase : floor.theme.mood}
        style={themeCssVars(floor.theme)}
      >
        <header className="shell-header">
          <h1>
            <span className="brand-mark" aria-hidden="true">
              ✻
            </span>
            ForgeVille
          </h1>
          <p className="floor-chip" aria-label={`You are on ${floorTitle(floor)}`}>
            <span className="floor-chip-level">{floorBadge(floor)}</span>
            {floor.theme.name}
            <span className="floor-chip-occupant">{occupant ? `${occupant} team` : (floorAudience(floor) ?? 'Vacant')}</span>
          </p>
          <button
            type="button"
            className="btn projects-button"
            onClick={() => {
              interactionStore.getState().activate(PROJECTS_TARGET);
            }}
          >
            Projects
          </button>
          <button type="button" className="btn projects-button" onClick={openHiringDesk}>
            Hiring
          </button>
          <ScenarioSwitcher onSwitch={changeScenario} />
          <p className="shell-tag">
            {liveProjects > 0 ? (
              <>
                <span className="live-tag">Live</span> {liveProjects === 1 ? '1 project' : `${String(liveProjects)} projects`} from GitHub, one floor each.
              </>
            ) : (
              <>
                <span className="sim-tag">Simulated</span> Nothing here runs real agents.
              </>
            )}
          </p>
        </header>
        {unknownScenario !== null && (
          <ScenarioNotice
            unknown={unknownScenario}
            onDismiss={() => {
              setUnknownScenario(null);
            }}
          />
        )}
        <main className="shell-main" aria-busy={status === 'loading'}>
          {state.status === 'loading' && <LoadingView />}
          {state.status === 'error' && <ErrorView message={state.message} onRetry={retry} onUseTwoD={useTwoD} />}
          {state.status === 'no-webgl' && (
            <FallbackView reason={'reason' in state ? state.reason : 'no-webgl'} onRetry={retry} />
          )}
          {state.status === 'ready' && (
            <OfficeView
              mounted={officeMounted}
              reducedMotion={preferences.reducedMotion}
              onReady={markOfficeReady}
              onError={failOffice}
            />
          )}
        </main>
        {/* Object panels. Empty, with nothing focusable, until one opens. */}
        <div id="overlay-root" className="shell-overlays" data-testid="overlay-root">
          {((state.status === 'ready' && officeMounted) || state.status === 'no-webgl') && <InteractionPanel />}
        </div>
      </div>
    </PreferencesContext.Provider>
  );
}
