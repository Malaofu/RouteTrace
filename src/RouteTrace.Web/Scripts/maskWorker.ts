// Pick a frequent, saturated colour. Weight chroma to avoid pale water and land fills.
function suggest(pixels: Uint8ClampedArray): number | undefined {
    const bins = new Float64Array(4096);
    let best = 0, winner = -1;
    for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!;
        const chroma = Math.max(r,g,b) - Math.min(r,g,b);
        if (chroma < 145 || pixels[i + 3]! < 128) continue;
        const key = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4);
        const score = bins[key] = bins[key]! + chroma ** 3;
        if (score > best) { best = score; winner = key; }
    }
    if (winner < 0) return undefined;
    // Use the bin mean so the sample does not depend on the last pixel scanned.
    let red = 0, green = 0, blue = 0, count = 0;
    for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i]!, g = pixels[i + 1]!, b = pixels[i + 2]!;
        if (pixels[i + 3]! < 128 || (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4) !== winner) continue;
        red += r;
        green += g;
        blue += b;
        count++;
    }
    return (Math.round(red / count) << 16) | (Math.round(green / count) << 8) | Math.round(blue / count);
}

// Mark each eight-connected component once and discard only small islands.
function clean(mask: Uint8Array, width: number, minimum: number) {
    if (!minimum) return;
    const queue = new Int32Array(mask.length);
    for (let start = 0; start < mask.length; start++) {
        if (mask[start] !== 1) continue;
        queue[0] = start;
        mask[start] = 2;
        let size = 1;
        for (let j = 0; j < size; j++) {
            const p = queue[j]!, x = p % width;
            for (let row = p - width; row <= p + width; row += width) {
                for (let k = row - Number(x > 0); k <= row + Number(x < width - 1); k++) {
                    if (mask[k] !== 1) continue;
                    mask[k] = 2;
                    queue[size++] = k;
                }
            }
        }
        if (size < minimum) for (let j = 0; j < size; j++) mask[queue[j]!] = 0;
    }
}

self.onmessage = ({ data }: MessageEvent<{ image: ImageData; colour?: number; tolerance: number; minimum: number }>) => {
    const { image, tolerance, minimum } = data;
    const pixels = image.data;
    const colour = data.colour ?? suggest(pixels);
    const mask = new Uint8Array(image.width * image.height);
    if (colour !== undefined) {
        const r = colour >> 16, g = (colour >> 8) & 255, b = colour & 255;
        // Distance in RGB plus a chroma check so shadows remain eligible.
        const chroma = Math.max(r,g,b) - Math.min(r,g,b);
        for (let p = 0; p < mask.length; p++) {
            const i = p * 4;
            if (pixels[i + 3]! < 128) continue;
            const dr = pixels[i]! - r, dg = pixels[i + 1]! - g, db = pixels[i + 2]! - b;
            const shift = chroma > 60 ? (dr + dg + db) / 3 : 0;
            if (Math.abs(shift) <= tolerance * 2 &&
                (dr-shift)**2 + (dg-shift)**2 + (db-shift)**2 <= (tolerance * 1.52)**2) mask[p] = 1;
        }
        clean(mask, image.width, minimum);
    }
    let count = 0;
    for (let i = 0; i < mask.length; i++) if (mask[i]) { mask[i] = 1; count++; }
    self.postMessage({ mask, colour, count }, { transfer: [mask.buffer] });
};
