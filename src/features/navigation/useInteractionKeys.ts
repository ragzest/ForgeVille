import { useEffect } from 'react';
import { interactionStore } from '../../store/interaction.ts';
import { navigationStore } from '../../store/navigation.ts';
import { isKeyCaptureTarget } from '../../world/player/input.ts';
import { isGameId } from '../../games/catalog.ts';
import { escapeClosesPanel } from './escape.ts';

/**
 * E opens the focused object's panel; Escape closes the open panel, but only
 * once pointer lock has been released (the first Escape just unlocks). V
 * switches between first person and the shoulder camera while walking.
 */
export function useInteractionKeys(): void {
  useEffect(() => {
    let lastUnlock = Number.NEGATIVE_INFINITY;
    const onLockChange = () => {
      if (!document.pointerLockElement) lastUnlock = performance.now();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const store = interactionStore.getState();
      if (e.code === 'KeyE') {
        // A mini-game keeps the keyboard; E must not reopen and reset it.
        if (isKeyCaptureTarget(document.activeElement) || !store.focused || isGameId(store.open?.id ?? '')) return;
        store.activate(store.focused);
      } else if (e.code === 'KeyV') {
        const nav = navigationStore.getState();
        if (isKeyCaptureTarget(document.activeElement) || nav.view !== 'walk' || isGameId(store.open?.id ?? '')) return;
        nav.setThirdPerson(!nav.thirdPerson);
      } else if (e.code === 'Escape') {
        const locked = document.pointerLockElement !== null;
        if (store.open && escapeClosesPanel({ locked, msSinceUnlock: performance.now() - lastUnlock })) store.close();
      }
    };
    document.addEventListener('pointerlockchange', onLockChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerlockchange', onLockChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
