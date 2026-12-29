/**
 * Which Rocketbox people and motion clips the office uses. `code` is the
 * texture prefix inside each avatar folder; `body` picks the clip set.
 */
export const PEOPLE = [
  { id: 'm-shirt', folder: 'Adults/Male_Adult_08', code: 'm014', body: 'm' },
  { id: 'f-navy', folder: 'Professions/Business_Female_01', code: 'f014', body: 'f' },
  { id: 'm-denim', folder: 'Adults/Male_Adult_12', code: 'm007', body: 'm' },
  { id: 'f-pink', folder: 'Adults/Female_Adult_01', code: 'f001', body: 'f' },
  { id: 'm-sweater', folder: 'Adults/Male_Adult_02', code: 'm003', body: 'm' },
  { id: 'f-blouse', folder: 'Adults/Female_Adult_05', code: 'f005', body: 'f' },
  { id: 'm-white', folder: 'Professions/Business_Male_06', code: 'm025', body: 'm' },
  { id: 'f-jacket', folder: 'Professions/Business_Female_02', code: 'f015', body: 'f' },
  { id: 'm-tee', folder: 'Adults/Male_Adult_16', code: 'm019', body: 'm' },
  { id: 'f-blazer', folder: 'Adults/Female_Adult_14', code: 'f017', body: 'f' },
];

/**
 * Clip name in the game, the Rocketbox file (without the m_/f_ prefix), and an
 * optional window in seconds. Walks come from the `xy` export and are pinned in place.
 */
export const CLIPS = [
  { name: 'sit-work', file: 'sit_table_idle_neutral_01', to: 20 },
  { name: 'sit-think', file: 'sit_table_gestic_thoughtful' },
  { name: 'sit-stuck', file: 'sit_table_idle_scratch_head' },
  { name: 'sit-relaxed', file: 'sit_chair_idle_relaxed_01', to: 20 },
  { name: 'stand', file: 'idle_neutral_01', to: 15 },
  { name: 'walk', file: 'walk_neutral_01', variant: 'xy', inPlace: true },
  { name: 'talk', file: 'gestic_talk_neutral_01', to: 10 },
  { name: 'phone', file: 'cell_phone_textmessage', to: 15 },
  { name: 'drink', file: 'drink_drinking', to: 12 },
  { name: 'stretch', file: 'idle_stretch_arms_01' },
  { name: 'cheer', file: 'cheer_01', to: 6 },
];
