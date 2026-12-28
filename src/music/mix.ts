/**
 * How loud the music is next to the game's own sounds. The sounds in src/play/sound.ts were set by ear against silence, so they're brought up
 * until a warning stands well clear of the band.
 */
export const MUSIC = 0.7, EFFECTS = 6;
/** Where the limiter starts to hold things back, in decibels, and how hard. */
const FROM = -3, HARD = 20;

export interface Mix { music: GainNode; effects: GainNode }
/** The way out to the speaker, for the music and the effects together. A busy fight adds up to more than a speaker can play, so there's a limiter on the end. */
export function mix(context: BaseAudioContext, to: AudioNode = context.destination): Mix {
	const music = context.createGain(), effects = context.createGain(), limit = context.createDynamicsCompressor(), even = context.createGain();
	music.gain.value = MUSIC;
	effects.gain.value = EFFECTS;
	limit.threshold.value = FROM; limit.knee.value = 0; limit.ratio.value = HARD; limit.attack.value = 0.001; limit.release.value = 0.12;
	// A browser turns everything up to make up for what it holds back. This turns it down again by as much, so that quiet things aren't touched.
	even.gain.value = 10 ** (FROM * (1 - 1 / HARD) * 0.6 / 20);
	music.connect(limit); effects.connect(limit);
	limit.connect(even).connect(to);
	return { music, effects };
}
