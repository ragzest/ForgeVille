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
  /** What the floor is laid with. */
  readonly flooring: 'wood' | 'concrete';
  readonly scene: SceneColors;
  readonly sky: SkySettings;
}

export const FLOOR_THEMES: Readonly<Record<FloorThemeId, FloorTheme>> = {
  workshop: {
    id: 'workshop',
    name: 'Workshop',
    tagline: 'Warm oak, charcoal, and an oak grid ceiling.',
    mood: 'morning',
    accent: '#4fb3e8',
    accentDeep: '#2a7fb0',
    onAccent: '#0d2233',
    accentSoft: '#d8effb',
    lush: false,
    flooring: 'wood',
    scene: {
      floor: '#b8875a',
      wall: '#3a3b3f',
      wallStripe: '#45464a',
      skirting: '#1d1e21',
      ceiling: '#1c1d21',
      lamp: '#fffaf0',
      wood: '#8a5f3b',
      deskTop: '#c08e5e',
      fabric: '#2a3140',
      rug: '#6e7175',
      rugEdge: '#3e4044',
      leaf: '#4f7f3a',
      leafDark: '#2f5a26',
      pot: '#2a2a2c',
      trim: '#151619',
      glass: '#d6e0e6',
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
    flooring: 'wood',
    scene: {
      floor: '#b8875a',
      wall: '#26352f',
      wallStripe: '#2f3f38',
      skirting: '#18211d',
      ceiling: '#1a1f1d',
      lamp: '#ffffff',
      wood: '#8a5f3b',
      deskTop: '#c08e5e',
      fabric: '#2f4a3c',
      rug: '#5f6a64',
      rugEdge: '#36403b',
      leaf: '#4d8a3a',
      leafDark: '#2e6128',
      pot: '#2a2a2c',
      trim: '#151619',
      glass: '#d3e2da',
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
    tagline: 'Walnut, charcoal, and warm lamps after dark.',
    mood: 'night',
    accent: '#c77dff',
    accentDeep: '#8b46c9',
    onAccent: '#1a1030',
    accentSoft: '#efdcff',
    lush: false,
    flooring: 'wood',
    scene: {
      floor: '#7a5a40',
      wall: '#2b2c2f',
      wallStripe: '#35363a',
      skirting: '#18191b',
      ceiling: '#1b1820',
      lamp: '#ffd9a0',
      wood: '#5a3f2c',
      deskTop: '#8a6444',
      fabric: '#2a3140',
      rug: '#4c4f55',
      rugEdge: '#2a2c30',
      leaf: '#3f7350',
      leafDark: '#2a5236',
      pot: '#2a2a2c',
      trim: '#151619',
      glass: '#bcc3dc',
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
    tagline: 'Polished stone, greige plaster, and a golden-hour sky.',
    mood: 'sunset',
    accent: '#ff8a5b',
    accentDeep: '#c4532a',
    onAccent: '#1f1410',
    accentSoft: '#ffe3d3',
    lush: false,
    flooring: 'concrete',
    scene: {
      floor: '#8e8a85',
      wall: '#8f8478',
      wallStripe: '#9a8f83',
      skirting: '#3a3532',
      ceiling: '#1d1b1a',
      lamp: '#ffc488',
      wood: '#6b4a33',
      deskTop: '#8a6444',
      fabric: '#6e5a48',
      rug: '#b8ad9f',
      rugEdge: '#7d7366',
      leaf: '#5d8a45',
      leafDark: '#3c6a2e',
      pot: '#2a2a2c',
      trim: '#151619',
      glass: '#e8dccf',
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
