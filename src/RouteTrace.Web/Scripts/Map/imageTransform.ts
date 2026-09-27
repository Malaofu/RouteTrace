export type Point = [number, number];

// Image pixels use y down; projected map coordinates use y up.
// Omitted coefficients retain the PBI-110 similarity transform exactly.
export interface ImageTransform { a: number; b: number; tx: number; ty: number; c?: number; d?: number; g?: number; h?: number }

export function coefficients(t: ImageTransform): number[] {
    return [t.a, t.c ?? t.b, t.tx, t.b, t.d ?? -t.a, t.ty, t.g ?? 0, t.h ?? 0, 1];
}

export function validTransform(value: ImageTransform): boolean {
    const m = coefficients(value);
    if (!m.every(Number.isFinite)) return false;
    const x = value.a - value.tx * (value.g ?? 0), y = value.b - value.ty * (value.g ?? 0);
    const u = (value.c ?? value.b) - value.tx * (value.h ?? 0), v = (value.d ?? -value.a) - value.ty * (value.h ?? 0);
    const scale = Math.max(Math.hypot(x, y), Math.hypot(u, v));
    return scale >= 1e-6 && scale <= 1e8 && Math.abs(x * v - y * u) > scale * scale * 1e-8;
}

export function projectImage(point: Point, transform: ImageTransform): Point {
    const w = (transform.g ?? 0) * point[0] + (transform.h ?? 0) * point[1] + 1;
    return [(transform.a * point[0] + (transform.c ?? transform.b) * point[1] + transform.tx) / w,
        (transform.b * point[0] + (transform.d ?? -transform.a) * point[1] + transform.ty) / w];
}

export function unprojectImage(point: Point, transform: ImageTransform): Point {
    const x = point[0] - transform.tx, y = point[1] - transform.ty;
    const a = transform.a - point[0] * (transform.g ?? 0), b = transform.b - point[1] * (transform.g ?? 0);
    const c = (transform.c ?? transform.b) - point[0] * (transform.h ?? 0), d = (transform.d ?? -transform.a) - point[1] * (transform.h ?? 0);
    const determinant = a * d - b * c;
    return [(d * x - c * y) / determinant, (a * y - b * x) / determinant];
}

export function calibrateImage(p1: Point, p2: Point, q1: Point, q2: Point): ImageTransform {
    if (![...p1, ...p2, ...q1, ...q2].every(Number.isFinite)) throw new Error("Control points must be finite coordinates.");
    const x = p2[0] - p1[0];
    const y = p2[1] - p1[1];
    const dx = q2[0] - q1[0];
    const dy = q2[1] - q1[1];
    if (Math.hypot(x, y) < 2 || Math.hypot(dx, dy) < 1) throw new Error("Choose two distinct, well-separated points on both the image and map.");
    const denominator = x * x + y * y;
    const a = (x * dx - y * dy) / denominator;
    const b = (y * dx + x * dy) / denominator;
    const transform = { a, b, tx: q1[0] - a * p1[0] - b * p1[1], ty: q1[1] - b * p1[0] + a * p1[1] };
    if (!validTransform(transform)) throw new Error("The resulting scale is outside the supported range.");
    return transform;
}

export function refineImage(transform: ImageTransform, centre: Point, scaleFactor: number, angle: number): ImageTransform {
    const fixed = projectImage(centre, transform);
    if (transform.c !== undefined || transform.g !== undefined) {
        const cosine = scaleFactor * Math.cos(angle), sine = scaleFactor * Math.sin(angle);
        const dx = fixed[0] - cosine * fixed[0] + sine * fixed[1];
        const dy = fixed[1] - sine * fixed[0] - cosine * fixed[1];
        const c = transform.c ?? transform.b, d = transform.d ?? -transform.a;
        const g = transform.g ?? 0, h = transform.h ?? 0;
        const next = { a: cosine * transform.a - sine * transform.b + dx * g,
            b: sine * transform.a + cosine * transform.b + dy * g,
            c: cosine * c - sine * d + dx * h, d: sine * c + cosine * d + dy * h,
            tx: cosine * transform.tx - sine * transform.ty + dx,
            ty: sine * transform.tx + cosine * transform.ty + dy, g, h };
        if (!validTransform(next)) throw new Error("The resulting scale is outside the supported range.");
        return next;
    }
    const a = scaleFactor * (transform.a * Math.cos(angle) - transform.b * Math.sin(angle));
    const b = scaleFactor * (transform.a * Math.sin(angle) + transform.b * Math.cos(angle));
    const next = { a, b, tx: fixed[0] - a * centre[0] - b * centre[1], ty: fixed[1] - b * centre[0] + a * centre[1] };
    if (!validTransform(next)) throw new Error("The resulting scale is outside the supported range.");
    return next;
}

export function translateImage(t: ImageTransform, dx: number, dy: number): ImageTransform {
    return { ...t, a: t.a + dx * (t.g ?? 0), b: t.b + dy * (t.g ?? 0),
        ...(t.c === undefined ? {} : { c: t.c + dx * (t.h ?? 0), d: t.d! + dy * (t.h ?? 0) }),
        tx: t.tx + dx, ty: t.ty + dy };
}

export function validateExtent(t: ImageTransform, width: number, height: number): void {
    if (!validTransform(t) || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
        throw new Error("Alignment is singular or unstable. Spread the pairs across the image and check their matches.");
    const corners: Point[] = [[0, 0], [width, 0], [width, height], [0, height]];
    const denominators = corners.map(([x, y]) => 1 + (t.g ?? 0) * x + (t.h ?? 0) * y);
    if (Math.min(...denominators) <= .01 * Math.max(...denominators))
        throw new Error("Perspective crosses or approaches infinity inside the image. Check the corner pairs or use stretch/skew.");
    for (const p of corners) {
        const q = projectImage(p, t);
        const w = 1 + (t.g ?? 0) * p[0] + (t.h ?? 0) * p[1];
        const a = (t.a - q[0] * (t.g ?? 0)) / w, b = (t.b - q[1] * (t.g ?? 0)) / w;
        const c = ((t.c ?? t.b) - q[0] * (t.h ?? 0)) / w, d = ((t.d ?? -t.a) - q[1] * (t.h ?? 0)) / w;
        const scale = Math.max(Math.hypot(a, b), Math.hypot(c, d));
        if (!q.every(Number.isFinite) || q.some(v => Math.abs(v) > 2e8) || scale < 1e-6 || scale > 1e8
            || Math.abs(a * d - b * c) < scale * scale * 1e-5)
            throw new Error("Alignment is too stretched or outside the supported map extent. Check the pairs.");
    }
}
