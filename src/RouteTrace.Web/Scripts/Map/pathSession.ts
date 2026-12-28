import { order, type Pixel, type Trace } from "./centreline.js";

export function setupPath(host: HTMLElement, image: HTMLImageElement, editMask: HTMLButtonElement, signal: AbortSignal, update: (pixels: Pixel[]) => void) {
    const dialog = host.querySelector<HTMLDialogElement>("[data-path]")!;
    const open = host.querySelector<HTMLButtonElement>("[data-path-open]")!;
    const canvas = dialog.querySelector("canvas")!;
    const ctx = canvas.getContext("2d")!;
    const status = dialog.querySelector("p[role=status]")!;
    const gap = dialog.querySelector<HTMLSelectElement>("[data-gap]")!;
    const simplify = dialog.querySelector<HTMLSelectElement>("[data-simplify]")!;
    const reverse = dialog.querySelector<HTMLButtonElement>("[data-reverse]")!;
    const accept = dialog.querySelector<HTMLButtonElement>("[data-confirm]")!;
    let input: { mask: Uint8Array; width: number; height: number } | undefined;
    let worker: Worker | undefined, trace: Trace | undefined;
    let start = 0, backwards = false;
    let path: Pixel[] = [];
    let saved: { pixels: Pixel[]; start: number; backwards: boolean; gap: string; tolerance: string } | undefined;

    function draw() {
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "rgba(0,0,0,.52)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const unit = Math.max(canvas.width, canvas.height) / 400;
        const dot = ([x,y]: Pixel, colour: string) => {
            ctx.fillStyle = colour;
            ctx.beginPath();
            ctx.arc(x, y, 5*unit, 0, 2*Math.PI);
            ctx.fill();
            ctx.strokeStyle = "#132235";
            ctx.lineWidth = unit;
            ctx.stroke();
        };
        path = [];
        accept.disabled = reverse.disabled = true;
        if (!trace) return;
        if (trace.issue) {
            for (const point of trace.markers ?? []) dot(point, "#ffae42");
            status.textContent = trace.issue;
            return;
        }
        path = order(trace, start, backwards, Number(simplify.value));
        if (!path.length) return;
        accept.disabled = reverse.disabled = false;
        ctx.beginPath();
        for (const [x,y] of path) ctx.lineTo(x,y);
        ctx.strokeStyle = "#4feaff";
        ctx.lineWidth = 2*unit;
        ctx.stroke();
        // Place the arrow far enough along the route to clear the start marker.
        const [x,y] = path[0]!;
        const tip = path.find(([a,b]) => Math.hypot(a-x,b-y) > 18*unit) ?? path[1]!;
        const angle = Math.atan2(tip[1]-y,tip[0]-x);
        const distance = Math.min(20*unit, Math.hypot(tip[0]-x,tip[1]-y));
        ctx.save();
        ctx.translate(x + distance*Math.cos(angle), y + distance*Math.sin(angle));
        ctx.rotate(angle);
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.moveTo(6*unit,0);
        ctx.lineTo(-5*unit,5*unit);
        ctx.lineTo(-5*unit,-5*unit);
        ctx.fill();
        ctx.restore();
        dot(path[0]!, "#55ed88");
        status.textContent = (trace.loop ? "Loop" : "Open line") + " · " + path.length + " points · session only";
    }

    function stop() {
        worker?.terminate();
        worker = undefined;
    }
    function run() {
        stop();
        trace = undefined;
        draw();
        status.textContent = "Finding the centreline…";
        const failed = () => {
            stop();
            status.textContent = "Could not extract a line. Try a cleaner mask.";
        };
        try {
            const job = worker = new Worker(new URL("./traceWorker.js", import.meta.url));
            job.onerror = () => { if (worker === job) failed(); };
            job.onmessage = (event: MessageEvent<Trace>) => {
                if (worker !== job) return;
                stop();
                trace = event.data;
                draw();
            };
            job.postMessage({ ...input, gap: Number(gap.value) });
        } catch { failed(); }
    }
    open.addEventListener("click", () => {
        if (!input) return;
        canvas.width = input.width;
        canvas.height = input.height;
        start = saved?.start ?? 0;
        backwards = saved?.backwards ?? false;
        gap.value = saved?.gap ?? "2";
        simplify.value = saved?.tolerance ?? "1";
        dialog.showModal();
        run();
    }, { signal });
    gap.addEventListener("change", () => { start = 0; run(); }, { signal });
    simplify.addEventListener("change", draw, { signal });
    reverse.addEventListener("click", () => { backwards = !backwards; draw(); }, { signal });
    canvas.addEventListener("click", e => {
        if (!trace?.points.length) return;
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX-rect.left)*canvas.width/rect.width;
        const y = (e.clientY-rect.top)*canvas.height/rect.height;
        const points = trace.points;
        const distance = (i: number) => Math.hypot(points[i]![0]-x,points[i]![1]-y);
        if (trace.loop) {
            start = 0;
            for (let i = 1; i < points.length; i++) if (distance(i) < distance(start)) start = i;
        } else backwards = distance(points.length-1) < distance(0);
        draw();
    }, { signal });
    accept.addEventListener("click", () => {
        const pixels = path.map(([x,y]): Pixel => [x * image.naturalWidth / canvas.width, y * image.naturalHeight / canvas.height]);
        saved = { pixels, start, backwards, gap: gap.value, tolerance: simplify.value };
        update(pixels);
        open.textContent = "Review path (" + pixels.length + " points)";
        dialog.close();
    }, { signal });
    dialog.querySelector("[data-back]")!.addEventListener("click", () => {
        dialog.close();
        editMask.click();
    }, { signal });
    dialog.querySelector("[data-close]")!.addEventListener("click", () => dialog.close(), { signal });
    dialog.addEventListener("close", () => { stop(); trace = undefined; path = []; canvas.width = 0; }, { signal });
    signal.addEventListener("abort", stop, { once: true });
    return {
        set(mask: Uint8Array, width: number, height: number) {
            saved = undefined;
            update([]);
            input = { mask, width, height };
            open.textContent = "Review centreline";
            open.hidden = false;
        },
        clear() {
            dialog.close();
            open.hidden = true;
            input = saved = undefined;
            update([]);
        }
    };
}
