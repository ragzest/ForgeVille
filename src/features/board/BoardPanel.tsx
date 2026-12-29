import { useEffect, useState, type CSSProperties, type DragEvent } from 'react';
import type { TaskColumn } from '../../domain/index.ts';
import { useInteraction } from '../../store/interaction.ts';
import { useNavigation } from '../../store/navigation.ts';
import { useWorkflow } from '../../store/context.ts';
import { EMPTY_COLUMN_COPY, PRIORITY_LABELS, floorBoard } from '../../world/screens/board.ts';
import { MARKER_INK, NOTE_PAPER, PRIORITY_MAGNET, avatarColor, initials, sprintProgress } from '../../world/board/whiteboard.ts';
import { boardFloor } from './openBoard.ts';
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
  const snapshot = useWorkflow((s) => s.snapshot);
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
  const [over, setOver] = useState<TaskColumn | null>(null);
  const [shake, setShake] = useState<{ column: TaskColumn; id: number } | null>(null);
  const board = floorBoard(snapshot, boardFloor(snapshot, floorId));
  const selected = snapshot.tasks.find((t) => t.id === selectedTaskId) ?? null;
  const progress = sprintProgress(board.columns);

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

  const drop = (column: TaskColumn) => (event: DragEvent) => {
    event.preventDefault();
    const taskId = event.dataTransfer.getData(DRAG_TYPE) || dragging;
    setOver(null);
    setDragging(null);
    if (!taskId) return;
    const result = playMove(taskId, column);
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
        {board.heading}. Simulated tasks; drag a note to another column, or pick one for details. Press <kbd>Esc</kbd> to close.
      </p>

      <div className="board-scorebar" aria-label="Sprint score">
        <span className="board-score">
          <span className="board-score-label">Score</span> <strong data-testid="board-score">{score}</strong>
        </span>
        <span className={streak > 1 ? 'board-streak is-hot' : 'board-streak'}>Streak ×{streak}</span>
        <span className="board-progress">
          <span className="board-progress-label">{progress.label}</span>
          <span className="board-progress-track" aria-hidden="true">
            <span className="board-progress-fill" style={{ width: `${String(Math.round(progress.ratio * 100))}%` }} />
          </span>
        </span>
        {last && (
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
            const classes = ['board-column'];
            if (over === col.column) classes.push('is-drop-target');
            if (shake?.column === col.column) classes.push('is-refused');
            return (
              <section
                key={shake?.column === col.column ? `${col.column}-${String(shake.id)}` : col.column}
                className={classes.join(' ')}
                aria-labelledby={headingId}
                style={{ '--ink': MARKER_INK[col.column], '--note': NOTE_PAPER[col.column] } as CSSProperties}
                onDragOver={(e) => {
                  if (!dragging) return;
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
                  {col.label} <span className="board-count">· {col.cards.length}</span>
                </h3>
                {col.cards.length === 0 ? (
                  <p className="board-empty">{EMPTY_COLUMN_COPY[col.column]}</p>
                ) : (
                  <ul className="board-cards">
                    {col.cards.map((card) => {
                      const magnet = PRIORITY_MAGNET[card.priority];
                      return (
                        <li key={card.taskId}>
                          <button
                            type="button"
                            className={dragging === card.taskId ? 'board-note is-dragging' : 'board-note'}
                            aria-pressed={selectedTaskId === card.taskId}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData(DRAG_TYPE, card.taskId);
                              e.dataTransfer.effectAllowed = 'move';
                              setDragging(card.taskId);
                            }}
                            onDragEnd={() => {
                              setDragging(null);
                              setOver(null);
                            }}
                            onClick={() => {
                              selectTask(selectedTaskId === card.taskId ? null : card.taskId);
                            }}
                          >
                            {magnet && <span className="board-magnet" style={{ '--magnet': magnet } as CSSProperties} aria-hidden="true" />}
                            <span className="board-note-key">{card.issueKey}</span>
                            <span className="board-note-title">{card.title}</span>
                            <span className="board-note-meta board-note-who">
                              <span className="board-avatar" style={{ background: avatarColor(card.assignee) }} aria-hidden="true">
                                {initials(card.assignee)}
                              </span>
                              {card.assignee}
                            </span>
                            <span className="board-note-meta">
                              <span className={`board-priority board-priority--${card.priority}`}>{PRIORITY_LABELS[card.priority]}</span> ·{' '}
                              {card.status}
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

      {selected && <TaskDetail key={selected.id} taskId={selected.id} />}
    </section>
  );
}
