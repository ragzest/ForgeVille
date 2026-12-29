/**
 * Floor themes. Every floor of the ForgeVille building shares one floor plan
 * but has its own palette, time of day, and accent. The accent also tints the
 * page chrome while the visitor is on that floor.
 *
 * Status colours are not themeable: they live in `tokens.ts`, so "blocked"
 * reads the same on every floor.
 */

export type FloorThemeId = 'workshop' | 'greenhouse' | 'night-studio' | 'ember-forge';

/** Time of day outside the windows. Drives sky, sun, and whether lamps glow. */
export type FloorMood = 'morning' | 'noon' | 'night' | 'sunset';

export interface SceneColors {
  readonly floor: string;
  /** Plank seams and the darker boards in the floor pattern. */
  readonly floorSeam: string;
  readonly wall: string;
  /** Chair rail along the walls at dado height. */
  readonly wallStripe: string;
  readonly skirting: string;
  readonly ceiling: string;
  /** Ceiling panel colour; glows when `sky.lampsOn`. */
  readonly lamp: string;
  readonly wood: string;
  readonly deskTop: string;
  /** Chairs and soft furnishings. */
  readonly fabric: string;
  readonly rug: string;
  readonly rugEdge: string;
  readonly leaf: string;
  readonly leafDark: string;
  readonly pot: string;
  readonly trim: string;
  readonly glass: string;
  /** Ground far below the windows. */
  readonly ground: string;
  /** Distant city blocks. */
  readonly city: string;
  readonly cityWindow: string;
}

export interface SkySettings {
  readonly zenith: string;
  readonly horizon: string;
  readonly fog: string;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly sun: string;
  readonly sunIntensity: number;
  /** Direction the sun (or moon) shines from, as a position. */
  readonly sunPosition: readonly [number, number, number];
  readonly hemiSky: string;
  readonly hemiGround: string;
  readonly hemiIntensity: number;
  readonly ambient: number;
  readonly exposure: number;
  readonly stars: boolean;
  readonly lampsOn: boolean;
  /** Strength of the light pool each monitor throws on its desk, 0–1. */
  readonly screenGlow: number;
  /** Strength of the fake sunlight patches the windows throw on the floor, 0–1. 0 at night. */
  readonly sunPatch: number;
  /** Brightness of the unlit ground outside, 0–1: 1 shows the palette as painted, lower dims it for night. */
  readonly outdoorShade: number;
}

export interface FloorTheme {
  readonly id: FloorThemeId;
  readonly name: string;
  /** One line for the elevator panel. */
  readonly tagline: string;
  readonly mood: FloorMood;
  /** Accent for signage, the reception counter, and page chrome. */
  readonly accent: string;
  readonly accentDeep: string;
  /** Text drawn on `accent`. */
  readonly onAccent: string;
  readonly accentSoft: string;
  /** Extra greenery: hanging planters and more pots. */
  readonly lush: boolean;
  readonly scene: SceneColors;
  readonly sky: SkySettings;
}

