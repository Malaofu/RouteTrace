import { calibrateImage, projectImage, refineImage, unprojectImage, type ImageTransform, type Point } from "./imageTransform.js";
import type { ImageMapBridge } from "./imageMapBridge.js";

export function createImagePlacement(host: HTMLElement, image: HTMLImageElement, map: ImageMapBridge, changed: () => void) {
    const controls = host.querySelector<HTMLFieldSetElement>("fieldset")!;
    const hint = host.querySelector<HTMLElement>("[data-calibration-status]")!;
    const rotation = host.querySelector<HTMLInputElement>("[data-rotation]")!;
    const opacity = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    const events = new AbortController();
    let transform: ImageTransform | null = null;
    let width = 0;
    let height = 0;
    let pick: { kind: "image" | "map"; index: number } | null = null;
    const imagePoints: Array<Point | undefined> = [];
    const mapPoints: Array<Point | undefined> = [];

    function render(): void {
        if (!transform) return;
        const origin = map.toPixel(projectImage([0, 0], transform));
        const x = map.toPixel(projectImage([1, 0], transform));
        const y = map.toPixel(projectImage([0, 1], transform));
        image.style.transform = `matrix(${x[0] - origin[0]},${x[1] - origin[1]},${y[0] - origin[0]},${y[1] - origin[1]},${origin[0]},${origin[1]})`;
        image.style.opacity = pick?.kind === "map" ? "0" : String(Number(opacity.value) / 100);
        host.dataset.imageTransform = JSON.stringify(transform);
    }

    function stopPicking(): void { pick = null; map.target.style.cursor = ""; render(); }
    function reportPoints(): void {
        for (let i = 0; i < 2; i++) {
            const text = host.querySelector<HTMLElement>(`[data-point-status="${i}"]`)!;
            const p = imagePoints[i]; const q = mapPoints[i];
            text.textContent = `Point ${i + 1}: image ${p ? p.map(v => Math.round(v)).join(", ") : "not chosen"}; map ${q ? map.describe(q) : "not chosen"}`;
        }
    }
    function modified(): void {
        if (!transform) return;
        rotation.value = (Math.atan2(transform.b, transform.a) * 180 / Math.PI).toFixed(2);
        render(); changed();
    }

    host.querySelectorAll<HTMLButtonElement>("[data-pick]").forEach(button => {
        button.addEventListener("click", () => {
            pick = { kind: button.dataset.pick as "image" | "map", index: Number(button.dataset.point) };
            hint.textContent = `Click point ${pick.index + 1} on the ${pick.kind}. ${pick.kind === "map" ? "The image is temporarily hidden." : "Choose a recognisable junction or landmark."}`;
            map.target.style.cursor = "crosshair";
            render();
        }, { signal: events.signal });
    });
    map.target.addEventListener("pointerdown", event => {
        if (!pick || !transform || event.button !== 0) return;
        event.preventDefault(); event.stopImmediatePropagation();
        const rect = map.target.getBoundingClientRect();
        const world = map.toWorld([event.clientX - rect.left, event.clientY - rect.top]);
        if (pick.kind === "image") {
            const point = unprojectImage(world, transform);
            if (point[0] < 0 || point[1] < 0 || point[0] > width || point[1] > height) {
                hint.textContent = "Click inside the image, or cancel picking to pan the map."; return;
            }
            imagePoints[pick.index] = point;
        } else mapPoints[pick.index] = world;
        stopPicking(); reportPoints();
        hint.textContent = "Choose both image/map pairs, then apply calibration.";
    }, { capture: true, signal: events.signal });

    host.querySelector("[data-cancel-pick]")!.addEventListener("click", () => {
        stopPicking(); hint.textContent = "Picking cancelled. You can pan and zoom the map.";
    }, { signal: events.signal });
    host.querySelector("[data-calibrate]")!.addEventListener("click", () => {
        try {
            if (!imagePoints[0] || !imagePoints[1] || !mapPoints[0] || !mapPoints[1]) throw new Error("Choose two image points and their matching map points first.");
            transform = calibrateImage(imagePoints[0], imagePoints[1], mapPoints[0], mapPoints[1]);
            stopPicking(); modified();
            hint.textContent = "Two-point calibration applied. Refine alignment if needed.";
        } catch (error) { hint.textContent = (error as Error).message; }
    }, { signal: events.signal });
    host.querySelectorAll<HTMLButtonElement>("[data-move]").forEach(button => {
        button.addEventListener("click", () => {
            if (!transform) return;
            const delta = JSON.parse(button.dataset.move!) as Point;
            const p = map.toWorld([0, 0]); const q = map.toWorld(delta);
            transform = { ...transform, tx: transform.tx + q[0] - p[0], ty: transform.ty + q[1] - p[1] };
            modified();
        }, { signal: events.signal });
    });
    host.querySelectorAll<HTMLButtonElement>("[data-scale]").forEach(button => {
        button.addEventListener("click", () => {
            if (!transform) return;
            try { transform = refineImage(transform, [width / 2, height / 2], Number(button.dataset.scale), 0); modified(); }
            catch (error) { hint.textContent = (error as Error).message; }
        }, { signal: events.signal });
    });
    rotation.addEventListener("change", () => {
        if (!transform) return;
        const degrees = Number(rotation.value);
        if (!Number.isFinite(degrees)) return;
        transform = refineImage(transform, [width / 2, height / 2], 1, degrees * Math.PI / 180 - Math.atan2(transform.b, transform.a));
        modified();
    }, { signal: events.signal });
    const unsubscribe = map.subscribe(render);
    return {
        get transform() { return transform; },
        set(w: number, h: number, saved?: ImageTransform): void {
            width = w; height = h;
            if (saved) transform = saved;
            else {
                map.settle();
                const [vw, vh] = map.size();
                const size = Math.min(vw * .8 / w, vh * .8 / h);
                const first: Point = [(vw - w * size) / 2, (vh - h * size) / 2];
                const origin = map.toWorld(first);
                const right = map.toWorld([first[0] + size, first[1]]);
                transform = { a: right[0] - origin[0], b: right[1] - origin[1], tx: origin[0], ty: origin[1] };
            }
            image.style.width = `${w}px`; image.style.height = `${h}px`;
            imagePoints.length = 0; mapPoints.length = 0; reportPoints();
            controls.disabled = false;
            rotation.value = (Math.atan2(transform.b, transform.a) * 180 / Math.PI).toFixed(2);
            stopPicking();
        },
        fit(): void {
            if (transform) map.fit([[0, 0], [width, 0], [width, height], [0, height]].map(p => projectImage(p as Point, transform!)));
        },
        render,
        clear(): void { transform = null; stopPicking(); controls.disabled = true; delete host.dataset.imageTransform; hint.textContent = ""; },
        dispose(): void { pick = null; map.target.style.cursor = ""; events.abort(); unsubscribe(); },
    };
}
