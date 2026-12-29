import { interactionStore } from '../../store/interaction.ts';
import { openBoard } from '../board/openBoard.ts';
import { openQa } from '../qa/openQa.ts';
import { openMissionControl } from '../mission-control/missionControl.ts';
import { useNavigation, type OfficeView } from '../../store/navigation.ts';
import { floorBadge, floorById, floorTitle, useBuilding } from '../../world/building.ts';
import { TRAVEL_ZONES, zoneById } from '../../world/layout.ts';
import { QualityMenu } from '../quality/QualityMenu.tsx';

interface Props {
  /** Whether the 3D office can run. Without WebGL only the 2D view is offered. */
  webgl: boolean;
}

const VIEWS: readonly { view: OfficeView; label: string }[] = [
  { view: 'walk', label: 'Walk' },
  { view: 'overview', label: 'Overview' },
  { view: '2d', label: '2D view' },
];

/**
 * View switch and zone jumps. Plain buttons, so keyboard users can reach every
 * control without pointer lock. Wraps onto several lines on narrow screens.
 */
export function NavigationToolbar({ webgl }: Props) {
  const view = useNavigation((s) => s.view);
  const selectedZone = useNavigation((s) => s.selectedZone);
  const setView = useNavigation((s) => s.setView);
  const travelTo = useNavigation((s) => s.travelTo);
  const selectZone = useNavigation((s) => s.selectZone);
  const floor = useNavigation((s) => s.floor);
  const rideTo = useNavigation((s) => s.rideTo);
  const followClock = useNavigation((s) => s.followClock);
  const setFollowClock = useNavigation((s) => s.setFollowClock);
  const thirdPerson = useNavigation((s) => s.thirdPerson);
  const setThirdPerson = useNavigation((s) => s.setThirdPerson);
  const building = useBuilding();

  return (
    <nav className="nav-toolbar" aria-label="Office navigation">
      {webgl && (
        <div className="nav-group" role="group" aria-label="View">
          {VIEWS.map(({ view: v, label }) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => { setView(v); }}>
              {label}
            </button>
          ))}
        </div>
      )}
      {/* Office zones exist on project floors only; the 2D lists always show the team's floor. */}
      {(floorById(floor).kind === 'project' || !webgl || view === '2d') && (
      <div className="nav-group" role="group" aria-label={webgl && view !== '2d' ? 'Go to zone' : 'Select zone'}>
        {TRAVEL_ZONES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={selectedZone === id}
            // In 3D the button walks you there; in the 2D view it highlights the zone.
            onClick={() => {
              if (webgl && view !== '2d') travelTo(id);
              else {
                selectZone(id);
                // In 2D, choosing the board opens it, like walking up to the whiteboard.
                if (id === 'board') openBoard();
                if (id === 'qa') openQa();
                if (id === 'status') openMissionControl();
              }
            }}
          >
            {zoneById(id).label}
          </button>
        ))}
      </div>
      )}
      {/* Floors and settings stay together at the right end, even when the toolbar wraps. */}
      <div className="nav-cluster">
        {webgl && view === 'walk' && (
          <div className="nav-group" role="group" aria-label="Camera">
            <button
              type="button"
              aria-pressed={thirdPerson}
              title="Walk with the camera over your shoulder (V)"
              onClick={() => {
                setThirdPerson(!thirdPerson);
              }}
            >
              Third person
            </button>
          </div>
        )}
      <div className="nav-group nav-floors" role="group" aria-label="Floor">
        {building.map((f) => (
          <button
            key={f.id}
            type="button"
            className="floor-button"
            aria-pressed={floor === f.id}
            aria-label={floorTitle(f)}
            title={floorTitle(f)}
            style={{ '--floor-accent': f.theme.accent } as React.CSSProperties}
            onClick={() => {
              if (floor === f.id) return;
              // A panel from the old floor makes no sense on the new one.
              interactionStore.getState().close();
              rideTo(f.id);
            }}
          >
            <span className="floor-button-level">{floorBadge(f)}</span>
            <span className="floor-button-name">{f.theme.name}</span>
          </button>
        ))}
      </div>
      {webgl && (
        <div className="nav-group" role="group" aria-label="Light">
          <button
            type="button"
            aria-pressed={followClock}
            title="Let the sky follow the scenario clock instead of each floor's own mood"
            onClick={() => {
              setFollowClock(!followClock);
            }}
          >
            Follow the clock
          </button>
        </div>
      )}
      {webgl && (
        <div className="nav-group" role="group" aria-label="Settings">
          <QualityMenu />
        </div>
      )}
      </div>
    </nav>
  );
}
