/**
 * Square crop from the centre of an image, zoomed in by `zoom` (1 = whole short side),
 * returned as a JPEG data URL of at most `size` pixels. Keeps uploads small (WS-02: max. 2 MB).
 */
export async function cropImage(dataUrl: string, zoom: number, size = 800): Promise<string> {
	const img = new Image();
	img.src = dataUrl;
	await img.decode();
	const side = Math.min(img.naturalWidth, img.naturalHeight) / Math.max(1, zoom);
	const sx = (img.naturalWidth - side) / 2;
	const sy = (img.naturalHeight - side) / 2;
	const out = Math.min(size, Math.round(side));
	const canvas = document.createElement('canvas');
	canvas.width = out;
	canvas.height = out;
	const ctx = canvas.getContext('2d');
	if (!ctx) return dataUrl;
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(0, 0, out, out);
	ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
	return canvas.toDataURL('image/jpeg', 0.9);
}
