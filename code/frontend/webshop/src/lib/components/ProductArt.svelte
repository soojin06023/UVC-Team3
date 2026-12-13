<script lang="ts">
	import { COLOURS } from '#lib/format.js';

	// A drawing of the product in its colour, with the customer's text or image in the print area.
	// Used instead of photos until the team has real product pictures (Product.imageUrl).
	let {
		type,
		colour,
		text = '',
		image = null,
		design = 'plain',
		size = 'md'
	}: {
		type: string;
		colour: string;
		text?: string | null;
		image?: string | null;
		design?: 'plain' | 'print' | 'festive';
		size?: 'sm' | 'md' | 'lg';
	} = $props();

	const fill = $derived(COLOURS[colour] ?? '#ffffff');
	const dark = $derived(colour === 'black' || colour === 'brown' || colour === 'red');
	const ink = $derived(dark ? '#ffffff' : '#a8255a');
	const outline = '#5a1f3d';

	// Print area per product type: x, y, width, height in the 200×200 viewBox
	const areas: Record<string, [number, number, number, number]> = {
		mug: [52, 70, 84, 60],
		frame: [55, 45, 90, 110],
		chocolate: [40, 70, 120, 75],
		shirt: [70, 78, 60, 50],
		cushion: [50, 55, 100, 90],
		plush: [72, 108, 56, 48],
		duvet: [45, 70, 110, 70],
		phonecase: [72, 60, 56, 80]
	};
	const area = $derived(areas[type] ?? [50, 50, 100, 100]);
	const shown = $derived((text ?? '').trim());
	const fontSize = $derived(Math.max(7, Math.min(16, (area[2] * 1.7) / Math.max(shown.length, 6))));
</script>

