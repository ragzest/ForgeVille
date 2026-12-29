/**
 * Which Rocketbox people and motion clips the office uses. `code` is the
 * texture prefix inside each avatar folder; `body` picks the clip set.
 *
 * `recolor` repaints dated garments in colours that suit the walnut and
 * charcoal office. Each rule names a garment by UV points on its texture
 * islands (`at`, 0..1 from the top left of the body texture; `all` widens it to
 * every island), the new colour (`to`), how much of the old light and dark to
 * keep (`contrast`), and how far from the garment's own colour a pixel may be
 * (`tol`; 9 takes the whole island). Rules run in order. Garments that would
 * not repaint cleanly keep their own colours.
 */
export const PEOPLE = [
  { id: 'm-shirt', folder: 'Adults/Male_Adult_08', code: 'm014', body: 'm' },
  { id: 'f-navy', folder: 'Professions/Business_Female_01', code: 'f014', body: 'f' },
  { id: 'm-denim', folder: 'Adults/Male_Adult_12', code: 'm007', body: 'm', recolor: [
    { at: [[0.15, 0.6], [0.85, 0.6], [0.4, 0.65], [0.5, 0.95]], to: '#3b4660', contrast: 0.7, tol: 0.5 },
    { at: [[0.15, 0.25], [0.85, 0.25]], to: '#232a3d', contrast: 0.4, tol: 9 },
    { at: [[0.5, 0.2]], to: '#232a3d', contrast: 0.4, tol: 0.35 },
  ] },
  { id: 'f-pink', folder: 'Adults/Female_Adult_01', code: 'f001', body: 'f', recolor: [
    { at: [[0.15, 0.75], [0.85, 0.75]], to: '#232a3d', contrast: 0.4, tol: 9 },
  ] },
  { id: 'm-sweater', folder: 'Adults/Male_Adult_02', code: 'm003', body: 'm', recolor: [
    { at: [[0.5, 0.3], [0.15, 0.6], [0.85, 0.6]], to: '#3f5e45', contrast: 0.9, tol: 0.42 },
  ] },
  { id: 'f-blouse', folder: 'Adults/Female_Adult_05', code: 'f005', body: 'f', recolor: [
    { at: [[0.5, 0.2], [0.15, 0.4], [0.85, 0.4], [0.35, 0.65], [0.34, 0.2], [0.66, 0.2], [0.34, 0.1], [0.66, 0.1]], to: '#3a3d44', contrast: 0.6, tol: 0.95 },
    { at: [[0.1, 0.75], [0.9, 0.75]], to: '#232a3d', contrast: 0.4, tol: 9 },
  ] },
  { id: 'm-white', folder: 'Professions/Business_Male_06', code: 'm025', body: 'm' },
  { id: 'f-jacket', folder: 'Professions/Business_Female_02', code: 'f015', body: 'f', recolor: [
    { at: [[0.5, 0.3], [0.1, 0.35], [0.9, 0.35], [0.4, 0.7], [0.34, 0.15], [0.66, 0.15], [0.34, 0.35], [0.66, 0.35], [0.4, 0.83]], to: '#8c4129', contrast: 0.75, tol: 0.3 },
    { at: [[0.5, 0.3]], all: true, to: '#8c4129', contrast: 0.75, tol: 0.15 },
  ] },
  { id: 'm-tee', folder: 'Adults/Male_Adult_16', code: 'm019', body: 'm', recolor: [
    { at: [[0.5, 0.2], [0.5, 0.7], [0.15, 0.48], [0.85, 0.48]], to: '#e6dcc6', contrast: 0.8, tol: 0.3 },
    { at: [[0.15, 0.2], [0.85, 0.2]], to: '#232a3d', contrast: 0.4, tol: 9 },
  ] },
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
  // Meetings: whoever has the floor explains with open hands; the others listen.
  { name: 'sit-explain', file: 'sit_table_gestic_shrug_02' },
  { name: 'sit-listen', file: 'sit_table_idle_neutral_02', to: 20 },
  { name: 'stand', file: 'idle_neutral_01', to: 15 },
  { name: 'walk', file: 'walk_neutral_01', variant: 'xy', inPlace: true },
  { name: 'talk', file: 'gestic_talk_neutral_01', to: 10 },
  { name: 'phone', file: 'cell_phone_textmessage', to: 15 },
  // Rocketbox has no women's phone call: the women borrow the men's.
  { name: 'call', file: 'cell_phone_talk_01', to: 15, borrow: { f: 'm' } },
  { name: 'drink', file: 'drink_drinking', to: 12 },
  { name: 'stretch', file: 'idle_stretch_arms_01' },
  { name: 'cheer', file: 'cheer_01', to: 6 },
];
