// What a boss that's behind mirrors is drawn with. src/drawing/mirrors.ts puts it together, and the check for drawings goes by this.

/** What each ride is called in the boss's file. These are the ones there are drawings for. */
export const RIDES = ['boats', 'coaster', 'wheel'] as const;
/** Everything it needs drawings of in its room's folder, besides itself. */
export const MIRRORED = ['mirrors', 'ajar1', 'ajar2', 'grown', 'pad', 'lever-up', 'lever-down', 'lamp-off', ...RIDES.map((r) => `lamp-${r}`), 'boat', 'boat-left', 'boat-right', 'riders', 'coaster-front', 'coaster-car', 'seat', 'seat-taken', 'dropper', 'splat'];
