<script lang="ts">
	import { onMount } from 'svelte';
	import Between from './Between.svelte';
	import { Game } from './game.svelte.ts';
	import Got from './Got.svelte';
	import Hud from './Hud.svelte';
	import Lamps from './Lamps.svelte';
	import NoticeBooth from './NoticeBooth.svelte';
	import Reading from './Reading.svelte';
	import { steady } from './steady.ts';
	import { anyFinger } from './taps.ts';
	import Switchboard from './Switchboard.svelte';
	import Rooms from './Rooms.svelte';
	import Trial from './Trial.svelte';
	import WallMap from './WallMap.svelte';

	const game = new Game();
	let canvas: HTMLCanvasElement, screen: HTMLElement, probe: HTMLElement, map = $state<ReturnType<typeof WallMap>>(), switches = $state<ReturnType<typeof Switchboard>>();
	/** How far in from the right the buttons reach, in letters. Hud.svelte lays them out. */
	const BUTTONS = 12.6;
	/** The two that are one above the other: how far in from the right they reach, and how far up. */
	const STACK = { wide: 7.2, high: 11.5 };
	let upright = $state(false), turned = false, size = $state({ width: 0, height: 0 }), letters = $state(16);

	/** Fits the picture to the screen. An iPhone can report the old size for a moment after it turns, so this runs again after each turn. */
	function fit() {
		const { clientWidth: width, clientHeight: height } = screen, dots = devicePixelRatio || 1, notch = getComputedStyle(probe);
		if (width < 50 || height < 50) return;
		upright = matchMedia('(pointer: coarse)').matches && width < height && width < 620;
		if (upright) turned ||= game.screen === 'play' && game.easy;
		// With nothing to be ready for, she's just there again when the phone's turned back.
		else if (turned) { turned = false; if (game.screen === 'paused') game.resume(); }
		game.hold(upright);
		letters = Math.min(21, Math.max(12, Math.min(height / 23, width / 44)));
		const px = (v: string) => parseFloat(v) * dots, shown = game.resize(Math.round(width * dots), Math.round(height * dots), { left: px(notch.paddingLeft), right: px(notch.paddingRight), top: px(notch.paddingTop), buttons: BUTTONS * letters * dots, stack: { wide: STACK.wide * letters * dots, high: STACK.high * letters * dots } });
		size = { width: shown.width / dots, height: shown.height / dots };
	}
	onMount(() => {
		const stop = game.start(canvas, matchMedia('(prefers-reduced-motion: reduce)').matches), again = () => { fit(); for (const ms of [120, 400, 900]) setTimeout(fit, ms); };
		const seen = new ResizeObserver(fit), fingers = anyFinger(screen), still = steady(), changes = ['resize', 'orientationchange', 'pageshow'] as const, touches = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const, hidden = () => game.seen(), touched = () => game.touched();
		seen.observe(screen);
		for (const e of changes) addEventListener(e, again);
		document.addEventListener('visibilitychange', hidden);
		// All of them, because each phone counts a different one as a touch. Caught on the way down, so a button can't keep one to itself.
		for (const e of touches) addEventListener(e, touched, { capture: true, passive: true });
		fit();
		return () => { stop(); fingers(); still(); seen.disconnect(); for (const e of changes) removeEventListener(e, again); document.removeEventListener('visibilitychange', hidden); for (const e of touches) removeEventListener(e, touched, true); };
	});

	const { controls } = game;
	/** Closes a menu that can be closed without choosing. */
	const back = () => { if (game.screen === 'version') game.downloads.later();
		else if (game.screen === 'anew') game.askAnew(false);
		else if (game.screen === 'late') game.downloads.back?.();
		else if (game.screen === 'paused' || game.screen === 'weapons' || game.screen === 'machine' || game.screen === 'camp' || game.screen === 'skip' || game.screen === 'walk' || game.screen === 'bus' || game.screen === 'stairs' || game.screen === 'lit' || game.screen === 'books' || game.screen === 'lamps' || game.screen === 'trial' || game.screen === 'rooms' || game.screen === 'got' || game.screen === 'notice') game.resume();
		else if (game.screen === 'read') game.house.putBack(); };
	/** Whether what's up is only something she's holding. The button that picked it up puts it away, and isn't asking for anything else. */
	const held = () => game.screen === 'got' || game.screen === 'notice';
	/** A controller moves between buttons and links, and presses them. Where a press could cost something, or open another page, it has to be picked first. */
	game.onmenu = (choice) => {
		if (!game.settled) return;
		if (map) { map.menu(choice); return; }
		if (switches) { switches.menu(choice); return; }
		if (choice === 'back' || (choice === 'use' && held())) { back(); return; }
		if (choice === 'use') return;
		const all = [...screen.querySelectorAll<HTMLElement>('.over :is(button:enabled, a[href]):not([role=tabpanel][inert] *)')], at = all.indexOf(document.activeElement as HTMLElement);
		if (choice === 'choose') (all[at] ?? (game.screen === 'choose' || game.screen === 'fork' || game.screen === 'skip' || game.screen === 'walk' || game.screen === 'bus' || game.screen === 'stairs' || game.screen === 'version' || game.screen === 'anew' ? undefined : all.find((b) => b.matches('button.go'))))?.click();
		else all[at < 0 ? 0 : (at + (choice === 'right' || choice === 'down' ? 1 : all.length - 1)) % all.length]?.focus({ focusVisible: true } as FocusOptions);
	};
	function down(e: PointerEvent) {
		if (game.screen !== 'play') return;
		controls.down(e.pointerId, e.clientX, e.clientY, screen.clientWidth);
		canvas.setPointerCapture(e.pointerId);
	}
	function key(e: KeyboardEvent, down: boolean) {
		if (switches) { if (down && !e.metaKey && !e.ctrlKey && game.settled && switches.key(e)) e.preventDefault(); return; }
		if (map) { if (down && !e.metaKey && !e.ctrlKey && game.settled && map.key(e)) e.preventDefault(); return; }
		if (down && !e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) { if (game.screen === 'play') game.pause(); else back(); }
		else if (down && !e.repeat && held() && (e.code === 'KeyF' || e.code === 'Enter')) { e.preventDefault(); if (game.settled) back(); return; }
		if (game.screen === 'play' && !e.metaKey && !e.ctrlKey && controls.key(e.code, down, e.repeat)) e.preventDefault();
		else if (!down) controls.key(e.code, false);
	}
