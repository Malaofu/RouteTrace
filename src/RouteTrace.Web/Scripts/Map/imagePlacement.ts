import { traceOverlay } from "./traceOverlay.js";
import { setupMask } from "./maskSession.js";
import { alignmentSession } from "./alignmentSession.js";
import { projectImage, refineImage, translateImage, unprojectImage, validateExtent, type ImageTransform, type Point } from "./imageTransform.js";
import { fitCalibration, fitErrors, type Calibration, type CalibrationModel, type FitResult } from "./imageCalibration.js";
import type { ImageMapBridge } from "./imageMapBridge.js";

export function createImagePlacement(host: HTMLElement, image: HTMLImageElement, map: ImageMapBridge, changed: () => void) {
    const controls = host.querySelector<HTMLFieldSetElement>("fieldset")!;
    const details = host.querySelector<HTMLDetailsElement>("details")!;
    const editor = host.querySelector<HTMLElement>(".image-calibration")!;
    const hint = host.querySelector<HTMLElement>("[data-calibration-status]")!;
    const fitError = host.querySelector<HTMLElement>("[data-fit-error]")!;
    const rotation = host.querySelector<HTMLInputElement>("[data-rotation]")!;
    const opacity = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    const model = host.querySelector<HTMLSelectElement>("[data-calibration-model]")!;
    const list = host.querySelector<HTMLElement>("[data-pairs]")!;
    const source = host.querySelector<HTMLImageElement>("[data-source-view] img")!;
    const sourceMarkers = host.querySelector<HTMLElement>("[data-source-markers]")!;
    const mapMarkers = host.querySelector<HTMLElement>(".local-image-overlay__markers")!;
    const undoButton = host.querySelector<HTMLButtonElement>("[data-undo-calibration]")!;
    const events = new AbortController();
    const overlay = traceOverlay(host, map, events.signal);
    const resetMask = setupMask(host, image, events.signal, pixels => {
        overlay.replace(pixels);
        if (pixels.length) render();
    });
    let transform: ImageTransform | null = null;
    let calibration: Calibration = { model: "similarity", pairs: [] };
    let draft: Calibration = structuredClone(calibration);
    let preview: FitResult | null = null;
    let undo: { transform: ImageTransform; calibration: Calibration } | null = null;
    let width = 0, height = 0, selected = 0;
    let pick: { kind: "image" | "map"; index: number } | null = null;

    function sourceBounds() {
        const bounds = source.getBoundingClientRect();
        const scale = Math.min(bounds.width / width, bounds.height / height);
        return { scale, left: (bounds.width - width * scale) / 2, top: (bounds.height - height * scale) / 2, bounds };
    }
    function marker(parent: HTMLElement, point: Point, index: number, kind: string, enabled: boolean): void {
        const element = document.createElement("span");
        element.className = "image-calibration__marker";
        element.textContent = String(index + 1);
        element.dataset.kind = kind; element.dataset.excluded = String(!enabled);
        element.style.left = `${point[0]}px`; element.style.top = `${point[1]}px`;
        parent.append(element);
    }
    function render(): void {
        mapMarkers.replaceChildren(); sourceMarkers.replaceChildren();
        const shown = preview?.transform ?? transform;
        if (!shown) return;
        overlay.render(shown, preview ? draft : calibration, pick?.kind === "map");
        const origin = map.toPixel([shown.tx, shown.ty]);
        const g = shown.g ?? 0, h = shown.h ?? 0;
        const x = map.toPixel([shown.tx + shown.a - shown.tx * g, shown.ty + shown.b - shown.ty * g]);
        const y = map.toPixel([shown.tx + (shown.c ?? shown.b) - shown.tx * h, shown.ty + (shown.d ?? -shown.a) - shown.ty * h]);
        image.style.transform = `matrix3d(${x[0] - origin[0] + origin[0] * g},${x[1] - origin[1] + origin[1] * g},0,${g},${y[0] - origin[0] + origin[0] * h},${y[1] - origin[1] + origin[1] * h},0,${h},0,0,1,0,${origin[0]},${origin[1]},0,1)`;
        image.style.opacity = pick?.kind === "map" ? "0" : String(Number(opacity.value) / 100);
        host.dataset.imageTransform = JSON.stringify(shown);
        if (!editor.hidden) {
            const bounds = sourceBounds();
            draft.pairs.forEach((pair, index) => {
                if (pair.image) {
                    marker(sourceMarkers, [bounds.left + pair.image[0] * bounds.scale, bounds.top + pair.image[1] * bounds.scale], index, "image", pair.enabled);
                    if (pick?.kind !== "map") marker(mapMarkers, map.toPixel(projectImage(pair.image, shown)), index, "image", pair.enabled);
                }
                if (pair.map) marker(mapMarkers, map.toPixel(pair.map), index, "map", pair.enabled);
            });
        }
    }
    function stopPicking(): void { pick = null; map.target.style.cursor = ""; source.style.cursor = ""; render(); }
    function reportPoints(): void {
        list.replaceChildren();
        const residuals = preview?.residuals ?? (transform ? fitErrors(draft, transform) : []);
        draft.pairs.forEach((pair, index) => {
            const row = document.createElement("div"); row.dataset.selected = String(index === selected);
            const actions = document.createElement("div"); actions.className = "image-calibration__actions";
            const label = document.createElement("label");
            const enabled = document.createElement("input"); enabled.type = "checkbox"; enabled.checked = pair.enabled;
            enabled.dataset.include = String(index); label.append(enabled, `Pair ${index + 1}`); actions.append(label);
            for (const kind of ["image", "map", "remove"] as const) {
                const button = document.createElement("button"); button.type = "button"; button.dataset.point = String(index);
                if (kind === "remove") button.dataset.removePair = ""; else button.dataset.pick = kind;
                button.textContent = kind === "remove" ? "Remove" : `Pick ${kind} point ${index + 1}`;
                button.setAttribute("aria-label", kind === "remove" ? `Remove pair ${index + 1}` : button.textContent);
                actions.append(button);
            }
            const text = document.createElement("small"); text.dataset.pointStatus = String(index);
            text.textContent = `Point ${index + 1}: image ${pair.image ? pair.image.map(v => Math.round(v)).join(", ") : "not chosen"}; map ${pair.map ? map.describe(pair.map) : "not chosen"}`;
            const error = document.createElement("small"); error.dataset.residual = String(index);
            const residual = residuals[index];
            error.textContent = `${pair.enabled ? "Fit error" : "Excluded check error"}: ${residual === null || residual === undefined ? "—" : `${residual.toFixed(2)} px`}${residual !== null && residual !== undefined && residual > 8 ? " · inspect this pair" : ""}`;
            row.append(actions, text, error); list.append(row);
        });
        render();
    }
    function modified(): void {
        if (!transform) return;
        rotation.value = (Math.atan2(transform.b - transform.ty * (transform.g ?? 0), transform.a - transform.tx * (transform.g ?? 0)) * 180 / Math.PI).toFixed(2);
        render(); changed();
    }
    function changedDraft(): void {
        preview = null; stopPicking(); reportPoints();
        fitError.textContent = "Not previewed. Fit error is not guaranteed map accuracy. Check independent landmarks.";
    }
    function startPick(kind: "image" | "map", index: number): void {
        selected = index; pick = { kind, index };
        hint.textContent = `Pair ${index + 1} · ${kind === "image" ? "Step 1: click its landmark in the image above or overlay." : "Step 2: click the matching map landmark. Overlay hidden."} Cancel picking to pan.`;
        map.target.style.cursor = "crosshair"; source.style.cursor = kind === "image" ? "crosshair" : "";
        reportPoints();
    }
    function acceptPoint(point: Point): void {
        if (!pick) return;
        if (pick.kind === "image" && (point[0] < 0 || point[1] < 0 || point[0] > width || point[1] > height)) {
            hint.textContent = "Click inside the image, or cancel picking to pan the map."; return;
        }
        const { kind, index } = pick;
        draft.pairs[index]![kind] = point;
        changedDraft();
        hint.textContent = kind === "image" ? `Pair ${index + 1} · Step 2: choose Pick map point ${index + 1}.` : `Pair ${index + 1} updated. Add or repair pairs, then preview.`;
    }
    source.addEventListener("click", event => {
        if (pick?.kind !== "image") return;
        const { scale, left, top, bounds } = sourceBounds();
        acceptPoint([(event.clientX - bounds.left - left) / scale, (event.clientY - bounds.top - top) / scale]);
    }, { signal: events.signal });
    source.addEventListener("load", render, { signal: events.signal });
    list.addEventListener("click", event => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button");
        if (!button) return;
        const index = Number(button.dataset.point);
        if (button.dataset.pick) startPick(button.dataset.pick as "image" | "map", index);
        else { draft.pairs.splice(index, 1); selected = Math.max(0, index - 1); changedDraft(); hint.textContent = "Pair removed. Preview the remaining pairs."; }
    }, { signal: events.signal });
    list.addEventListener("change", event => {
        const input = event.target as HTMLInputElement;
        if (input.dataset.include === undefined) return;
        draft.pairs[Number(input.dataset.include)]!.enabled = input.checked;
        changedDraft(); hint.textContent = "Pair inclusion updated. Excluded pairs remain available for checking.";
    }, { signal: events.signal });
    map.target.addEventListener("pointerdown", event => {
        if (!pick || !transform || event.button !== 0 || (event.target as HTMLElement).closest(".image-calibration, .local-image-overlay__controls")) return;
        event.preventDefault(); event.stopImmediatePropagation();
        const rect = map.target.getBoundingClientRect();
        const world = map.toWorld([event.clientX - rect.left, event.clientY - rect.top]);
        acceptPoint(pick.kind === "image" ? unprojectImage(world, preview?.transform ?? transform) : world);
    }, { capture: true, signal: events.signal });
    function on(selector: string, action: () => void): void { host.querySelector(selector)!.addEventListener("click", action, { signal: events.signal }); }
    const cancelMatch = alignmentSession(host, map, image, events.signal, (proposal, support) => {
        draft = proposal;
        selected = 0;
        source.src = image.src;
        editor.hidden = false;
        model.value = draft.model;
        const result = calculate();
        if (result) {
            hint.textContent = [`${support} matches · ${draft.pairs.length} editable pairs. Review, apply or cancel.`,
                ...result.warnings].join(" ");
        } else reportPoints();
    });
    on("[data-open-calibration]", () => {
        draft = structuredClone(calibration); if (!draft.pairs.length) draft.pairs = [{ enabled: true }, { enabled: true }];
        preview = null; selected = 0; model.value = draft.model;
        source.src = image.src; editor.hidden = false; details.open = false;
        hint.textContent = "Select a pair: pick its image landmark, then its map match. Spread pairs across the image.";
        fitError.textContent = "Fit error is not guaranteed map accuracy. Check independent landmarks.";
        reportPoints();
    });
    on("[data-add-pair]", () => { draft.pairs.push({ enabled: true }); selected = draft.pairs.length - 1; changedDraft(); startPick("image", selected); list.lastElementChild?.scrollIntoView({ block: "nearest" }); });
    on("[data-cancel-pick]", () => { stopPicking(); hint.textContent = "Picking cancelled. You can pan and zoom the map."; });
    on("[data-cancel-calibration]", () => { preview = null; draft = structuredClone(calibration); editor.hidden = true; stopPicking(); details.open = true; });
    model.addEventListener("change", () => { draft.model = model.value as CalibrationModel; changedDraft(); hint.textContent = "Model changed. Preview to check the fit."; }, { signal: events.signal });
    function calculate(): FitResult | null {
        try {
            const result = fitCalibration(draft, width, height);
            preview = result; stopPicking(); reportPoints();
            fitError.textContent = `Overall fit error: ${result.rms.toFixed(2)} px RMS. Fit error is not guaranteed map accuracy. Check independent landmarks.`;
            hint.textContent = ["Preview ready. Apply to save, or cancel.", ...result.warnings].join(" ");
            return result;
        } catch (error) { hint.textContent = (error as Error).message; return null; }
    }
    on("[data-preview]", calculate);
    on("[data-calibrate]", () => {
        const result = calculate(); if (!result || !transform) return;
        undo = { transform: structuredClone(transform), calibration: structuredClone(calibration) }; undoButton.disabled = false;
        transform = result.transform; calibration = structuredClone(draft); preview = null; modified();
        hint.textContent = ["Image calibration applied and pairs saved.", ...result.warnings].join(" ");
    });
    on("[data-undo-calibration]", () => {
        if (!undo) return;
        transform = undo.transform; calibration = undo.calibration; draft = structuredClone(calibration); model.value = draft.model;
        undo = null; undoButton.disabled = true; changedDraft(); modified(); hint.textContent = "Calibration undone; previous alignment and pairs restored.";
    });
    function fit(): void {
        const shown = preview?.transform ?? transform;
        const padding: [number, number, number, number] = [40, 40, 40, 40];
        if (!editor.hidden) {
            const bounds = editor.getBoundingClientRect();
            if (bounds.width > map.size()[0] * .75) padding[2] = bounds.height + 24;
            else padding[1] = bounds.width + 24;
        }
        if (shown) map.fit([[0, 0], [width, 0], [width, height], [0, height]].map(p => projectImage(p as Point, shown)), padding);
    }
    on("[data-calibration-fit]", fit);
    function refine(action: (current: ImageTransform) => ImageTransform): void {
        if (!transform) return;
        try { const next = action(transform); validateExtent(next, width, height); transform = next; preview = null; modified(); }
        catch (error) { hint.textContent = (error as Error).message; }
    }
    host.querySelectorAll<HTMLButtonElement>("[data-move]").forEach(button => {
        button.addEventListener("click", () => refine(t => {
            const delta = JSON.parse(button.dataset.move!) as Point;
            const p = map.toWorld([0, 0]), q = map.toWorld(delta);
            return translateImage(t, q[0] - p[0], q[1] - p[1]);
        }), { signal: events.signal });
    });
    host.querySelectorAll<HTMLButtonElement>("[data-scale]").forEach(button => {
        button.addEventListener("click", () => refine(t => refineImage(t, [width / 2, height / 2], Number(button.dataset.scale), 0)), { signal: events.signal });
    });
    rotation.addEventListener("change", () => refine(t => refineImage(t, [width / 2, height / 2], 1,
        Number(rotation.value) * Math.PI / 180 - Math.atan2(t.b - t.ty * (t.g ?? 0), t.a - t.tx * (t.g ?? 0)))), { signal: events.signal });
    const unsubscribe = map.subscribe(render);
    const resize = new ResizeObserver(render); resize.observe(source);
    return {
        get transform() { return transform; },
        get calibration() { return structuredClone(calibration); },
        set(w: number, h: number, saved?: ImageTransform, savedCalibration?: Calibration): void {
            resetMask(); cancelMatch();
            width = w; height = h;
            if (saved) { validateExtent(saved, w, h); transform = saved; }
            else {
                map.settle();
                const [vw, vh] = map.size();
                const size = Math.min(vw * .8 / w, vh * .8 / h);
                const first: Point = [(vw - w * size) / 2, (vh - h * size) / 2];
                const origin = map.toWorld(first), right = map.toWorld([first[0] + size, first[1]]);
                transform = { a: right[0] - origin[0], b: right[1] - origin[1], tx: origin[0], ty: origin[1] };
            }
            calibration = structuredClone(savedCalibration ?? { model: "similarity", pairs: [] }); draft = structuredClone(calibration);
            preview = null; undo = null; undoButton.disabled = true; editor.hidden = true; source.removeAttribute("src");
            image.style.width = `${w}px`; image.style.height = `${h}px`;
            controls.disabled = false;
            rotation.value = (Math.atan2(transform.b - transform.ty * (transform.g ?? 0), transform.a - transform.tx * (transform.g ?? 0)) * 180 / Math.PI).toFixed(2);
            stopPicking();
        },
        fit, render,
        clear(): void { resetMask(); cancelMatch(); transform = null; preview = null; undo = null; calibration = { model: "similarity", pairs: [] }; editor.hidden = true; source.removeAttribute("src"); stopPicking(); controls.disabled = true; delete host.dataset.imageTransform; hint.textContent = ""; },
        dispose(): void { pick = null; map.target.style.cursor = ""; events.abort(); resize.disconnect(); unsubscribe(); },
    };
}
