/*
 * Tracking adjustment for the type section of index.html.
 *
 * How it works, as a small state machine:
 *   state      The tracking value (in em) for each type step, 1 to 6.
 *   transition Takes the current state and an action, and returns the next state.
 *              Actions: "set" one step, "reset" one step, "resetAll".
 *   render     Writes the state to the page: CSS custom properties, sliders,
 *              value labels and the CSS block to copy.
 *
 * The defaults come from css/rivets.css, so the stylesheet stays the single source.
 * Changed values are kept in localStorage so they survive a page reload.
 */
(() => {
	'use strict';

	// The type steps that exist in rivets.css (.text-1 to .text-6).
	const STEPS = [1, 2, 3, 4, 5, 6];

	// Slider limits, in em. Values loaded from storage are clamped to these too.
	const MIN = -0.05;
	const MAX = 0.05;

	const STORAGE_KEY = 'rivets.tracking';
	const root = document.documentElement;

	// Page elements. Stop quietly if the type section is not on this page.
	const list = document.getElementById('type-samples');
	const exportPanel = document.getElementById('tracking-export');
	const cssOutput = document.getElementById('tracking-css');
	const copyButton = document.getElementById('tracking-copy');
	const resetAllButton = document.getElementById('tracking-reset-all');
	const status = document.getElementById('tracking-status');
	if (!list || !exportPanel || !cssOutput || !copyButton || !resetAllButton || !status) return;

	/* ---------- Value helpers ---------- */

	// Keep a value inside the slider range and round it to 4 decimals,
	// so floating-point noise (0.30000000004) never reaches the CSS.
	function clamp(value) {
		const limited = Math.min(MAX, Math.max(MIN, value));
		return Math.round(limited * 10000) / 10000;
	}

	// Write a value the way rivets.css does: "0" for zero, otherwise "0.01em".
	function format(value) {
		return value === 0 ? '0' : `${value}em`;
	}

	// Read one step's tracking from the stylesheet. This must run before any
	// inline override is set on <html>, or it would read the override instead.
	function readStylesheetValue(step) {
		const raw = getComputedStyle(root).getPropertyValue(`--text-${step}-tracking`);
		const value = parseFloat(raw);
		return Number.isFinite(value) ? clamp(value) : 0;
	}

	const DEFAULTS = Object.fromEntries(STEPS.map((step) => [step, readStylesheetValue(step)]));

	/* ---------- Storage ---------- */

	// Load saved values. Anything that is not a finite number is ignored, so a
	// damaged or hand-edited entry can never inject anything into the page.
	function load() {
		const state = { ...DEFAULTS };
		try {
			const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
			for (const step of STEPS) {
				const value = saved[step];
				if (typeof value === 'number' && Number.isFinite(value)) state[step] = clamp(value);
			}
		} catch {
			// Storage is blocked or the entry is not valid JSON: use the defaults.
		}
		return state;
	}

	// Save only the steps that differ from the stylesheet. Steps you never
	// touched then follow rivets.css if you change it later.
	function save(state) {
		const changed = {};
		for (const step of STEPS) {
			if (state[step] !== DEFAULTS[step]) changed[step] = state[step];
		}
		try {
			if (Object.keys(changed).length === 0) localStorage.removeItem(STORAGE_KEY);
			else localStorage.setItem(STORAGE_KEY, JSON.stringify(changed));
		} catch {
			// Storage is blocked (private mode, for example): changes last until reload.
		}
	}

	/* ---------- State machine ---------- */

	// Return the next state for an action. This function changes nothing on the page.
	function transition(state, action) {
		switch (action.type) {
			case 'set':
				return { ...state, [action.step]: clamp(action.value) };
			case 'reset':
				return { ...state, [action.step]: DEFAULTS[action.step] };
			case 'resetAll':
				return { ...DEFAULTS };
			default:
				return state;
		}
	}

	let state = load();

	// The only way to change state: compute the next state, then show and save it.
	function dispatch(action) {
		state = transition(state, action);
		render();
		save(state);
	}

	/* ---------- Render ---------- */

	function render() {
		const cssLines = [];

		for (const step of STEPS) {
			const value = state[step];
			const text = format(value);
			const isChanged = value !== DEFAULTS[step];

			// Set an inline override on <html> only when the value differs from the
			// stylesheet, so an untouched step always shows the real rivets.css value.
			if (isChanged) root.style.setProperty(`--text-${step}-tracking`, text);
			else root.style.removeProperty(`--text-${step}-tracking`);

			const row = list.querySelector(`[data-step="${step}"]`);
			if (row) {
				const slider = row.querySelector('input[type="range"]');
				const label = row.querySelector('.tracking-value');
				// Do not touch the slider while it is being dragged to the same value.
				if (slider && parseFloat(slider.value) !== value) slider.value = String(value);
				// Screen readers announce aria-valuetext, so they hear "0.01em", not "0.01".
				if (slider) slider.setAttribute('aria-valuetext', text);
				if (label) label.textContent = isChanged ? `${text} (default ${format(DEFAULTS[step])})` : text;
				row.toggleAttribute('data-changed', isChanged);
			}

			cssLines.push(`  --text-${step}-tracking: ${text};`);
		}

		// textContent, never innerHTML: the values are numbers, but this keeps it safe regardless.
		cssOutput.textContent = cssLines.join('\n');
	}

	/* ---------- Events ---------- */

	// One listener for all sliders. "input" fires on every movement, so the text updates live.
	list.addEventListener('input', (event) => {
		const slider = event.target;
		if (!(slider instanceof HTMLInputElement) || slider.type !== 'range') return;
		const row = slider.closest('[data-step]');
		if (!row) return;
		dispatch({ type: 'set', step: Number(row.dataset.step), value: parseFloat(slider.value) });
	});

	// One listener for all per-step reset buttons.
	list.addEventListener('click', (event) => {
		const button = event.target instanceof Element ? event.target.closest('button[data-action="reset"]') : null;
		if (!button) return;
		const row = button.closest('[data-step]');
		if (!row) return;
		dispatch({ type: 'reset', step: Number(row.dataset.step) });
	});

	resetAllButton.addEventListener('click', () => {
		dispatch({ type: 'resetAll' });
		status.textContent = 'All tracking values reset to the rivets.css defaults.';
	});

	// Copy the CSS block. The Clipboard API can be missing or blocked (for example on
	// some file:// pages). If so, select the text so the user can copy it by hand.
	copyButton.addEventListener('click', async () => {
		try {
			await navigator.clipboard.writeText(cssOutput.textContent);
			status.textContent = 'CSS copied.';
		} catch {
			const range = document.createRange();
			range.selectNodeContents(cssOutput);
			const selection = window.getSelection();
			selection.removeAllRanges();
			selection.addRange(range);
			status.textContent = 'Could not copy automatically. The CSS is selected: press Ctrl+C or Cmd+C.';
		}
	});

	/* ---------- Start ---------- */

	// Show the controls now that the script is running, then draw the first state.
	exportPanel.hidden = false;
	for (const control of list.querySelectorAll('.tracking-control')) control.hidden = false;
	render();
})();
