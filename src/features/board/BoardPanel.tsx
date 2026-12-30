import { useEffect, useState, type CSSProperties, type DragEvent } from 'react';
import type { OfficeColumn } from '../../office/officeState.ts';
import { useOfficeState } from '../../office/useOfficeState.ts';
import { useInteraction } from '../../store/interaction.ts';
import { useNavigation } from '../../store/navigation.ts';
import { floorById } from '../../world/building.ts';
import { OFFICE_EMPTY_COPY, PRIORITY_WORDS, assigneeLine, boardForLevel, cardStatus, progress, taskColumnFor } from '../../world/board/officeBoard.ts';
import { OFFICE_INK, OFFICE_PAPER, PRIORITY_MAGNET, PR_TAG, avatarColor, initials } from '../../world/board/whiteboard.ts';
import { AgentTasks } from '../agents/AgentTasks.tsx';
import { CardDetail } from './CardDetail.tsx';
import { useBoardGame } from './score.ts';
import { TaskDetail } from './TaskDetail.tsx';
import { usePlayMove } from './usePlayMove.ts';

const DRAG_TYPE = 'application/x-forgeville-task';
const CONFETTI = 18;

/**
 * The whiteboard, readable and playable: every column and card from the same
 * `floorBoard` view model the wall paints. Drag a note to another column to
 * try the move; the workflow decides, and the board scores the play. Selecting
 * a card shows its detail and the moves the domain allows, for keyboard play.
 */
