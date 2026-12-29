import { createContext, useContext } from 'react';
import { TIER_RULES, type QualityTier, type TierRules } from './quality.ts';

export interface SceneQuality {
  readonly tier: QualityTier;
  readonly rules: TierRules;
}

/** The tier the canvas is drawing at. Defaults to Medium, today's look. */
export const QualityContext = createContext<SceneQuality>({ tier: 'medium', rules: TIER_RULES.medium });

export function useSceneQuality(): SceneQuality {
  return useContext(QualityContext);
}