</script>

<svelte:window onkeydown={(e) => key(e, true)} onkeyup={(e) => key(e, false)} onblur={() => game.pause()} ononline={() => game.downloads.retry()} />

<main bind:this={screen} style:font-size="{letters}px" class={{ upright }} aria-busy={game.screen === 'late'}>
	<div bind:this={probe} class="probe"></div>
	<canvas bind:this={canvas} style:width="{size.width}px" style:height="{size.height}px" aria-label="Game view"
		onpointerdown={down} onpointermove={(e) => controls.move(e.pointerId, e.clientX, e.clientY, screen.clientHeight * 0.105)} onpointerup={(e) => controls.up(e.pointerId)} onpointercancel={(e) => controls.up(e.pointerId)}></canvas>
	{#if game.screen === 'map'}<WallMap {game} bind:this={map} />{:else if game.screen === 'switchboard'}<Switchboard {game} bind:this={switches} />{:else if game.screen !== 'got' && game.screen !== 'late'}<Hud {game} />{/if}
	{#if game.screen === 'read' && game.house.page}{#key game.house.page}<Reading {game} page={game.house.page} />{/key}{:else if game.screen === 'got'}<Got {game} />{:else if game.screen === 'trial'}<Trial {game} />{:else if game.screen === 'rooms'}<Rooms {game} />{:else if game.screen === 'notice'}<NoticeBooth {game} />{:else if game.screen === 'lamps'}<Lamps {game} />{:else if game.screen !== 'map' && game.screen !== 'play' && game.screen !== 'switchboard'}<Between {game} />{/if}
</main>
{#if upright}
	<div class="turn"><div class="phone"><i></i></div><h2>Turn your phone sideways</h2><p>This service doesn’t run upright.</p><p class="lock">If the picture won’t turn, switch off your phone’s rotation lock.</p></div>
{/if}

<style>
	main{position:absolute;inset:0;overflow:hidden;touch-action:none}
	main.upright{visibility:hidden}
	.probe{position:absolute;visibility:hidden;padding:var(--top) var(--right) var(--bottom) var(--left)}
	canvas{position:absolute;left:0;top:0;image-rendering:pixelated;touch-action:none}
	.turn{position:fixed;inset:0;display:grid;align-content:center;justify-items:center;gap:.5em;padding:2em;background:var(--deep);text-align:center;font-size:19px}
	.turn h2{font-size:1.7em;margin-top:.7em}
	.turn p{max-width:20em}
	.lock{color:var(--dim);font-size:.85em}
	.phone{width:66px;height:114px;border:6px solid var(--tile);background:var(--enamel);display:grid;place-items:center;animation:turn 3s steps(6) infinite}
	.phone i{width:18px;height:18px;background:var(--amber)}
	@keyframes turn{0%,25%{transform:rotate(0)}55%,100%{transform:rotate(90deg)}}
	@media (prefers-reduced-motion:reduce){.phone{animation:none;transform:rotate(90deg)}}
</style>
