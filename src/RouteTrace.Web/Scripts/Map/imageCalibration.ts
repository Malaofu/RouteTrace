import { projectImage, unprojectImage, validateExtent, type ImageTransform, type Point } from "./imageTransform.js";

export type CalibrationModel = "similarity" | "affine" | "projective";
export interface ControlPair { image?: Point; map?: Point; enabled: boolean }
export interface Calibration { model: CalibrationModel; pairs: ControlPair[] }
export interface FitResult { transform: ImageTransform; residuals: Array<number | null>; rms: number; warnings: string[] }

export function validCalibration(value: Calibration): boolean {
    const point = (p: Point | undefined): boolean => p === undefined || (Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
    return value !== null && ["similarity", "affine", "projective"].includes(value.model) && Array.isArray(value.pairs)
        && value.pairs.every(p => p !== null && typeof p.enabled === "boolean" && point(p.image) && point(p.map));
}

function normalise(points: Point[]): { points: Point[]; centre: Point; scale: number } {
    const centre: Point = [0, 0];
    points.forEach(p => { centre[0] += p[0] / points.length; centre[1] += p[1] / points.length; });
    const scale = Math.sqrt(points.reduce((sum, p) => sum + (p[0] - centre[0]) ** 2 + (p[1] - centre[1]) ** 2, 0) / points.length);
    if (!Number.isFinite(scale) || scale < 1) throw new Error("Choose distinct, well-separated points on both the image and map.");
    return { centre, scale, points: points.map(p => [(p[0] - centre[0]) / scale, (p[1] - centre[1]) / scale]) };
}

// Reorthogonalised QR avoids squaring the condition number through normal equations.
function leastSquares(rows: number[][], values: number[]): number[] {
    const count = rows[0]!.length;
    const columns = Array.from({ length: count }, (_, j) => rows.map(row => row[j]!));
    const r = Array.from({ length: count }, () => Array<number>(count).fill(0));
    const rhs: number[] = [];
    let largest = 0;
    for (let j = 0; j < count; j++) {
        const column = columns[j]!;
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i < j; i++) {
            const q = columns[i]!;
            const dot = column.reduce((sum, v, k) => sum + v * q[k]!, 0);
            r[i]![j]! += dot;
            column.forEach((v, k) => { column[k] = v - dot * q[k]!; });
        }
        const norm = Math.sqrt(column.reduce((sum, v) => sum + v * v, 0));
        largest = Math.max(largest, norm);
        if (norm < largest * 1e-7 || !Number.isFinite(norm))
            throw new Error("Pairs are degenerate or unstable. Use non-collinear landmarks spread across both views; perspective needs four in general position.");
        r[j]![j] = norm;
        column.forEach((v, k) => { column[k] = v / norm; });
        rhs[j] = column.reduce((sum, v, k) => sum + v * values[k]!, 0);
    }
    const answer = Array<number>(count).fill(0);
    for (let i = count - 1; i >= 0; i--) {
        let value = rhs[i]!;
        for (let j = i + 1; j < count; j++) value -= r[i]![j]! * answer[j]!;
        answer[i] = value / r[i]![i]!;
    }
    return answer;
}

function multiply(a: number[], b: number[]): number[] {
    return Array.from({ length: 9 }, (_, index) => {
        const row = Math.floor(index / 3), column = index % 3;
        return a[row * 3]! * b[column]! + a[row * 3 + 1]! * b[column + 3]! + a[row * 3 + 2]! * b[column + 6]!;
    });
}

export function fitCalibration(calibration: Calibration, width: number, height: number): FitResult {
    if (!validCalibration(calibration)) throw new Error("Control points must be finite coordinates and the alignment model must be supported.");
    const pairs = calibration.pairs.filter(p => p.enabled);
    const minimum = { similarity: 2, affine: 3, projective: 4 }[calibration.model];
    if (pairs.length < minimum || pairs.some(p => !p.image || !p.map))
        throw new Error(`Choose ${minimum} complete image/map pairs at minimum. Complete or exclude unfinished pairs.`);
    const source = normalise(pairs.map(p => p.image!)), target = normalise(pairs.map(p => p.map!));
    const rows: number[][] = [], values: number[] = [];
    source.points.forEach(([x, y], i) => {
        const [u, v] = target.points[i]!;
        if (calibration.model === "similarity") rows.push([x, y, 1, 0], [-y, x, 0, 1]);
        else if (calibration.model === "affine") rows.push([x, y, 1, 0, 0, 0], [0, 0, 0, x, y, 1]);
        else rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]);
        values.push(u, v);
    });
    const fit = leastSquares(rows, values);
    const m = calibration.model === "similarity" ? [fit[0]!, fit[1]!, fit[2]!, fit[1]!, -fit[0]!, fit[3]!, 0, 0, 1]
        : [...fit.slice(0, 6), fit[6] ?? 0, fit[7] ?? 0, 1];
    const s = source.scale, t = target.scale;
    const matrix = multiply([t, 0, target.centre[0], 0, t, target.centre[1], 0, 0, 1],
        multiply(m, [1 / s, 0, -source.centre[0] / s, 0, 1 / s, -source.centre[1] / s, 0, 0, 1]));
    const n = matrix.map(v => v / matrix[8]!);
    const transform: ImageTransform = { a: n[0]!, b: n[3]!, tx: n[2]!, ty: n[5]! };
    if (calibration.model !== "similarity") Object.assign(transform, { c: n[1], d: n[4], g: n[6], h: n[7] });
    validateExtent(transform, width, height);
    const residuals = calibration.pairs.map(p => p.image && p.map ? Math.hypot(...unprojectImage(p.map, transform).map((v, i) => v - p.image![i]!)) : null);
    const used = residuals.filter((r, i): r is number => calibration.pairs[i]!.enabled && r !== null);
    if (used.some(r => !Number.isFinite(r))) throw new Error("A control point maps to infinity. Check its match.");
    const rms = Math.sqrt(used.reduce((sum, r) => sum + r * r, 0) / used.length);
    const warnings: string[] = [];
    const xs = pairs.map(p => p.image![0]), ys = pairs.map(p => p.image![1]);
    const covariance = source.points.reduce((sum, [x, y]) => sum + x * y, 0);
    const xx = source.points.reduce((sum, [x]) => sum + x * x, 0), yy = source.points.reduce((sum, [, y]) => sum + y * y, 0);
    if ((Math.max(...xs) - Math.min(...xs)) < width * .4 || (Math.max(...ys) - Math.min(...ys)) < height * .4
        || (pairs.length > 2 && (xx * yy - covariance ** 2) / pairs.length ** 2 < .01))
        warnings.push("Poorly distributed pairs: add landmarks near other edges and corners.");
    if (used.some(r => r > 8)) warnings.push("Conflicting pairs or unsuitable model: inspect the largest fit errors, repair or explicitly exclude pairs.");
    // Do not discard outliers: every enabled pair contributes to the fit.
    return { transform, residuals, rms, warnings };
}

export function fitErrors(calibration: Calibration, transform: ImageTransform): Array<number | null> {
    return calibration.pairs.map(p => p.image && p.map && projectImage(p.image, transform).every(Number.isFinite)
        ? Math.hypot(...unprojectImage(p.map, transform).map((v, i) => v - p.image![i]!)) : null);
}
