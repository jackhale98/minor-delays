<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { holding, lay, show, upClose } from '../drawing/pages.ts';
	import type { Game } from './game.svelte.ts';
	import type { Page } from './house.svelte.ts';

	let { game, page }: { game: Game; page: Page } = $props();
	const { art } = $derived(game), drawing = $derived(upClose(art, page.on)!), twice = $derived(drawing.notes.page!.length > 4);
	const ink = (name: string) => art.palette[String(drawing.notes[name]![0])];
	let over: HTMLElement, side: HTMLElement, words = $state<HTMLElement[]>([]), paper: HTMLCanvasElement, held = $state<HTMLCanvasElement[]>([]);
	const holds = $derived(Object.keys(art.tools.hands!.frames).filter((name) => drawing.notes[name]));

	/** The biggest lettering the page has room for. Nothing under 12 pixels: past that the words can be scrolled. */
	function fit() {
		const s = getComputedStyle(over), px = (v: string) => parseFloat(v) || 0, dot = game.dot, em = px(s.fontSize), [left, right, top, bottom] = [s.paddingLeft, s.paddingRight, s.paddingTop, s.paddingBottom].map((v) => px(v) / dot) as [number, number, number, number];
		const all = over.clientWidth / dot, buttons = side.offsetWidth / dot + 8, room = { width: Math.floor(all - left - right - buttons), height: Math.floor(over.clientHeight / dot - top - bottom) };
		let made: ReturnType<typeof lay>, size = em * (over.clientHeight > 500 ? 1.7 : 1.28);
		do made = lay(drawing, room, (widths) => words.map((e, i) => { Object.assign(e.style, { width: `${widths[i]! * dot}px`, height: 'auto', fontSize: `${size}px` }); return Math.ceil(e.offsetHeight / dot); }));
		while (!made.fits && (size -= 0.5) >= 12);
		const { rows, boxes } = made, [up, , down, near] = drawing.notes.clear as number[], width = rows[0]!.length, x = Math.max(Math.ceil(left + near!), Math.min(Math.round((all - width) / 2), Math.floor(left + room.width - (drawing.notes.clear![1] as number) - width))), y = Math.floor(top + up! + Math.max(0, room.height - up! - down! - rows.length) / 2);
		const put = (canvas: HTMLCanvasElement, of: string[], at: number, from: number) => { show(canvas, of, art.palette); Object.assign(canvas.style, { left: `${at * dot}px`, top: `${from * dot}px`, width: `${of[0]!.length * dot}px`, height: `${of.length * dot}px` }); };
		put(paper, rows, x, y);
		words.forEach((e, i) => { const b = boxes[i]!, free = twice ? 0 : Math.max(0, b.h * dot - e.offsetHeight) / 2; Object.assign(e.style, { left: `${(x + b.x) * dot}px`, top: `${(y + b.y) * dot + free}px`, ...(!made.fits && { height: `${b.h * dot}px` }) }); });
		holding(drawing.notes, art.tools.hands!.frames, { width, height: rows.length }).forEach((h, i) => put(held[i]!, h.rows, x + h.x, y + h.y));
	}
	onMount(() => {
		const seen = new ResizeObserver(fit);
		seen.observe(over);
		void tick().then(fit);
		void document.fonts.ready.then(fit);
		return () => seen.disconnect();
	});
</script>

{#snippet first()}<h2 style:color={ink('title')}>{page.name}</h2>{#if page.opened}<p>Opened {page.opened}</p>{/if}<p>{page.note}</p>{/snippet}
{#snippet rest()}{#each page.facts as fact (fact)}<p>{fact}</p>{/each}{/snippet}

<div class={['over', !twice && drawing.notes.lamp && 'plate']} bind:this={over} inert={!game.settled}>
	<article style:color={ink('text')}>
		<canvas bind:this={paper} aria-hidden="true"></canvas>
		{#if twice}<div class="words" bind:this={words[0]}>{@render first()}</div><div class="words" bind:this={words[1]}>{@render rest()}</div>{:else}<div class="words" bind:this={words[0]}>{@render first()}{@render rest()}</div>{/if}
		{#each holds as name, i (name)}<canvas bind:this={held[i]} aria-hidden="true"></canvas>{/each}
	</article>
	<div class="side" bind:this={side}><a class="go alt" href={page.source} target="_blank" rel="noopener">Read more</a><button class="go" onclick={() => game.house.putBack()}>Back</button></div>
</div>

<style>
	.over{position:absolute;inset:0;padding:calc(var(--top) + 4px) calc(var(--right) + .8em) calc(var(--bottom) + 4px) calc(var(--left) + 4px);background:#04161bb0}
	canvas{position:absolute;image-rendering:pixelated;pointer-events:none}
	.words{position:absolute;overflow:auto;touch-action:pan-y;font-weight:600;line-height:1.3}
	h2{font-size:1.7em;line-height:1;margin:0 0 .3em}
	p{margin:0 0 .5em;text-wrap:balance}
	p:last-child{margin:0}
	.plate .words{text-align:center;text-shadow:0 1.5px 0 #10181c}
	.side{position:absolute;right:calc(var(--right) + .8em);bottom:calc(var(--bottom) + .9em);display:grid;gap:.8em;text-align:center}
	a{color:#fff;text-decoration:none;display:grid;place-items:center}
</style>