<svg class="art {size}" viewBox="0 0 200 200" role="img" aria-label="{colour} {type}">
	<defs>
		<clipPath id="print-{type}">
			<rect x={area[0]} y={area[1]} width={area[2]} height={area[3]} rx="6" />
		</clipPath>
	</defs>

	{#if type === 'mug'}
		<path d="M140 80 h14 a22 22 0 0 1 0 44 h-14" fill="none" stroke={outline} stroke-width="9" />
		<path d="M140 80 h14 a22 22 0 0 1 0 44 h-14" fill="none" stroke={fill} stroke-width="5" />
		<rect x="40" y="55" width="108" height="100" rx="10" fill={fill} stroke={outline} stroke-width="3" />
		<ellipse cx="94" cy="56" rx="54" ry="7" fill={dark ? '#00000033' : '#fbe3ee'} stroke={outline} stroke-width="3" />
	{:else if type === 'shirt'}
		<path
			d="M70 40 L45 52 L25 82 L48 94 L58 80 L58 165 L142 165 L142 80 L152 94 L175 82 L155 52 L130 40 Q100 62 70 40 Z"
			fill={fill}
			stroke={outline}
			stroke-width="3"
			stroke-linejoin="round"
		/>
	{:else if type === 'cushion'}
		<path
			d="M40 45 Q100 35 160 45 Q170 100 160 155 Q100 165 40 155 Q30 100 40 45 Z"
			fill={fill}
			stroke={outline}
			stroke-width="3"
		/>
	{:else if type === 'plush'}
		<circle cx="70" cy="48" r="16" fill={fill} stroke={outline} stroke-width="3" />
		<circle cx="130" cy="48" r="16" fill={fill} stroke={outline} stroke-width="3" />
		<circle cx="100" cy="72" r="38" fill={fill} stroke={outline} stroke-width="3" />
		<ellipse cx="100" cy="135" rx="44" ry="42" fill="#ffffff" stroke={outline} stroke-width="3" />
		<circle cx="86" cy="66" r="4" fill={outline} />
		<circle cx="114" cy="66" r="4" fill={outline} />
		<ellipse cx="100" cy="84" rx="9" ry="6" fill={outline} />
	{:else if type === 'frame'}
		<rect x="40" y="30" width="120" height="140" rx="4" fill={fill} stroke={outline} stroke-width="3" />
		<rect x="55" y="45" width="90" height="110" fill="#fff" stroke={outline} stroke-width="2" />
	{:else if type === 'chocolate'}
		<rect x="30" y="60" width="140" height="95" rx="6" fill={fill} stroke={outline} stroke-width="3" />
		{#if design !== 'plain' && !shown && !image}
			{#each [0, 1, 2, 3] as col (col)}
				{#each [0, 1] as row (row)}
					<circle cx={52 + col * 32} cy={88 + row * 38} r="12" fill="#5b3418" stroke="#3a1f0d" stroke-width="2" />
					<circle cx={49 + col * 32} cy={85 + row * 38} r="4" fill={row ? '#f7c6d9' : '#e9c08c'} />
				{/each}
			{/each}
		{/if}
		<path d="M30 60 L100 40 L170 60" fill="none" stroke={outline} stroke-width="3" />
		<path d="M90 44 q10 -16 20 0 q-10 10 -20 0z" fill="#e0457b" stroke={outline} stroke-width="2" />
	{:else if type === 'duvet'}
		<rect x="30" y="40" width="140" height="130" rx="8" fill={fill} stroke={outline} stroke-width="3" />
		<rect x="45" y="28" width="110" height="30" rx="10" fill="#fdeef4" stroke={outline} stroke-width="3" />
	{:else if type === 'phonecase'}
		<rect x="62" y="25" width="76" height="150" rx="16" fill={fill} stroke={outline} stroke-width="3" />
		<rect x="72" y="35" width="24" height="18" rx="5" fill={dark ? '#555' : '#ddd'} stroke={outline} stroke-width="2" />
	{:else}
		<rect x="40" y="40" width="120" height="120" rx="12" fill={fill} stroke={outline} stroke-width="3" />
	{/if}

	{#if image}
		<image
			href={image}
			x={area[0]}
			y={area[1]}
			width={area[2]}
			height={area[3]}
			preserveAspectRatio="xMidYMid slice"
			clip-path="url(#print-{type})"
		/>
	{:else if shown}
		<text
			x={area[0] + area[2] / 2}
			y={area[1] + area[3] / 2}
			text-anchor="middle"
			dominant-baseline="middle"
			font-size={fontSize}
			font-weight="700"
			fill={ink}
			font-family="Georgia, serif">{shown}</text
		>
	{:else if design === 'print' && type !== 'chocolate'}
		{#each [[0.25, 0.3, '#e0457b'], [0.7, 0.35, '#2f80ed'], [0.45, 0.72, '#e0457b'], [0.85, 0.8, '#f2994a']] as [fx, fy, c], i (i)}
			{@const cx = area[0] + area[2] * Number(fx)}
			{@const cy = area[1] + area[3] * Number(fy)}
			{#each [0, 72, 144, 216, 288] as angle (angle)}
				<ellipse {cx} cy={cy - 7} rx="5" ry="8" fill={String(c)} transform="rotate({angle} {cx} {cy})" opacity="0.9" />
			{/each}
			<circle {cx} {cy} r="4" fill="#f2c94c" />
		{/each}
	{:else if design === 'festive'}
		{#if type === 'plush'}
			<path d="M66 44 Q100 0 134 44 Z" fill="#d63a3a" stroke={outline} stroke-width="2.5" />
			<rect x="62" y="40" width="76" height="10" rx="5" fill="#fff" stroke={outline} stroke-width="2" />
			<circle cx="100" cy="14" r="7" fill="#fff" stroke={outline} stroke-width="2" />
			<path d="M70 102 Q100 118 130 102 L132 112 Q100 128 68 112 Z" fill="#2e8b57" stroke={outline} stroke-width="2" />
		{:else if type !== 'chocolate'}
			{#each [[0.2, 0.3], [0.55, 0.25], [0.85, 0.45], [0.35, 0.75], [0.72, 0.8]] as [fx, fy], i (i)}
				{@const cx = area[0] + area[2] * fx}
				{@const cy = area[1] + area[3] * fy}
				<g stroke="#fff" stroke-width="2" stroke-linecap="round">
					<line x1={cx - 7} y1={cy} x2={cx + 7} y2={cy} />
					<line x1={cx} y1={cy - 7} x2={cx} y2={cy + 7} />
					<line x1={cx - 5} y1={cy - 5} x2={cx + 5} y2={cy + 5} />
					<line x1={cx - 5} y1={cy + 5} x2={cx + 5} y2={cy - 5} />
				</g>
			{/each}
		{:else}
			<text x="100" y="112" text-anchor="middle" font-size="18" fill="#fff" font-family="Georgia, serif" font-style="italic">Merry Christmas</text>
		{/if}
	{:else if type !== 'chocolate'}
		<rect
			x={area[0]}
			y={area[1]}
			width={area[2]}
			height={area[3]}
			rx="6"
			fill="none"
			stroke={dark ? '#ffffff88' : '#e9a9c5'}
			stroke-dasharray="5 4"
			stroke-width="2"
		/>
	{/if}
</svg>

<style>
	.art {
		display: block;
		width: 100%;
		height: auto;
	}
	.sm {
		max-width: 72px;
	}
	.md {
		max-width: 220px;
	}
	.lg {
		max-width: 380px;
	}
</style>
