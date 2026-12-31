<script lang="ts">
	import { stack } from '../art/grids.ts';
	import Dots from './Dots.svelte';
	/** A weapon's or a tool's own drawing, trimmed to what's in it, at a whole number of pixels to each of its own. `outline` puts a line round one that's drawn without. */
	let { rows, outline, small = false }: { rows: string[]; outline?: string; small?: boolean } = $props();
	const picture = $derived(stack([{ rows, x: 0, y: 0 }], outline));
	const trimmed = $derived(Array.from({ length: picture.height }, (_, y) => picture.at.slice(y * picture.width, (y + 1) * picture.width).map((letter) => letter || '.').join('')));
</script>

<span class={{ small }} style:--w={picture.width}><Dots rows={trimmed} /></span>

<style>
	/* --dot is one pixel of the drawing. */
	span{--dot:3px;display:block;flex:none;width:calc(var(--w)*var(--dot));line-height:0}
	.small{--dot:2px}
	span :global(svg){width:100%;height:auto}
	@media (max-height:300px){span:not(.small){--dot:2px}}
	@media (min-height:600px){span:not(.small){--dot:4px}}
</style>