export const FLOOR_THEMES: Readonly<Record<FloorThemeId, FloorTheme>> = {
  workshop: {
    id: 'workshop',
    name: 'Workshop',
    tagline: 'Oak floors, white walls, and morning sun.',
    mood: 'morning',
    accent: '#4fb3e8',
    accentDeep: '#2a7fb0',
    onAccent: '#0d2233',
    accentSoft: '#d8effb',
    lush: false,
    scene: {
      floor: '#a7825c',
      floorSeam: '#7f6044',
      wall: '#e8e5de',
      wallStripe: '#d4d0c8',
      skirting: '#f3f1ec',
      ceiling: '#f2f1ee',
      lamp: '#fffaf0',
      wood: '#8a6748',
      deskTop: '#d7bf9c',
      fabric: '#3d4855',
      rug: '#80858b',
      rugEdge: '#5f646a',
      leaf: '#4f7f3a',
      leafDark: '#2f5a26',
      pot: '#e9e6e0',
      trim: '#2b2d31',
      glass: '#d8ecf5',
      ground: '#6f8f5a',
      city: '#b9bec6',
      cityWindow: '#6f8aa6',
    },
    sky: {
      zenith: '#8ccaf5',
      horizon: '#ffe6c7',
      fog: '#f6ead8',
      fogNear: 30,
      fogFar: 90,
      sun: '#fff1d6',
      sunIntensity: 1.55,
      sunPosition: [-9, 16, 11],
      hemiSky: '#fffaf0',
      hemiGround: '#a48a6a',
      hemiIntensity: 0.95,
      ambient: 0.18,
      exposure: 1,
      stars: false,
      lampsOn: false,
      screenGlow: 0.25,
      sunPatch: 0.3,
      outdoorShade: 1,
    },
  },
  greenhouse: {
    id: 'greenhouse',
    name: 'Greenhouse',
    tagline: 'Birch, sage, and far too many plants.',
    mood: 'noon',
    accent: '#2ec4b6',
    accentDeep: '#1a8f84',
    onAccent: '#0b2421',
    accentSoft: '#d5f5f1',
    lush: true,
    scene: {
      floor: '#c9b08a',
      floorSeam: '#a08866',
      wall: '#e2e8dd',
      wallStripe: '#c8d3c4',
      skirting: '#f2f4ef',
      ceiling: '#f4f6f2',
      lamp: '#ffffff',
      wood: '#b39570',
      deskTop: '#e6dac4',
      fabric: '#56684f',
      rug: '#8b9785',
      rugEdge: '#6a7665',
      leaf: '#4d8a3a',
      leafDark: '#2e6128',
      pot: '#b9805c',
      trim: '#35383a',
      glass: '#dff1ea',
      ground: '#6d9150',
      city: '#c3cbc6',
      cityWindow: '#7d9aa0',
    },
    sky: {
      zenith: '#5fb8f2',
      horizon: '#d6f0ff',
      fog: '#e8f4ee',
      fogNear: 35,
      fogFar: 100,
      sun: '#ffffff',
      sunIntensity: 1.7,
      sunPosition: [6, 20, 9],
      hemiSky: '#f4fff6',
      hemiGround: '#8a9a6a',
      hemiIntensity: 1,
      ambient: 0.2,
      exposure: 1.02,
      stars: false,
      lampsOn: false,
      screenGlow: 0.2,
      sunPatch: 0.26,
      outdoorShade: 1,
    },
  },
  'night-studio': {
    id: 'night-studio',
    name: 'Night Studio',
    tagline: 'Walnut, slate walls, and warm lamps after dark.',
    mood: 'night',
    accent: '#c77dff',
    accentDeep: '#8b46c9',
    onAccent: '#1a1030',
    accentSoft: '#efdcff',
    lush: false,
    scene: {
      floor: '#6b4630',
      floorSeam: '#4a3020',
      wall: '#434a5e',
      wallStripe: '#545b70',
      skirting: '#262a33',
      ceiling: '#353a4a',
      lamp: '#ffd9a0',
      wood: '#4e3424',
      deskTop: '#7d5838',
      fabric: '#4b4166',
      rug: '#3d3852',
      rugEdge: '#2b2840',
      leaf: '#3f7350',
      leafDark: '#2a5236',
      pot: '#2d2d31',
      trim: '#1c1d22',
      glass: '#9fb0e8',
      ground: '#141a2c',
      city: '#1e2438',
      cityWindow: '#ffcf85',
    },
    sky: {
      zenith: '#0d1638',
      horizon: '#2a3a78',
      fog: '#1d2850',
      fogNear: 25,
      fogFar: 75,
      sun: '#8fa6ff',
      sunIntensity: 0.55,
      sunPosition: [8, 14, -6],
      hemiSky: '#ffe2b8',
      hemiGround: '#3a3560',
      hemiIntensity: 1.05,
      ambient: 0.3,
      exposure: 1.1,
      stars: true,
      lampsOn: true,
      screenGlow: 0.6,
      sunPatch: 0,
      outdoorShade: 1,
    },
  },
  'ember-forge': {
    id: 'ember-forge',
    name: 'Ember Forge',
    tagline: 'Concrete, brick, and a golden-hour sky.',
    mood: 'sunset',
    accent: '#ff8a5b',
    accentDeep: '#c4532a',
    onAccent: '#1f1410',
    accentSoft: '#ffe3d3',
    lush: false,
    scene: {
      floor: '#9b958d',
      floorSeam: '#837d75',
      wall: '#8a6052',
      wallStripe: '#74503f',
      skirting: '#2e2624',
      ceiling: '#4a423e',
      lamp: '#ffc488',
      wood: '#5a3a26',
      deskTop: '#a9784f',
      fabric: '#7d3b22',
      rug: '#5b4b45',
      rugEdge: '#463832',
      leaf: '#5d8a45',
      leafDark: '#3c6a2e',
      pot: '#3a3330',
      trim: '#1e1a18',
      glass: '#ffd8bc',
      ground: '#6e5a48',
      city: '#5a4552',
      cityWindow: '#ffcf85',
    },
    sky: {
      zenith: '#3b4a8c',
      horizon: '#ff9a6a',
      fog: '#f0a77e',
      fogNear: 30,
      fogFar: 85,
      sun: '#ffab73',
      sunIntensity: 1.45,
      sunPosition: [-12, 11, 9],
      hemiSky: '#ffd8b8',
      hemiGround: '#6a4a3a',
      hemiIntensity: 0.95,
      ambient: 0.22,
      exposure: 1,
      stars: false,
      lampsOn: true,
      screenGlow: 0.4,
      sunPatch: 0.32,
      outdoorShade: 1,
    },
  },
};

export const FLOOR_THEME_IDS = Object.keys(FLOOR_THEMES) as FloorThemeId[];

/** CSS custom properties a floor sets on the page chrome. */
export function themeCssVars(theme: FloorTheme): Record<string, string> {
  return {
    '--fv-accent': theme.accent,
    '--fv-accent-deep': theme.accentDeep,
    '--fv-on-accent': theme.onAccent,
    '--fv-accent-soft': theme.accentSoft,
    '--fv-sky-top': theme.sky.zenith,
    '--fv-sky-bottom': theme.sky.horizon,
  };
}
