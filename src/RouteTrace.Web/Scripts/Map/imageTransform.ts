export type Point = [number, number];

// Image pixels use y down; projected map coordinates use y up.
export interface ImageTransform { a: number; b: number; tx: number; ty: number }

export function validTransform(value: ImageTransform): boolean {
    const scale = Math.hypot(value.a, value.b);
    return [value.a, value.b, value.tx, value.ty].every(Number.isFinite) && scale >= 1e-6 && scale <= 1e8;
}

export function projectImage(point: Point, transform: ImageTransform): Point {
    return [transform.a * point[0] + transform.b * point[1] + transform.tx,
        transform.b * point[0] - transform.a * point[1] + transform.ty];
}

export function unprojectImage(point: Point, transform: ImageTransform): Point {
    const x = point[0] - transform.tx;
    const y = point[1] - transform.ty;
    const denominator = transform.a ** 2 + transform.b ** 2;
    return [(transform.a * x + transform.b * y) / denominator,
        (transform.b * x - transform.a * y) / denominator];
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
    const a = scaleFactor * (transform.a * Math.cos(angle) - transform.b * Math.sin(angle));
    const b = scaleFactor * (transform.a * Math.sin(angle) + transform.b * Math.cos(angle));
    const next = { a, b, tx: fixed[0] - a * centre[0] - b * centre[1], ty: fixed[1] - b * centre[0] + a * centre[1] };
    if (!validTransform(next)) throw new Error("The resulting scale is outside the supported range.");
    return next;
}
