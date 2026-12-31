// A quiet ride is seen from the seats, out of the car's windows. Each line's car says what's inside it, in ride.json. What's beside
// the tracks and the color of the sky are the same as in a fight, so they're in windows.json. A line without a ride.json keeps the plain stand-in.

/** How long a platform is as it goes by the windows, so it's how wide a layout for one that's only gone by has to be. */
export const STRETCH = 460;
/** What one kind of car has at its windows and on its seats. */
export interface Look { /** The rooms from content/rooms/ it's for. */ rooms?: string[]; /** What's at each window, starting from the middle one and going round again. */ windows: string[][]; seats?: string[] }
/** A line's ride.json. */
export interface Ride {
	/** A window with half the wall on each side of it, and where the glass is in it. */
	window: { draw: string; left: number; top: number; wide: number; tall: number };
	/** The row of seats they're in, from behind, and the row on screen where it starts. `her` is how far left of the middle she sits. */
	seat: { draw: string; top: number; her: number };
	/** The straps: hanging still, and swung to the left and the right. `at` is where they hang from each window's left edge. */
	straps: { draw: [string, string, string]; at: number[]; top: number };
	number: { plate: string; digit: string; from: [number, number]; apart: number };
	/** The first that's for this car's room, or the first that isn't for any. */
	looks: Look[];
	/** Cars with something of their own, by number. */
	finds: Record<string, Look>;
	/** The tunnel, a piece at a time, each a list of drawings on top of each other, what's looking out of it once the lights stop, and where it ends. */
	tunnel: { walls: string[][]; eyes: string; end: string; mouth: string };
	/** Above ground. */
	air: { /** Whether the sky goes dark too, by day, when the train's lights stop. Turn it off and it stays day out there. */ goesDark: boolean; rails: string; fence: string; pole: string; wires: string; /** A platform nobody has drawn yet. */ stop: string };
}
/** Who comes along, once enough stations are lit. */
export interface Rider { who: string; lit: number; /** Which seat, counted from hers. */ seat: number }
export interface Riders { her: string; seated: Rider[]; /** The one with something for her, turned round to give it to her, and how far to the left that reaches. */ gives: { who: string; draw: string; reach: number }; /** What's behind them in the glass once the lights go, and what's left of it in the dark. */ growth: [string, string]; /** The two halves of a wave, across the tracks and right beside the train. */ far: [string, string][]; near: [string, string][] }

/** Which look a car has. */
export const lookOf = (ride: Ride, name: string, room: string): Look => ride.finds[name] ?? ride.looks.find((l) => l.rooms?.includes(room)) ?? ride.looks.find((l) => !l.rooms)!;
/** Every drawing a ride could call for, from its car's folder. */
export function shown({ window, seat, straps, number, looks, finds, tunnel, air }: Ride): string[] {
	return [...new Set([
		window.draw, seat.draw, ...straps.draw, number.plate, ...[...'0123456789'].map((d) => number.digit + d), ...[...looks, ...Object.values(finds)].flatMap((l) => [...l.windows.flat(), ...(l.seats ?? [])]),
		...tunnel.walls.flat(), tunnel.eyes, tunnel.end, tunnel.mouth, air.rails, air.fence, air.pole, air.wires, air.stop
	])];
}
/** The same for the people, from art/home. */
export const aboard = ({ her, seated, gives, growth, far, near }: Riders): string[] => [...[her, ...seated.map((r) => r.who)].flatMap((who) => [`behind-${who}`, `glass-${who}`]), gives.draw, ...growth, ...far.flat(), ...near.flat()];
