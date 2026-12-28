export type Pixel = [number, number];
export interface Trace {
    points: Pixel[];
    loop: boolean;
    issue?: string;
    markers?: Pixel[];
}

// Zhang-Suen thinning on a padded grid keeps strokes at the image boundary.
// Deletions within each half-pass are simultaneous.
function thin(grid: Uint8Array, stride: number) {
    const offsets = [-stride, 1-stride, 1, stride+1, stride, stride-1, -1, -stride-1];
    const active = new Int32Array(grid.length);
    let count = 0;
    for (let p = 0; p < grid.length; p++) if (grid[p]) active[count++] = p;
    const ring = new Uint8Array(8);
    let changed;
    do {
        changed = false;
        for (const phase of [0, 1]) {
            let kept = 0;
            for (let i = 0; i < count; i++) {
                const p = active[i]!;
                let neighbours = 0, runs = 0;
                for (let j = 0; j < 8; j++) {
                    ring[j] = Number(!!grid[p + offsets[j]!]);
                    neighbours += ring[j]!;
                }
                for (let j = 0; j < 8; j++) if (!ring[j] && ring[(j+1)%8]) runs++;
                const north = ring[0], east = ring[2], south = ring[4], west = ring[6];
                const protectedEdge = phase ? north && west && (east || south) : east && south && (north || west);
                if (runs === 1 && neighbours >= 2 && neighbours <= 6 && !protectedEdge) {
                    grid[p] = 2;
                    changed = true;
                } else active[kept++] = p;
            }
            if (kept !== count) {
                for (let p = 0; p < grid.length; p++) if (grid[p] === 2) grid[p] = 0;
                count = kept;
            }
        }
    } while (changed);
    return active.subarray(0, count);
}

export function extract(mask: Uint8Array, width: number, height: number, gap: number): Trace {
    const stride = width + 2;
    const grid = new Uint8Array(stride * (height + 2));
    for (let y = 0; y < height; y++) grid.set(mask.subarray(y*width, (y+1)*width), (y+1)*stride+1);
    const nodes = thin(grid, stride);
    const pixel = (p: number): Pixel => [p % stride - .5, Math.floor(p / stride) - .5];
    const fail = (issue: string, ids: number[] = []): Trace =>
        ({ issue, points: [], loop: false, markers: ids.slice(0, 100).map(pixel) });
    function adjacent(p: number) {
        const result: number[] = [];
        for (const x of [-1, 1]) {
            if (grid[p+x]) result.push(p+x);
            if (grid[p+x*stride]) result.push(p+x*stride);
            // Diagonals alongside an orthogonal step would create false triangles.
            for (const y of [-stride, stride]) {
                if (grid[p+x+y] && !grid[p+x] && !grid[p+y]) result.push(p+x+y);
            }
        }
        return result;
    }
    const ends: number[] = [], forks: number[] = [];
    let total = 0, first = 0;
    for (const p of nodes) {
        const degree = adjacent(p).length;
        if (!degree) continue;
        first ||= p;
        total++;
        if (degree === 1) ends.push(p);
        if (degree > 2) forks.push(p);
    }
    if (forks.length) return fail("Branch or crossing detected. Review the mask before ordering.", forks);
    if (!total) return fail("No continuous line found. Review the mask.");
    const links = new Map<number, number>();
    // Only bridge mutually unique, facing endpoints. Never choose between alternatives.
    const options = new Map<number, number>();
    const tips = new Set(ends);
    for (const p of ends) {
        const [x,y] = pixel(p), [a,b] = pixel(adjacent(p)[0]!);
        for (let dx = -gap-1; dx <= gap+1; dx++) for (let dy = -gap-1; dy <= gap+1; dy++) {
            const distance = Math.hypot(dx, dy);
            if (distance < 2 || distance > gap+1 || dx*(x-a)+dy*(y-b) <= 0) continue;
            const q = p + dx + dy*stride;
            if (!tips.has(q) || pixel(q)[0] !== x+dx) continue;
            const [u,v] = pixel(adjacent(q)[0]!);
            if (dx*(u-x-dx)+dy*(v-y-dy) <= 0) continue;
            if (options.has(p)) return fail("Several possible gap connections. Review the mask.", ends);
            options.set(p, q);
        }
    }
    for (const [p,q] of options) if (options.get(q) === p) links.set(p,q);
    // A gap can conceal a crossing. Reject bridges that meet another stroke
    // or an earlier bridge, including at a diagonal between pixel centres.
    const filled = new Set<number>();
    for (const [p,q] of links) {
        if (p > q) continue;
        const [x,y] = pixel(p), [u,v] = pixel(q);
        const steps = Math.max(Math.abs(u-x), Math.abs(v-y));
        const bridge: number[] = [];
        for (let i = 1; i < steps; i++) {
            const k = p + Math.round((u-x)*i/steps) + stride*Math.round((v-y)*i/steps);
            for (const dy of [-stride,0,stride]) for (const dx of [-1,0,1]) {
                const other = k+dy+dx;
                if (other !== p && other !== q && (grid[other] || filled.has(other))) {
                    return fail("Possible crossing in a gap. Review the mask.", [p,q]);
                }
            }
            bridge.push(k);
        }
        for (const k of bridge) filled.add(k);
    }
    const free = ends.filter(p => !links.has(p));
    if (free.length > 2) return fail("Disconnected sections. Review the gaps in the mask.", free);
    const start = free[0] ?? first;
    const points: Pixel[] = [];
    let previous = 0, current = start;
    do {
        points.push(pixel(current));
        const next = adjacent(current).find(q => q !== previous) ?? links.get(current);
        if (!next || next === previous) break;
        previous = current;
        current = next;
    } while (current !== start && points.length < total);
    if (points.length !== total) return fail("Multiple separate paths. Review the mask.", free);
    return { points, loop: !free.length };
}

// Iterative Douglas-Peucker. Keep the chosen start fixed even on a closed loop.
export function order(trace: Trace, start: number, reverse: boolean, tolerance: number): Pixel[] {
    const n = trace.points.length;
    if (n < 2) return [];
    const line = trace.loop ? trace.points.slice(start).concat(trace.points.slice(0,start)) : trace.points.slice();
    if (trace.loop) line.push(line[0]!);
    if (reverse) line.reverse();
    const keep = new Uint8Array(line.length);
    keep[0] = keep[line.length-1] = 1;
    const stack = [[0,line.length-1] as Pixel];
    while (stack.length) {
        const [i,j] = stack.pop()!;
        const [x,y] = line[i]!, [u,v] = line[j]!;
        const dx = u-x, dy = v-y;
        let worst = tolerance*tolerance, split = 0;
        for (let k = i+1; k < j; k++) {
            const a = line[k]![0]-x, b = line[k]![1]-y;
            const t = Math.min(1, Math.max(0, (a*dx+b*dy)/(dx*dx+dy*dy || 1)));
            const error = (a-t*dx)**2 + (b-t*dy)**2;
            if (error > worst) { worst = error; split = k; }
        }
        if (split) {
            keep[split] = 1;
            stack.push([i,split], [split,j]);
        }
    }
    const simplified = line.filter((_,i) => keep[i]);
    return trace.loop && simplified.length < 4 ? line : simplified;
}
