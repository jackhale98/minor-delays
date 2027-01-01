<script lang="ts">
	import Dots from './Dots.svelte';
	import type { Game } from './game.svelte.ts';
	/** The booth's lamp board, up close: a line's stations in their order, down one side and then the other. */
	let { game }: { game: Game } = $props();
	const { sheet } = $derived(game.art.home);
	const board = $derived(game.house.boards.find((b) => b.id === game.house.boardOn) ?? game.house.boards[0]!);
	const down = $derived(Math.ceil(board.lamps.length / 2));
	const [bright, shade] = $derived(board.colors);
	const TAGS = [{ kind: 'tool', says: 'Tool' }, { kind: 'keep', says: 'For home' }] as const;
	const shown = $derived(TAGS.filter(({ kind }) => board.lamps.some((l) => l[kind])));
</script>

<div class="over" inert={!game.settled} style:--line={bright} style:--shade={shade}>
	<section>
		<header>
			{#each game.house.boards as b (b.id)}
				{#if game.house.boards.length > 1}
					<button class="line" aria-pressed={b.id === board.id} style:--c={b.colors[0]} onclick={() => (game.house.boardOn = b.id)}>{b.name}</button>
				{:else}<h2 class="line">{b.name}</h2>{/if}
			{/each}
			<button class="go" onclick={() => game.resume()}>Back</button>
		</header>
		<!-- They aren't buttons: there's nothing to do to a lamp. -->
		<ol style:--down={down}>
			{#each board.lamps as { id, name, lit, tool, keep }, i (id)}
				<li class={{ lit, first: i % down === 0, last: i % down === down - 1 || i === board.lamps.length - 1 }}>
					<span class="lamp" role="img" aria-label={lit ? 'Lit' : 'Dark'}><Dots rows={sheet[`board-lamp-${lit ? 'on' : 'off'}`]!.rows} paint={{ u: bright!, U: shade! }} /></span>
					<span class="name">{name}</span>
					{#each TAGS as { kind, says } (kind)}
						{#if kind === 'tool' ? tool : keep}<span class={['tag', kind]}><Dots rows={sheet[`board-tag-${kind}`]!.rows} label={says} /></span>{/if}
					{/each}
				</li>
			{/each}
		</ol>
		<footer>{#each shown as { kind, says } (kind)}<span aria-hidden="true"><Dots rows={sheet[`board-tag-${kind}`]!.rows} />{says}</span>{/each}</footer>
	</section>
</div>

<style>
	/* --p is one dot of the board's own drawings. */
	.over{--p:2px;position:absolute;inset:0;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;padding:calc(var(--top) + var(--p)*4) calc(var(--right) + var(--p)*5) calc(var(--bottom) + var(--p)*4) calc(var(--left) + var(--p)*5);background:#04161bb0}
	/* The booth's blue front, edged in steel, with the board set into it. */
	section{display:flex;flex-direction:column;width:min(100%,calc(var(--p)*330));max-height:100%;background:#1d5fae;border-top:var(--p) solid #2f86ea;box-shadow:0 0 0 var(--p) #10181c,0 0 0 calc(var(--p)*3) #6d868b,0 0 0 calc(var(--p)*4) #10181c;padding:0 calc(var(--p)*3)}
	header{display:flex;align-items:center;gap:calc(var(--p)*4);flex:none;padding:calc(var(--p)*2) 0 calc(var(--p)*3)}
	/* A name plate for each line, and the one that's up is lit. */
	.line{margin:0;min-height:36px;padding:0 1em;background:#123c70;box-shadow:0 0 0 var(--p) #10181c;font:700 18px/1 "Pixelify Sans",sans-serif;color:#b4c6c8}
	h2.line{display:grid;place-items:center}
	h2.line,.line[aria-pressed="true"]{background:#0b0d0c;color:#fff6d6;border-bottom:calc(var(--p)*2) solid var(--c,var(--line))}
	.go{margin-left:auto;min-height:36px;padding:.2em 1.1em;background:#174854;box-shadow:0 4px 0 #0a2a32}
	ol{flex:0 1 auto;min-height:0;overflow:auto;touch-action:pan-y;list-style:none;margin:0;padding:var(--p) calc(var(--p)*4);background:#04161b;box-shadow:0 0 0 var(--p) #10181c;display:grid;grid-auto-flow:column;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(var(--down),minmax(calc(var(--p)*8),calc(var(--p)*13)));column-gap:calc(var(--p)*6)}
	li{position:relative;display:flex;align-items:center;gap:calc(var(--p)*3);font:600 15px/1 "Pixelify Sans",sans-serif;color:#6d868b;white-space:nowrap}
	/* The line itself, painted from lamp to lamp. */
	li::before{content:"";position:absolute;left:calc(var(--p)*3.5);top:0;bottom:0;width:calc(var(--p)*2);background:#2a5561}
	li.first::before{top:50%}
	li.last::before{bottom:50%}
	.lit{color:#fff6d6}
	.lamp{position:relative;flex:none;width:calc(var(--p)*9);line-height:0}
	.lit .lamp{filter:drop-shadow(0 0 calc(var(--p)*2) var(--line))}
	.name{overflow:hidden;text-overflow:ellipsis;padding-bottom:1px}
	.lamp :global(svg),.tag :global(svg){width:100%;height:auto}
	/* Its string's in the drawing. */
	.tag{flex:none;line-height:0}
	.tool{width:calc(var(--p)*14)}
	.keep{width:calc(var(--p)*14)}
	footer{flex:none;display:flex;justify-content:center;align-items:center;gap:2em;height:calc(var(--p)*12);font:600 14px/1 "Pixelify Sans",sans-serif;color:#fff}
	footer span{display:flex;align-items:center;gap:.5em}
	footer :global(svg){height:calc(var(--p)*9);width:auto}
	/* Room for bigger. */
	@media (min-height:340px) and (min-width:700px){
		.over{--p:2.5px}
		li{font-size:18px}
		.line{font-size:21px;min-height:44px}
		.go{min-height:44px}
		footer{font-size:16px}
	}
	@media (min-height:600px) and (min-width:900px){
		.over{--p:3px}
		li{font-size:21px}
	}
</style>