export function BoardPanel({ title }: { title: string }) {
  const office = useOfficeState();
  const floorId = useNavigation((s) => s.floor);
  const selectedTaskId = useNavigation((s) => s.selectedTaskId);
  const selectTask = useNavigation((s) => s.selectTask);
  const close = useInteraction((s) => s.close);
  const playMove = usePlayMove();
  const score = useBoardGame((s) => s.score);
  const streak = useBoardGame((s) => s.streak);
  const last = useBoardGame((s) => s.last);
  const cheered = useBoardGame((s) => s.celebrated);
  const celebrate = useBoardGame((s) => s.celebrate);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<OfficeColumn | null>(null);
  const [shake, setShake] = useState<{ column: OfficeColumn; id: number } | null>(null);
  const floor = floorById(floorId);
  // A vacant floor shows the first project's board, and the heading says whose it is.
  const board = boardForLevel(office, floor.level, floor.theme.name, true);
  const selected = board.columns.flatMap((c) => c.cards).find((c) => c.id === selectedTaskId) ?? null;
  const done = progress(board);
  const editable = board.editable;

  // Confetti for a ship, cleared after it falls so the DOM stays small.
  const cheer = last?.shipped && last.id !== cheered ? last.id : null;
  useEffect(() => {
    if (cheer === null) return;
    const timer = window.setTimeout(() => {
      celebrate(cheer);
    }, 1600);
    return () => {
      window.clearTimeout(timer);
    };
  }, [cheer, celebrate]);

  const drop = (column: OfficeColumn) => (event: DragEvent) => {
    event.preventDefault();
    const taskId = event.dataTransfer.getData(DRAG_TYPE) || dragging;
    setOver(null);
    setDragging(null);
    if (!taskId) return;
    const result = playMove(taskId, taskColumnFor(column));
    if (result && !result.ok) setShake({ column, id: Date.now() });
  };

  return (
    <section className="panel board-panel" role="dialog" aria-modal="false" aria-labelledby="interaction-panel-title">
      <header className="panel-header">
        <h2 id="interaction-panel-title">{title}</h2>
        <button type="button" className="panel-close" onClick={close} aria-label="Close panel">
          ×
        </button>
      </header>
      <p className="panel-note">
        {board.heading}.{' '}
        {editable
          ? 'Simulated tasks; drag a note to another column, or pick one for details.'
          : board.project
            ? 'Live from GitHub and read-only; pick a card for details and links.'
            : 'No project works on this floor yet.'}{' '}
        Press <kbd>Esc</kbd> to close.
      </p>

      <div className="board-scorebar" aria-label={editable ? 'Sprint score' : 'Board status'}>
        {editable && (
          <>
            <span className="board-score">
              <span className="board-score-label">Score</span> <strong data-testid="board-score">{score}</strong>
            </span>
            <span className={streak > 1 ? 'board-streak is-hot' : 'board-streak'}>Streak ×{streak}</span>
          </>
        )}
        <span className={`board-sync is-${board.syncTone}`} data-testid="board-sync">
          {board.syncLabel}
        </span>
        <span className="board-progress">
          <span className="board-progress-label">{done.label}</span>
          <span className="board-progress-track" aria-hidden="true">
            <span className="board-progress-fill" style={{ width: `${String(Math.round(done.ratio * 100))}%` }} />
          </span>
        </span>
        {editable && last && (
          <span key={last.id} className={last.ok ? 'board-toast' : 'board-toast is-refused'} aria-live="polite">
            {last.ok ? `${last.points > 0 ? `+${String(last.points)} · ` : ''}${last.text}` : `Not moved: ${last.text}`}
          </span>
        )}
      </div>

      <div className="board-surface">
        {cheer !== null && (
          <div className="board-confetti" aria-hidden="true" key={cheer}>
            {Array.from({ length: CONFETTI }, (_, i) => (
              <span key={i} style={{ '--i': i } as CSSProperties} />
            ))}
          </div>
        )}
        <div className="board-columns">
          {board.columns.map((col) => {
            const headingId = `board-col-${col.column}`;
            const count = col.cards.length + (col.column === 'done' ? board.hiddenDone : 0);
            const classes = ['board-column'];
            if (over === col.column) classes.push('is-drop-target');
            if (shake?.column === col.column) classes.push('is-refused');
            return (
              <section
                key={shake?.column === col.column ? `${col.column}-${String(shake.id)}` : col.column}
                className={classes.join(' ')}
                aria-labelledby={headingId}
                style={{ '--ink': OFFICE_INK[col.column], '--note': OFFICE_PAPER[col.column] } as CSSProperties}
                onDragOver={(e) => {
                  if (!dragging || !editable) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (over !== col.column) setOver(col.column);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
                }}
                onDrop={drop(col.column)}
              >
                <h3 id={headingId} className="board-chip">
                  {col.label} <span className="board-count">· {count}</span>
                </h3>
                {col.cards.length === 0 ? (
                  <p className="board-empty">{OFFICE_EMPTY_COPY[col.column]}</p>
                ) : (
                  <ul className="board-cards">
                    {col.cards.map((card) => {
                      const magnet = card.priority ? PRIORITY_MAGNET[card.priority] : null;
                      const pr = card.pullRequest;
                      const who = card.assignees[0]?.name ?? 'Unassigned';
                      return (
                        <li key={card.id}>
                          <button
                            type="button"
                            className={dragging === card.id ? 'board-note is-dragging' : 'board-note'}
                            aria-pressed={selectedTaskId === card.id}
                            draggable={editable}
                            onDragStart={(e) => {
                              if (!editable) return;
                              e.dataTransfer.setData(DRAG_TYPE, card.id);
                              e.dataTransfer.effectAllowed = 'move';
                              setDragging(card.id);
                            }}
                            onDragEnd={() => {
                              setDragging(null);
                              setOver(null);
                            }}
                            onClick={() => {
                              selectTask(selectedTaskId === card.id ? null : card.id);
                            }}
                          >
                            {magnet && <span className="board-magnet" style={{ '--magnet': magnet } as CSSProperties} aria-hidden="true" />}
                            <span className="board-note-key">
                              {card.key}
                              {pr && card.kind !== 'pull-request' && (
                                <span className="board-pr-tag" style={{ background: PR_TAG[pr.state].color }}>
                                  PR #{pr.number}
                                </span>
                              )}
                            </span>
                            <span className="board-note-title">{card.title}</span>
                            <span className="board-note-meta board-note-who">
                              <span className="board-avatar" style={{ background: avatarColor(who) }} aria-hidden="true">
                                {initials(who)}
                              </span>
                              {assigneeLine(card)}
                            </span>
                            <span className="board-note-meta">
                              {card.priority && (
                                <>
                                  <span className={`board-priority board-priority--${card.priority}`}>{PRIORITY_WORDS[card.priority]}</span> ·{' '}
                                </>
                              )}
                              {cardStatus(card)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
        <div className="board-tray" aria-hidden="true">
          <span className="board-marker" style={{ '--cap': '#1c1c22' } as CSSProperties} />
          <span className="board-marker" style={{ '--cap': '#1f5fa8' } as CSSProperties} />
          <span className="board-marker" style={{ '--cap': '#c22f2f' } as CSSProperties} />
          <span className="board-eraser" />
        </div>
      </div>

      {office.mode === 'live' && board.project?.repo && <AgentTasks project={board.project} />}

      {selected &&
        (selected.source === 'simulated' ? (
          <TaskDetail key={selected.id} taskId={selected.id} />
        ) : (
          <CardDetail key={selected.id} card={selected} project={board.project?.name ?? ''} />
        ))}
    </section>
  );
}
