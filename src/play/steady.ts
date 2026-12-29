/** Something that scrolls, and has more to show. */
const scrolls = (node: Element): boolean => node.scrollHeight > node.clientHeight + 1 && getComputedStyle(node).overflowY === 'auto';

/** Whether a touch here has to reach the browser, to press something or to scroll. A button that says `touch-action:none` acts as soon as it's touched, so it doesn't need a click. */
function needed(at: Element | null): boolean {
	const press = at?.closest('button,a,label,select,input');
	if (press && getComputedStyle(press).touchAction !== 'none') return true;
	for (let node = at; node; node = node.parentElement) if (scrolls(node)) return true;
	return false;
}

/**
 * Keeps the browser from zooming, highlighting text or picking up a picture in the middle of a fight. The stylesheet asks for most of
 * this, but an iPhone still zooms when it's told not to, and shows its magnifier when a thumb taps twice and holds.
 */
export function steady(): () => void {
	const stop = (e: Event) => { if (e.cancelable) e.preventDefault(); };
	const touch = (e: TouchEvent) => { if (e.touches.length > 1 || !needed(e.target as Element | null)) stop(e); };
	const wheel = (e: WheelEvent) => { if (e.ctrlKey) stop(e); };
	// Safari has its own names for a pinch, and a trackpad's pinch is a wheel with Ctrl held.
	const all = [['touchstart', touch], ['wheel', wheel], ['gesturestart', stop], ['gesturechange', stop], ['selectstart', stop], ['dragstart', stop], ['contextmenu', stop]] as [string, (e: Event) => void][];
	for (const [name, does] of all) addEventListener(name, does, { passive: false });
	return () => { for (const [name, does] of all) removeEventListener(name, does); };
}
