import { atGap } from '../rules/cars.ts';
import type { FightContent, Use } from '../rules/content.ts';
import { clamp } from '../rules/hits.ts';
import type { Fight } from '../rules/state.ts';
import { block, stamp } from './paint.ts';
import type { Picture } from './picture.ts';
import { UNDER } from './rooms.ts';
import type { Extras } from './scene.ts';

// The ways out of a room: trains at the platform, the arrows to everything else, and the padlock on what's shut.

/** The row for the arrow out of an end that has stairs in it. */
const BY_STAIRS = 152;

/** What's in at the platform, and the arrows to its doors and out of its ends. */
export function platform(pic: Picture, fight: Fight, { train, soon, below, exits }: Extras, cx: number): void {
	const { g } = pic, doors = pic.content.rooms[fight.room]!.doors ?? [], arrow = pic.art.palette[pic.blink(3) ? 'y' : 'Y']!, coming = train?.who ?? soon;
	if (coming) pic.trains!.prepare(coming);
	if (train) {
		pic.trains!.draw(g, train.who, Math.round(train.x), train.doors, cx, cx + pic.view.columns);
		if (train.open) for (const d of doors.slice(0, atGap(train.who.trip, train.who.loads.length, train.who.station).length)) for (const [i, w] of [10, 6, 2].entries()) block(g, arrow, d - w / 2, fight.top + 6 - i * 2, w, 2);
	}
	if (below && pic.lower) {
		const { train, soon } = below, coming = train?.who ?? soon;
		if (coming) pic.lower.prepare(coming);
		if (train) {
			g.save();
			g.translate(0, fight.bottom + UNDER);
			pic.lower.draw(g, train.who, Math.round(train.x), train.doors, cx, cx + pic.view.columns, true);
			g.restore();
			if (train.open) for (const d of doors.slice(0, atGap(train.who.trip, train.who.loads.length, train.who.station).length)) for (const [i, w] of [10, 6, 2].entries()) block(g, arrow, d - w / 2, fight.bottom - 8 + i * 2, w, 2);
		}
	}
	for (const [open, x, way] of [[exits.down, 12, -1], [exits.up, fight.width - 12, 1]] as const) if (open) for (const [i, h] of [10, 6, 2].entries()) block(g, arrow, x + way * i * 2, outAt(pic.content, fight, way) - h / 2, 2, h);
}
/** How far down the end of a platform the way out of it is. Where something takes up the right-hand end, it's lower, in front of that. */
export function outAt(content: FightContent, { room, things, width, top, bottom }: Fight, way: number): number { return content.rooms[room]!.sides?.[way < 0 ? 'left' : 'right'] ?? (way > 0 && things.some((t) => t.box && t.box[2] >= width) ? BY_STAIRS : (top + bottom) / 2); }
/** An arrow to the stairs up to the street. While they're out of sight it's at that edge of the screen, over whatever's there and between the buttons, and once she's at them she doesn't need it. */
export function wayUp(pic: Picture, { player, top, bottom }: Fight, { x, y, reach, way }: Use, cx: number): void {
	if (Math.hypot(player.x - x, player.y - y) < reach) return;
	const { g } = pic, { left, right } = pic.clear, at = clamp(x, cx + left + 10, cx + pic.view.columns - right - 10), there = at === x, to = Math.sign(there ? way!.x - x : x - at), up = there ? y : (top + bottom * 3) / 4;
	if (!there) block(g, '#04161b', at + 1 + to * 2 - 7, up - 9, 14, 18);
	for (const [i, h] of [10, 6, 2].entries()) block(g, pic.art.palette[pic.blink(3) ? 'y' : 'Y']!, at + to * i * 2, up - h / 2, 2, h);
}
/** Whether she's on the platform of a dark station whose nests are somewhere else. */
export function quiet(pic: Picture, fight: Fight): boolean { return fight.kind === 'station' && !pic.content.rooms[fight.room]!.nests && pic.where!.kind !== 'stop'; }
/** The only way on from there. */
export function onward(pic: Picture, fight: Fight): Use | undefined { return quiet(pic, fight) ? pic.content.rooms[fight.room]!.uses?.find((u) => u.does === 'down') : undefined; }
/** An arrow on the floor by it, once nothing's in the way. A way in with walls round it has its arrow by the left-hand end, which is the open one. */
export function wayIn(pic: Picture, fight: Fight): void {
	const at = onward(pic, fight), up = pic.calm ? 0 : Math.round(Math.sin(fight.time * 4) * 1.5);
	if (!at || fight.growth.length) return;
	const box = fight.things.find((t) => t.box && t.x === at.x && t.y === at.y)?.box, color = pic.art.palette[pic.blink(1.5) ? 'y' : 'Y']!;
	for (const [i, w] of [10, 6, 2].entries()) {
		if (box) block(pic.g, color, box[0] - 14 + up + i * 2, at.y - 9 - w / 2, 2, w);
		else block(pic.g, color, at.x - w / 2, at.y + 14 + up - i * 2 + 4, w, 2);
	}
}
/** The padlock, on a nest or a train's doors. A room's own doors have theirs drawn with them, and so do the ones between cars. It rattles when it's about to come off. */
export function padlock(pic: Picture, fight: Fight): void {
	const { key } = fight, tool = key && key.on !== 'way' && key.on !== 'end' ? Object.values(pic.content.tools).find((t) => t.gives.locks)?.thing : undefined;
	if (!key || !tool) return;
	const nest = key.on === 'cabinet' ? fight.growth.find((e) => e.id === key.id) : undefined, at = key.on === 'cabinet' ? nest && pic.growing.place(nest) : { x: (key as { x: number }).x, y: fight.top - 8 }, frame = pic.art.things[tool]!.frames.lock;
	if (at && frame) stamp(pic.g, pic.art.palette, frame, at.x + (key.on === 'cabinet' && key.left < 2 && !pic.calm && Math.floor(fight.time * 12) % 2 ? 1 : 0), at.y - 4);
}
