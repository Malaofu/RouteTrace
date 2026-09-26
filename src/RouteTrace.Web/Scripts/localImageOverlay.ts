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
export function initialize(host: HTMLElement): void {
    dispose(host);
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    const opacity = host.querySelector<HTMLInputElement>('input[type="range"]')!;
    const remove = host.querySelector<HTMLButtonElement>("button")!;
    const image = host.querySelector<HTMLImageElement>("img")!;
    const status = host.querySelector<HTMLElement>('[role="status"]')!;
    const events = new AbortController();
    let currentUrl: string | null = null;
    let generation = 0;
    let cancelPending: (() => void) | null = null;

    function clear(): void {
        generation++;
        cancelPending?.();
        cancelPending = null;
        image.hidden = true;
        image.removeAttribute("src");
        if (currentUrl) URL.revokeObjectURL(currentUrl);
        currentUrl = null;
        opacity.disabled = true;
        remove.disabled = true;
        input.value = "";
    }

    async function importFile(): Promise<void> {
        const file = input.files?.[0];
        input.value = ""; // Permit selecting the same file again, including after a failed decode.
        if (!file) return;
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
            const previous = currentUrl;
            image.src = url;
            image.hidden = false;
            currentUrl = url;
            retained = true;
            if (previous) URL.revokeObjectURL(previous);
            opacity.disabled = false;
            status.textContent = `${file.name} · ${width} × ${height} pixels`;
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
        image.style.opacity = String(Number(opacity.value) / 100);
    }, { signal: events.signal });
    remove.addEventListener("click", () => {
        clear();
        status.textContent = "Image removed.";
    }, { signal: events.signal });
    instances.set(host, () => {
        events.abort();
        clear();
    });
}

export function dispose(host: HTMLElement): void {
    instances.get(host)?.();
    instances.delete(host);
}
