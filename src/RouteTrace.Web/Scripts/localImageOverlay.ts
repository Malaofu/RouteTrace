import { createImagePlacement } from "./Map/imagePlacement.js";
import type { ImageMapBridge } from "./Map/imageMapBridge.js";
import { validTransform, validateExtent } from "./Map/imageTransform.js";
import { validCalibration } from "./Map/imageCalibration.js";
import { loadWorkspaceImage, saveWorkspaceImage, type StoredWorkspaceImage } from "./workspaceStorage.js";

const maxBytes = 20 * 1024 * 1024;
const maxSide = 8192;
const maxPixels = 24_000_000;
const rasterTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp", "image/avif"]);
const instances = new WeakMap<HTMLElement, () => void>();

function isRasterHeader(bytes: Uint8Array, type: string): boolean {
    const ascii = (start: number, end: number): string => String.fromCharCode(...bytes.slice(start, end));
    switch (type) {
        case "image/png": return [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
        case "image/jpeg": return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
        case "image/gif": return ["GIF87a", "GIF89a"].includes(ascii(0, 6));
        case "image/bmp": return ascii(0, 2) === "BM";
        case "image/webp": return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
        case "image/avif": return ascii(4, 8) === "ftyp" && /avif|avis/.test(ascii(8, 32));
        default: return false;
    }
}

// Only browser-owned File/Blob URLs cross this boundary; image bytes never enter .NET or a network request.
export function initialize(host: HTMLElement, map: ImageMapBridge, workspaceId: string, ensureWorkspace: () => Promise<void>): void {
    dispose(host);
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    const opacity = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    const remove = host.querySelector<HTMLButtonElement>("[data-remove]")!;
    const retry = host.querySelector<HTMLButtonElement>("[data-retry]")!;
    const saveStatus = host.querySelector<HTMLElement>("[data-save-status]")!;
    const image = host.querySelector<HTMLImageElement>("img")!;
    const status = host.querySelector<HTMLElement>('p[role="status"]')!;
    const events = new AbortController();
    let currentUrl: string | null = null;
    let generation = 0;
    let cancelPending: (() => void) | null = null;
    let currentFile: Blob | null = null;
    let fileName = "";
    let dimensions = { width: 0, height: 0 };
    let disposed = false;
    let saveRevision = 0;
    let saves = Promise.resolve();
    let workspaceReady = false;
    const placement = createImagePlacement(host, image, map, persist);

    function persist(): void {
        const revision = ++saveRevision;
        const state: StoredWorkspaceImage | null = currentFile && placement.transform ? {
            version: 2, blob: currentFile, name: fileName, ...dimensions, calibration: placement.calibration,
            transform: { ...placement.transform }, opacity: Number(opacity.value) / 100,
        } : null;
        saveStatus.textContent = "Saving image…";
        retry.hidden = true;
        saves = saves.then(async () => {
            if (disposed || revision !== saveRevision) return;
            try {
                if (!workspaceReady) { await ensureWorkspace(); workspaceReady = true; }
                if (disposed || revision !== saveRevision) return;
                await saveWorkspaceImage(workspaceId, state);
                if (!disposed && revision === saveRevision) saveStatus.textContent = "Image saved locally.";
            } catch {
                if (!disposed && revision === saveRevision) {
                    saveStatus.textContent = "Image changes are not saved. Browser storage may be unavailable or full. Retry saving before closing.";
                    retry.hidden = false;
                }
            }
        });
    }

    function clear(): void {
        generation++;
        cancelPending?.();
        cancelPending = null;
        image.hidden = true;
        image.removeAttribute("src");
        if (currentUrl) URL.revokeObjectURL(currentUrl);
        currentUrl = null;
        currentFile = null;
        placement.clear();
        opacity.disabled = true;
        remove.disabled = true;
        input.value = "";
    }

    async function importFile(): Promise<void> {
        const file = input.files?.[0];
        input.value = ""; // Permit selecting the same file again, including after a failed decode.
        if (!file) return;
        await displayFile(file, file.name);
    }

    async function displayFile(file: Blob, name: string, saved?: StoredWorkspaceImage): Promise<void> {
        const version = ++generation;
        cancelPending?.();
        cancelPending = null;
        remove.disabled = currentUrl === null;
        if (!rasterTypes.has(file.type)) {
            status.textContent = "Choose a PNG, JPEG, WebP, GIF, BMP or AVIF raster image.";
            return;
        }
        if (file.size === 0 || file.size > maxBytes) {
            status.textContent = "The image must be non-empty and no larger than 20 MiB. Resize or compress it and try again.";
            return;
        }

        status.textContent = "Loading image…";
        remove.disabled = false;
        try {
            const header = new Uint8Array(await file.slice(0, 32).arrayBuffer());
            if (version !== generation) return;
            if (!isRasterHeader(header, file.type)) throw new Error("The file contents do not match a supported raster image. Choose a valid image file.");
        } catch (error) {
            if (version === generation) {
                status.textContent = error instanceof Error ? error.message : "Unable to read this image.";
                remove.disabled = currentUrl === null;
            }
            return;
        }
        const url = URL.createObjectURL(file);
        const candidate = new Image();
        let retained = false;
        try {
            await new Promise<void>((resolve, reject) => {
                const timeout = window.setTimeout(() => finish(new Error("Image loading timed out. Try a smaller image.")), 15_000);
                function finish(error?: Error): void {
                    window.clearTimeout(timeout);
                    candidate.onload = null;
                    candidate.onerror = null;
                    cancelPending = null;
                    if (error) reject(error); else resolve();
                }
                cancelPending = () => finish(new Error("Cancelled"));
                candidate.onload = () => finish();
                candidate.onerror = () => finish(new Error("This image is damaged or its format is not supported by this browser."));
                candidate.src = url;
            });
            if (version !== generation) return;
            const width = candidate.naturalWidth;
            const height = candidate.naturalHeight;
            if (width < 1 || height < 1 || width > maxSide || height > maxSide || width * height > maxPixels) {
                throw new Error("Image dimensions exceed the limit: 8,192 pixels per side and 24 megapixels. Resize the image and try again.");
            }
            if (saved) validateExtent(saved.transform, width, height);
            const previous = currentUrl;
            image.src = url;
            image.hidden = false;
            currentUrl = url;
            currentFile = file;
            fileName = name;
            dimensions = { width, height };
            retained = true;
            if (previous) URL.revokeObjectURL(previous);
            opacity.disabled = false;
            if (saved) opacity.value = String(saved.opacity * 100);
            placement.set(width, height, saved?.transform, saved?.calibration);
            status.textContent = `${name} · ${width} × ${height} pixels`;
            if (saved) { placement.fit(); saveStatus.textContent = "Saved image restored."; }
            else persist();
        } catch (error) {
            if (version === generation) status.textContent = error instanceof Error ? error.message : "Unable to load this image.";
        } finally {
            candidate.removeAttribute("src");
            if (!retained) URL.revokeObjectURL(url);
            if (version === generation) remove.disabled = currentUrl === null;
        }
    }

    input.disabled = false;
    input.addEventListener("change", () => void importFile(), { signal: events.signal });
    opacity.addEventListener("input", () => {
        placement.render();
    }, { signal: events.signal });
    opacity.addEventListener("change", persist, { signal: events.signal });
    retry.addEventListener("click", persist, { signal: events.signal });
    host.querySelector("[data-fit]")!.addEventListener("click", () => placement.fit(), { signal: events.signal });
    remove.addEventListener("click", () => {
        clear();
        status.textContent = "Image removed.";
        persist();
    }, { signal: events.signal });
    instances.set(host, () => {
        events.abort();
        disposed = true;
        placement.dispose();
        clear();
    });
    input.disabled = true;
    void loadWorkspaceImage(workspaceId).then(async saved => {
        if (disposed) return;
        if (saved) {
            if (![1, 2].includes(saved.version) || !(saved.blob instanceof Blob) || !saved.transform || !validTransform(saved.transform)
                || (saved.version === 2 && (!saved.calibration || !validCalibration(saved.calibration)))
                || !Number.isFinite(saved.opacity) || saved.opacity < 0 || saved.opacity > 1) {
                throw new Error("Invalid saved image placement.");
            }
            await displayFile(saved.blob, saved.name, saved);
        }
    }).catch(() => {
        if (!disposed) status.textContent = "The saved image could not be restored. Reimport it, or reopen the workspace when browser storage is available.";
    }).finally(() => { if (!disposed) input.disabled = false; });
}

export function dispose(host: HTMLElement): void {
    instances.get(host)?.();
    instances.delete(host);
}
