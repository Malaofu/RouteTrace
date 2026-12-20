import type { Point } from "./imageTransform.js";

interface Feature { point: Point; vector: Float32Array }
export interface Match { image: Point; reference: Point; ratio: number }

// A repeated pattern can look unique after resampling. Check translation
// ambiguity on the original pixels before building the pyramid.
function periodic(gray: Float32Array, width: number, height: number): boolean {
    const points: number[] = [];
    let edges = 0;
    for (let y = 1; y < height * .65; y++) for (let x = 1; x < width * .65; x++) {
        const i = y * width + x;
        if (Math.abs(gray[i]! - gray[i - 1]!) + Math.abs(gray[i]! - gray[i - width]!) <= 12) continue;
        if (++edges % 31 === 0) points.push(i);
    }
    if (points.length < 20) return false;
    for (const axis of [1, width]) {
        const limit = Math.min(256, (axis === 1 ? width : height) / 3);
        for (let shift = 8; shift <= limit; shift++) {
            let mismatch = 0;
            for (const i of points) {
                const j = i + shift * axis;
                if (Math.abs(gray[i]! - gray[j]!) + Math.abs(gray[i - 1]! - gray[j - 1]!)
                    + Math.abs(gray[i - width]! - gray[j - width]!) > 24) mismatch++;
                if (mismatch > points.length * .06) break;
            }
            if (mismatch <= points.length * .06) return true;
        }
    }
    return false;
}

// Sample a pyramid so a screenshot and the map need not share a pixel density.
function features(pixels: ImageData): Feature[] {
    const source = new OffscreenCanvas(pixels.width, pixels.height);
    source.getContext("2d")!.putImageData(pixels, 0, 0);
    const result: Feature[] = [];
    for (const scale of [1, .8, .64, .5, .4, .32]) {
        const w = Math.round(pixels.width * scale), h = Math.round(pixels.height * scale);
        if (Math.min(w, h) < 85) break;
        const context = new OffscreenCanvas(w, h).getContext("2d")!;
        context.drawImage(source, 0, 0, w, h);
        const { data } = context.getImageData(0, 0, w, h);
        const gray = new Float32Array(w * h);
        const excluded = new Uint8Array(w * h);
        for (let i = 0; i < gray.length; i++) {
            const r = data[i * 4]!, g = data[i * 4 + 1]!, b = data[i * 4 + 2]!;
            gray[i] = (r + 2 * g + b) / 4;
            // Avoid using the coloured route stroke or the edges of a photo as landmarks.
            if (data[i * 4 + 3]! < 240 || Math.max(r, g, b) - Math.min(r, g, b) > 105) excluded[i] = 1;
        }
        if (scale === 1 && periodic(gray, w, h)) return [];
        const dx = new Float32Array(w * h), dy = new Float32Array(w * h);
        for (let i = w + 1; i < gray.length - w - 1; i++) {
            if (excluded[i] || excluded[i - 1] || excluded[i + 1] || excluded[i - w] || excluded[i + w]) continue;
            dx[i] = gray[i + 1]! - gray[i - 1]!;
            dy[i] = gray[i + w]! - gray[i - w]!;
        }

        // Retain the strongest two-directional corner per cell (structure tensor).
        const candidates: { x: number; y: number; score: number }[] = [];
        for (let top = 17; top < h - 17; top += 16) for (let left = 17; left < w - 17; left += 16) {
            let best = { x: 0, y: 0, score: 800 };
            for (let y = top; y < Math.min(h - 17, top + 16); y++) {
                for (let x = left; x < Math.min(w - 17, left + 16); x++) {
                    const i = y * w + x;
                    if (Math.abs(dx[i]!) + Math.abs(dy[i]!) < 12) continue;
                    let a = 0, b = 0, c = 0;
                    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
                        const j = i + v * w + u, gx = dx[j]!, gy = dy[j]!;
                        a += gx * gx; b += gy * gy; c += gx * gy;
                    }
                    const score = (a * b - c * c) / (a + b);
                    if (score > best.score) best = { x, y, score };
                }
            }
            if (best.x) candidates.push(best);
        }
        candidates.sort((a, b) => b.score - a.score);
        for (const { x, y } of candidates.slice(0, 260)) {
            // Bilinear spatial voting in a 4x4 grid of signed gradient histograms.
            const vector = new Float32Array(64);
            for (let v = -16; v <= 16; v++) for (let u = -16; u <= 16; u++) {
                const j = (y + v) * w + x + u;
                const gx = dx[j]!, gy = dy[j]!;
                if (!gx && !gy) continue;
                const sx = u / 8 + 1.5, sy = v / 8 + 1.5;
                for (let row = Math.floor(sy); row <= Math.floor(sy) + 1; row++) {
                    for (let col = Math.floor(sx); col <= Math.floor(sx) + 1; col++) {
                        if (row < 0 || col < 0 || row > 3 || col > 3) continue;
                        const weight = (1 - Math.abs(sx - col)) * (1 - Math.abs(sy - row));
                        const k = (row * 4 + col) * 4;
                        vector[k + Number(gx < 0)]! += Math.abs(gx) * weight;
                        vector[k + 2 + Number(gy < 0)]! += Math.abs(gy) * weight;
                    }
                }
            }
            const norm = Math.hypot(...vector);
            for (let i = 0; i < vector.length; i++) vector[i]! /= norm;
            result.push({ point: [(x + .5) * pixels.width / w, (y + .5) * pixels.height / h], vector });
        }
    }
    return result;
}

export function correspondences(image: ImageData, reference: ImageData, progress: (text: string) => void): Match[] {
    const left = features(image);
    progress("Finding map landmarks…");
    const right = features(reference);
    progress("Comparing landmarks…");
    const matches: Match[] = [];
    for (const a of left) {
        let best = Infinity, second = Infinity;
        let nearest: Point | undefined;
        for (const b of right) {
            let distance = 0;
            for (let k = 0; k < 64; k++) {
                const diff = a.vector[k]! - b.vector[k]!;
                distance += diff * diff;
            }
            if (distance >= second) continue;
            const distinct = !nearest || Math.hypot(nearest[0] - b.point[0], nearest[1] - b.point[1]) > 8;
            if (distance < best) {
                if (distinct) second = best;
                best = distance;
                nearest = b.point;
            } else if (distinct) second = distance;
        }
        if (nearest && best < .42 && best < second * .75)
            matches.push({ image: a.point, reference: nearest, ratio: best / second });
    }
    // A landmark repeated across pyramid levels contributes a single vote.
    const distinct: Match[] = [];
    for (const m of matches.sort((a, b) => a.ratio - b.ratio)) {
        if (distinct.some(d => Math.hypot(d.image[0] - m.image[0], d.image[1] - m.image[1]) < 12 ||
            Math.hypot(d.reference[0] - m.reference[0], d.reference[1] - m.reference[1]) < 12)) continue;
        distinct.push(m);
        if (distinct.length === 160) break;
    }
    return distinct;
}
