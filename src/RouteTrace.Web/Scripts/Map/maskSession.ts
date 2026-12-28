import type { Pixel } from "./centreline.js";
import { setupPath } from "./pathSession.js";
interface Selection {
    mask: Uint8Array;
    colour?: number;
    count: number;
    tolerance: number;
    minimum: number;
}

export function setupMask(host: HTMLElement, image: HTMLImageElement, signal: AbortSignal, update: (pixels: Pixel[]) => void) {
    const dialog = host.querySelector<HTMLDialogElement>(".route-mask")!;
    const canvas = dialog.querySelector("canvas")!;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    const status = dialog.querySelector("p[role=status]")!;
    const sample = dialog.querySelector<HTMLInputElement>("[type=color]")!;
    const binary = dialog.querySelector<HTMLInputElement>("[data-binary]")!;
    const tolerance = dialog.querySelector<HTMLInputElement>("[type=range]")!;
    const minimum = dialog.querySelector("select")!;
    const accept = dialog.querySelector<HTMLButtonElement>("[data-accept]")!;
    const open = host.querySelector<HTMLButtonElement>("[data-mask-open]")!;
    const path = setupPath(host, image, open, signal, update);
    let worker: Worker | undefined;
    let original: ImageData | undefined;
    let saved: Selection | undefined, draft: Selection | undefined;

    function preview() {
        if (!original || !draft) return;
        const output = context.createImageData(original.width, original.height);
        for (let i = 0; i < draft.mask.length; i++) {
            for (let c = 0; c < 3; c++) {
                output.data[i*4+c] = draft.mask[i] ? 255 : binary.checked ? 0 : original.data[i*4+c]! * .46;
            }
            output.data[i*4+3] = 255;
        }
        context.putImageData(output, 0, 0);
        accept.disabled = !draft.count;
        status.textContent = draft.count ? draft.count.toLocaleString() + " selected pixels · session only"
            : "No line found. Tap the image or change the colour and tolerance.";
        if (draft.colour !== undefined) sample.value = "#" + draft.colour.toString(16).padStart(6, "0");
    }

    function run(colour?: number) {
        if (!original) return;
        worker?.terminate();
        draft = undefined;
        accept.disabled = true;
        status.textContent = "Finding route pixels…";
        const failed = () => { status.textContent = "Could not process this image. Try a smaller image."; };
        try {
            const job = worker = new Worker(new URL("./maskWorker.js", import.meta.url));
            job.onerror = failed;
            job.onmessage = ({ data }) => {
                if (worker !== job) return;
                job.terminate();
                draft = { ...data, tolerance: tolerance.valueAsNumber, minimum: Number(minimum.value) };
                preview();
            };
            job.postMessage({ image: original, colour, tolerance: tolerance.valueAsNumber, minimum: Number(minimum.value) });
        } catch { failed(); }
    }

    open.addEventListener("click", () => {
        dialog.showModal();
        binary.checked = false;
        tolerance.value = String(saved?.tolerance ?? 50);
        minimum.value = String(saved?.minimum ?? 40);
        const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        original = context.getImageData(0, 0, canvas.width, canvas.height);
        draft = saved;
        if (draft) preview(); else run();
    }, { signal });
    canvas.addEventListener("click", e => {
        if (!original) return;
        const rect = canvas.getBoundingClientRect();
        const x = Math.floor((e.clientX - rect.left) * canvas.width / rect.width);
        const y = Math.floor((e.clientY - rect.top) * canvas.height / rect.height);
        const i = (y * canvas.width + x) * 4, d = original.data;
        binary.checked = false;
        run((d[i]! << 16) | (d[i+1]! << 8) | d[i+2]!);
    }, { signal });
    for (const control of [sample, tolerance, minimum]) {
        control.addEventListener("change", () => run(parseInt(sample.value.slice(1), 16)), { signal });
    }
    binary.addEventListener("change", preview, { signal });
    dialog.querySelector("[data-auto]")!.addEventListener("click", () => run(), { signal });
    accept.addEventListener("click", () => {
        saved = draft;
        path.set(saved!.mask, canvas.width, canvas.height);
        open.textContent = "Review route mask";
        dialog.close();
        host.querySelector<HTMLButtonElement>("[data-path-open]")!.click();
    }, { signal });
    dialog.querySelector("[data-dismiss]")!.addEventListener("click", () => dialog.close(), { signal });
    function release() {
        worker?.terminate();
        worker = original = draft = undefined;
        canvas.width = 0;
    }
    dialog.addEventListener("close", release, { signal });
    signal.addEventListener("abort", release, { once: true });
    return () => {
        dialog.close();
        saved = undefined;
        path.clear();
        open.textContent = "Detect route colour";
    };
}
