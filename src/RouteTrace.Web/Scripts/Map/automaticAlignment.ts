import { fitCalibration, type CalibrationModel } from "./imageCalibration.js";
import { projectImage, type ImageTransform, type Point } from "./imageTransform.js";
import { correspondences, type Match } from "./landmarks.js";

export interface Proposal { model: CalibrationModel; matches: Match[]; support: number }
const unreliable = "No reliable match. Check the area, zoom and map style, or use Calibrate image.";

function fit(matches: Match[], model: CalibrationModel, w: number, h: number) {
    return fitCalibration({ model, pairs: matches.map(m => ({
        image: m.image, map: [m.reference[0], -m.reference[1]], enabled: true,
    })) }, w, h);
}

function plausible(t: ImageTransform, w: number, h: number): boolean {
    const corners: Point[] = [[0, 0], [w, 0], [w, h], [0, h]];
    const p = corners.map(c => projectImage(c, t));
    const scales = p.map(([x, y], i) => {
        const [u, v] = p[(i + 1) % 4]!;
        return Math.hypot(u - x, v - y) / (i % 2 ? h : w);
    });
    const [a, b, c] = p as [Point, Point, Point, Point];
    return (b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0])
        && Math.min(...scales) >= .2 && Math.max(...scales) <= 5 && Math.max(...scales) < 2.5 * Math.min(...scales);
}

// Deterministic progressive sampling favours distinctive landmarks. Require
// independent support beyond the minimum points that determine each model.
export function align(image: ImageData, reference: ImageData, progress: (s: string) => void): Proposal {
    const candidates = correspondences(image, reference, progress);
    const { width: w, height: h } = image;
    const required = Math.max(10, Math.ceil(candidates.length * .25));
    if (candidates.length < required) throw new Error(unreliable);
    progress("Checking alignment and rejecting outliers…");
    let seed = 193;
    let winner: Proposal | undefined;
    for (const model of ["similarity", "affine", "projective"] as const) {
        const count = { similarity: 2, affine: 3, projective: 4 }[model];
        let best: Match[] = [];
        const inliers = (t: ImageTransform) => candidates.filter(m => {
            const [x, y] = projectImage(m.image, t);
            return Math.hypot(x - m.reference[0], y + m.reference[1]) < 4;
        });
        for (let attempt = 0; attempt < 700; attempt++) {
            const pool = Math.min(candidates.length, 12 + Math.floor(attempt / 3));
            const sample = new Set<Match>();
            while (sample.size < count) {
                seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
                sample.add(candidates[Math.floor(seed / 4294967296 * pool)]!);
            }
            try {
                const t = fit([...sample], model, w, h).transform;
                if (!plausible(t, w, h)) continue;
                const support = inliers(t);
                if (support.length > best.length) best = support;
                if (best.length > candidates.length * .9) break;
            } catch { /* A degenerate sample is not a candidate. */ }
        }
        if (best.length < required) continue;
        try {
            for (let i = 0; i < 3; i++) best = inliers(fit(best, model, w, h).transform);
            const result = fit(best, model, w, h);
            if (best.length < required || result.warnings.length || !plausible(result.transform, w, h)) continue;
            if (!winner || best.length > winner.matches.length * 1.15) winner = { model, matches: best, support: best.length };
        } catch { /* Reject unstable consensus. */ }
    }
    if (!winner) throw new Error(unreliable);
    const { matches } = winner;
    // Keep the editor usable by taking a spatially distributed subset.
    const chosen = [matches[0]!];
    const separation = (m: typeof matches[number]) => Math.min(...chosen.map(c =>
        Math.hypot(c.image[0] - m.image[0], c.image[1] - m.image[1])));
    while (chosen.length < Math.min(20, matches.length)) {
        chosen.push(matches.reduce((a, b) => separation(a) > separation(b) ? a : b));
    }
    const final = fit(chosen, winner.model, w, h);
    if (final.warnings.length || !plausible(final.transform, w, h)) throw new Error(unreliable);
    return { ...winner, matches: chosen };
}
