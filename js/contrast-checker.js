/*
 * Contrast checker for index.html.
 *
 * Builds two swatch pickers (background and text) from the color tokens in
 * css/rivets.css, plus black and white, and shows the WCAG 2.2 contrast ratio
 * for the chosen pair.
 *
 * How the ratio is found:
 *   1. Read each token's value from the stylesheet, for example "oklch(62.3% 0.214 259.815)".
 *   2. Convert OKLCH to sRGB and round to 8 bits, which is what an sRGB screen shows.
 *      Colors outside sRGB are clipped, as browsers do.
 *   3. Apply the WCAG relative luminance and contrast ratio formulas.
 *
 * The ratio shown is rounded down to 2 decimals. Pass and fail use the exact
 * value, so 4.499:1 shows as 4.49:1 and fails AA, never as a misleading 4.50:1.
 */
(() => {
	'use strict';

	// The color ramps and steps that exist in rivets.css (--color-<ramp>-<step>).
	const RAMPS = ['blue', 'green', 'neutral', 'orange', 'red'];
	const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

	// WCAG 2.2 thresholds. Large text is 24px and up, or bold 18.66px and up.
	// Non-text contrast (1.4.11) has no AAA level, hence null.
	const LEVELS = [
		{ use: 'Normal text', aa: 4.5, aaa: 7 },
		{ use: 'Large text', aa: 3, aaa: 4.5 },
		{ use: 'UI parts and graphics', aa: 3, aaa: null },
	];

	const root = document.documentElement;

	// Page elements. Stop quietly if the checker is not on this page.
	const checker = document.getElementById('contrast-checker');
	const preview = document.getElementById('contrast-preview');
	const ratioOutput = document.getElementById('contrast-ratio');
	const tokensOutput = document.getElementById('contrast-tokens');
	const levelsOutput = document.getElementById('contrast-levels');
	const swapButton = document.getElementById('contrast-swap');
	const backgroundPicker = document.getElementById('contrast-background');
	const textPicker = document.getElementById('contrast-text');
	if (!checker || !preview || !ratioOutput || !tokensOutput || !levelsOutput || !swapButton || !backgroundPicker || !textPicker) return;

	/* ---------- Color list ---------- */

	// Every color you can pick. "id" is the radio value, "css" is what the page
	// paints with, "rgb" is the 8-bit sRGB value used for the calculation.
	const COLORS = [
		{ id: 'black', ramp: 'Base', label: 'Black', css: '#000', rgb: [0, 0, 0] },
		{ id: 'white', ramp: 'Base', label: 'White', css: '#fff', rgb: [255, 255, 255] },
	];
	for (const ramp of RAMPS) {
		for (const step of STEPS) {
			const token = `--color-${ramp}-${step}`;
			const rgb = parseColor(getComputedStyle(root).getPropertyValue(token));
			// Skip a token that is missing or in a format this script cannot read.
			if (!rgb) continue;
			COLORS.push({ id: `${ramp}-${step}`, ramp: capitalize(ramp), label: `${capitalize(ramp)} ${step}`, css: `var(${token})`, rgb });
		}
	}
	const COLOR_BY_ID = new Map(COLORS.map((color) => [color.id, color]));

	function capitalize(word) {
		return word.charAt(0).toUpperCase() + word.slice(1);
	}

	/* ---------- Color math ---------- */

	// Turn a CSS color string from rivets.css into 8-bit sRGB [r, g, b].
	// Handles "oklch(L% C H)" and hex ("#fff", "#ffffff"). Returns null for anything else.
	function parseColor(raw) {
		const value = raw.trim().toLowerCase();

		const oklch = value.match(/^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/);
		if (oklch) {
			const lightness = parseFloat(oklch[1]) / (oklch[2] === '%' ? 100 : 1);
			return oklchToRgb(lightness, parseFloat(oklch[3]), parseFloat(oklch[4]));
		}

		const hex = value.match(/^#([\da-f]{3}|[\da-f]{6})$/);
		if (hex) {
			const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join('') : hex[1];
			return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16));
		}

		return null;
	}

	// OKLCH to 8-bit sRGB, using the OKLab matrices from CSS Color 4.
	function oklchToRgb(lightness, chroma, hueDegrees) {
		// Polar (chroma, hue) to OKLab a and b.
		const hue = (hueDegrees * Math.PI) / 180;
		const a = chroma * Math.cos(hue);
		const b = chroma * Math.sin(hue);

		// OKLab to LMS cone response (cubed to undo the cube root in OKLab).
		const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
		const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
		const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

		// LMS to linear sRGB.
		const linear = [
			4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
			-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
			-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
		];

		// Clip to the sRGB gamut, apply the sRGB transfer curve and round to 8 bits.
		return linear.map((channel) => {
			const clipped = Math.min(1, Math.max(0, channel));
			const encoded = clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
			return Math.round(encoded * 255);
		});
	}

	// WCAG relative luminance of an 8-bit sRGB color, from 0 (black) to 1 (white).
	function relativeLuminance(rgb) {
		const [r, g, b] = rgb.map((channel) => {
			const value = channel / 255;
			return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	}

	// WCAG contrast ratio, from 1 (no contrast) to 21 (black on white). Order does not matter.
	function contrastRatio(first, second) {
		const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
		const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
		return (lighter + 0.05) / (darker + 0.05);
	}

	// Round down to 2 decimals, so the shown ratio is never higher than the real one.
	function formatRatio(ratio) {
		return `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;
	}

	// One short verdict for the pair, based on the strictest level it meets.
	function verdict(ratio) {
		if (ratio >= 7) return 'AAA';
		if (ratio >= 4.5) return 'AA';
		if (ratio >= 3) return 'AA large text only';
		return 'Fails';
	}

	/* ---------- Build the pickers ---------- */

	// Fill one fieldset with a row of radio swatches per ramp. All radios in a
	// fieldset share a name, so arrow keys move through every color in order.
	function buildPicker(fieldset, name) {
		const rows = new Map();
		for (const color of COLORS) {
			let row = rows.get(color.ramp);
			if (!row) {
				row = document.createElement('div');
				row.className = 'contrast-row';
				const rampName = document.createElement('span');
				rampName.className = 'contrast-row-name';
				// Hidden from screen readers: each swatch already says its ramp ("Blue 500").
				rampName.setAttribute('aria-hidden', 'true');
				rampName.textContent = color.ramp;
				const swatches = document.createElement('div');
				swatches.className = 'contrast-row-swatches';
				row.append(rampName, swatches);
				fieldset.append(row);
				rows.set(color.ramp, row);
			}

			const label = document.createElement('label');
			label.className = 'contrast-swatch';

			const input = document.createElement('input');
			input.type = 'radio';
			input.name = name;
			input.value = color.id;
			input.className = 'visually-hidden';

			// The visible color chip. The input before it lets CSS show focus and selection on it.
			const chip = document.createElement('span');
			chip.className = 'contrast-swatch-chip';
			chip.style.setProperty('--swatch', color.css);

			const text = document.createElement('span');
			text.className = 'visually-hidden';
			text.textContent = color.label;

			label.append(input, chip, text);
			row.lastElementChild.append(label);
		}
	}

	buildPicker(backgroundPicker, 'contrast-background');
	buildPicker(textPicker, 'contrast-text');

	/* ---------- State and render ---------- */

	// Start with the page's own body text pairing: neutral-950 on white.
	const state = { background: 'white', text: COLOR_BY_ID.has('neutral-950') ? 'neutral-950' : 'black' };

	function render() {
		const background = COLOR_BY_ID.get(state.background);
		const text = COLOR_BY_ID.get(state.text);
		const ratio = contrastRatio(background.rgb, text.rgb);

		// Check the selected radio in each picker and show its name in the legend.
		for (const [fieldset, color] of [[backgroundPicker, background], [textPicker, text]]) {
			const input = fieldset.querySelector(`input[value="${color.id}"]`);
			if (input) input.checked = true;
			fieldset.querySelector('.contrast-picker-value').textContent = color.label;
		}

		preview.style.setProperty('--contrast-background', background.css);
		preview.style.setProperty('--contrast-text', text.css);

		// textContent, never innerHTML: values come from the stylesheet, but this keeps it safe regardless.
		ratioOutput.replaceChildren();
		const value = document.createElement('span');
		value.className = 'contrast-ratio-value';
		value.textContent = formatRatio(ratio);
		const summary = document.createElement('span');
		summary.className = 'contrast-ratio-verdict';
		summary.textContent = verdict(ratio);
		ratioOutput.append(value, ' ', summary);

		tokensOutput.textContent = `background: ${background.css};\ncolor: ${text.css};`;

		// One table row per use. Pass and fail are written out and marked with a symbol,
		// so the result never relies on color alone (WCAG 1.4.1).
		levelsOutput.replaceChildren();
		for (const level of LEVELS) {
			const row = document.createElement('tr');
			const use = document.createElement('th');
			use.scope = 'row';
			use.textContent = level.use;
			row.append(use, resultCell(ratio, level.aa), resultCell(ratio, level.aaa));
			levelsOutput.append(row);
		}
	}

	// One table cell: "✓ Pass", "✗ Fail" or "Not defined" when WCAG has no level.
	function resultCell(ratio, threshold) {
		const cell = document.createElement('td');
		if (threshold === null) {
			const dash = document.createElement('span');
			dash.setAttribute('aria-hidden', 'true');
			dash.textContent = '—';
			const spoken = document.createElement('span');
			spoken.className = 'visually-hidden';
			spoken.textContent = 'Not defined';
			cell.append(dash, spoken);
			return cell;
		}
		const passes = ratio >= threshold;
		cell.dataset.result = passes ? 'pass' : 'fail';
		const symbol = document.createElement('span');
		symbol.setAttribute('aria-hidden', 'true');
		symbol.textContent = passes ? '✓ ' : '✗ ';
		cell.append(symbol, `${passes ? 'Pass' : 'Fail'} (${threshold}:1)`);
		return cell;
	}

	/* ---------- Events ---------- */

	// "change" fires once per new selection, by click or by arrow keys.
	backgroundPicker.addEventListener('change', (event) => {
		if (event.target instanceof HTMLInputElement && COLOR_BY_ID.has(event.target.value)) {
			state.background = event.target.value;
			render();
		}
	});

	textPicker.addEventListener('change', (event) => {
		if (event.target instanceof HTMLInputElement && COLOR_BY_ID.has(event.target.value)) {
			state.text = event.target.value;
			render();
		}
	});

	swapButton.addEventListener('click', () => {
		[state.background, state.text] = [state.text, state.background];
		render();
	});

	/* ---------- Start ---------- */

	checker.hidden = false;
	render();
})();
