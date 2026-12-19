import Overlay from "ol/Overlay.js";
import { fromLonLat } from "ol/proj.js";
import { getMap } from "./mapLifecycle.js";

interface Sample {
    distance: number;
    height: number | null;
    longitude: number;
    latitude: number;
    start: boolean;
}

const profiles = new Map<string, () => void>();

export function clearProfile(id: string): void {
    profiles.get(id)?.();
    profiles.delete(id);
}

export function drawProfile(id: string, canvas: HTMLCanvasElement, output: HTMLElement,
    coverage: string, points: Sample[]): void {
    const map = getMap(id).map;
    // Keep the text node owned by Blazor intact across selection changes.
    const label = output.firstChild!;
    label.nodeValue = coverage;
    const pin = document.createElement("div");
    pin.className = "elevation-marker";
    pin.style.cssText = "width:16px;height:16px;background:#e45422;border:3px solid white;border-radius:50%;box-shadow:0 0 0 2px #78341c;pointer-events:none";
    const marker = new Overlay({ element: pin, positioning: "center-center", stopEvent: false });
    map.addOverlay(marker);
    const ctx = canvas.getContext("2d")!;
    const total = points.at(-1)!.distance;
    let low = Infinity, high = -Infinity;
    for (const p of points) {
        if (p.height === null) continue;
        low = Math.min(low, p.height);
        high = Math.max(high, p.height);
    }
    const distance = (m: number) => total >= 1000 ? (m / 1000).toFixed(2) + " km" : m.toFixed(1) + " m";
    const left = 60;
    const width = () => canvas.clientWidth - left - 12;
    const x = (p: Sample) => left + width() * (total ? p.distance / total : .5);
    let active = -1;

    function paint(): void {
        const scale = devicePixelRatio;
        canvas.width = canvas.clientWidth * scale;
        canvas.height = canvas.clientHeight * scale;
        ctx.scale(scale, scale);
        const style = getComputedStyle(canvas);
        const accent = style.getPropertyValue("--color-accent").trim();
        const height = canvas.clientHeight - 36;
        const y = (v: number) => 12 + height * (high === low ? .5 : (high - v) / (high - low));
        ctx.font = "12px system-ui";
        ctx.fillStyle = style.color;
        ctx.textAlign = "right";
        for (const v of new Set([high, low])) {
            ctx.fillText(Number(v.toFixed(2)) + " m", left - 8, y(v) + 4, left - 10);
            ctx.globalAlpha = .18;
            ctx.fillRect(left, y(v), width(), 1);
            ctx.globalAlpha = 1;
        }
        ctx.fillText(distance(total), left + width(), height + 32);
        ctx.textAlign = "left";
        if (total) ctx.fillText("0", left, height + 32);
        ctx.strokeStyle = ctx.fillStyle = accent;
        ctx.lineWidth = 2.5;
        ctx.lineJoin = "round";
        ctx.beginPath();
        let connected = false;
        for (const [i, p] of points.entries()) {
            if (p.height === null) { connected = false; continue; }
            const px = x(p), py = y(p.height);
            if (connected && !p.start) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
            const next = points[i + 1];
            if (points.length < 80 || ((!connected || p.start) && (next?.start || next?.height == null))) {
                ctx.moveTo(px + 2, py);
                ctx.arc(px, py, 2, 0, Math.PI * 2);
                ctx.moveTo(px, py);
            }
            connected = true;
        }
        ctx.stroke();
        const point = points[active];
        if (point) {
            ctx.fillStyle = "#e45422";
            ctx.fillRect(x(point) - 1, 6, 2, height + 12);
            if (point.height !== null) {
                ctx.beginPath();
                ctx.arc(x(point), y(point.height), 5, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }

    function inspect(index: number): void {
        if (active === index) return;
        active = index;
        const p = points[index];
        if (p) {
            marker.setPosition(fromLonLat([p.longitude, p.latitude]));
            label.nodeValue = distance(p.distance) + " · " +
                (p.height === null ? "No elevation" : Number(p.height.toFixed(2)) + " m elevation");
            canvas.setAttribute("aria-valuenow", String(index + 1));
            canvas.setAttribute("aria-valuetext", label.nodeValue);
        } else {
            marker.setPosition(undefined);
            label.nodeValue = coverage;
        }
        paint();
    }

    const controller = new AbortController();
    const options = { signal: controller.signal };
    function pointAt(event: PointerEvent): void {
        let lo = 0, hi = points.length - 1;
        while (lo < hi) {
            const mid = (lo + hi) >>> 1;
            if (x(points[mid]!) < event.offsetX) lo = mid + 1;
            else hi = mid;
        }
        if (lo && event.offsetX < (x(points[lo]!) + x(points[lo - 1]!)) / 2) lo--;
        inspect(lo);
    }
    canvas.addEventListener("pointermove", pointAt, options);
    canvas.addEventListener("pointerdown", event => {
        canvas.focus({ preventScroll: true });
        pointAt(event);
    }, options);
    canvas.addEventListener("pointerleave", () => { if (!canvas.matches(":focus")) inspect(-1); }, options);
    canvas.addEventListener("focus", () => inspect(Math.max(0, active)), options);
    canvas.addEventListener("blur", () => inspect(-1), options);
    canvas.addEventListener("keydown", event => {
        const last = points.length - 1;
        switch (event.key) {
            case "Home": inspect(0); break;
            case "End": inspect(last); break;
            case "ArrowLeft": case "ArrowDown": inspect(Math.max(0, active - 1)); break;
            case "ArrowRight": case "ArrowUp": inspect(Math.min(last, active + 1)); break;
            default: return;
        }
        event.preventDefault();
    }, options);
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    const theme = new MutationObserver(paint);
    theme.observe(document.documentElement, { attributes: true });
    profiles.set(id, () => {
        controller.abort();
        observer.disconnect();
        theme.disconnect();
        map.removeOverlay(marker);
    });
}
