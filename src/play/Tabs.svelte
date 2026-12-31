<script lang="ts" module>
	/** One tab: what it's called, its sign's colors if it has any, lit and then not, and a drawing to go beside the name. */
	export interface Tab { id: string; label: string; colors?: readonly string[]; drawing?: { rows: string[]; outline?: string } }
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import Drawing from './Drawing.svelte';
	/** Tabs across the top, and what's under the one that's up. With only one there's nothing to choose between, so there are no tabs. */
	let { tabs, on, pick, label, panel }: { tabs: readonly Tab[]; on: string; pick: (id: string) => void; /** What the tabs are a choice of, for a screen reader. */ label: string; panel: Snippet<[string]> } = $props();
	const uid = $props.id(), many = $derived(tabs.length > 1), up = $derived(tabs.some((t) => t.id === on) ? on : tabs[0]!.id);
	/** The arrows move along the row, as they do along any row of tabs. */
	function key(e: KeyboardEvent) {
		const at = tabs.findIndex((t) => t.id === up), to = e.code === 'ArrowLeft' ? at + tabs.length - 1 : e.code === 'ArrowRight' ? at + 1 : e.code === 'Home' ? 0 : e.code === 'End' ? tabs.length - 1 : null;
		if (to === null) return;
		e.preventDefault();
		const next = to % tabs.length;
		pick(tabs[next]!.id);
		((e.currentTarget as HTMLElement).children[next] as HTMLElement).focus({ focusVisible: true } as FocusOptions);
	}
</script>

{#if many}
	<div class="tabs" role="tablist" aria-label={label} tabindex="-1" onkeydown={key}>
		{#each tabs as t (t.id)}
			<button role="tab" id="{uid}-tab-{t.id}" aria-controls="{uid}-{t.id}" aria-selected={t.id === up} tabindex={t.id === up ? 0 : -1} style:--c={t.colors?.[0]} style:--s={t.colors?.[1]} onclick={() => pick(t.id)}>{#if t.drawing}<Drawing {...t.drawing} small />{/if}<span>{t.label}</span></button>
		{/each}
	</div>
{/if}
<!-- They're all laid out, one on top of another, so the box is the same size whichever is up and nothing above it moves. -->
<div class="panels">
	{#each tabs as t (t.id)}
		<div class={['panel', t.id !== up && 'away']} id="{uid}-{t.id}" role={many ? 'tabpanel' : null} aria-labelledby={many ? `${uid}-tab-${t.id}` : null} inert={t.id !== up}>{@render panel(t.id)}</div>
	{/each}
</div>

<style>
	.tabs{flex:none;display:flex;flex-wrap:wrap;gap:.5em;margin-top:.7em;padding-bottom:4px}
	.tabs button{flex:1 1 6em;display:flex;align-items:center;justify-content:center;gap:.5em;min-height:44px;padding:.2em .7em;background:var(--s,#174854);box-shadow:0 4px 0 var(--ink);color:#fff;font-weight:700;line-height:1.1}
	/* The one that's up is framed and pushed in, so it isn't told apart by color alone. */
	.tabs button[aria-selected="true"]{background:var(--c,#0a2932);box-shadow:inset 0 0 0 3px var(--tile);transform:translateY(3px)}
	.panels{display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);flex:0 1 auto;min-height:0;margin-top:.5em}
	.panel{grid-area:1/1;min-height:0;overflow:auto;touch-action:pan-y;padding:4px}
	.away{visibility:hidden}
</style>
