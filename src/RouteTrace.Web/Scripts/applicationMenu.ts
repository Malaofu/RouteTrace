type MenuReference = {
    invokeMethodAsync(method: string, ...args: unknown[]): Promise<unknown>;
};

let reference: MenuReference | null = null;
let fileInput: HTMLInputElement | null = null;
let fileDragDepth = 0;
let editingActive = false;

function handleKeyDown(event: KeyboardEvent): void {
    if (editingActive && event.key === "Escape") {
        event.preventDefault();
        void reference?.invokeMethodAsync("RunShortcutAsync", "editClose");
        return;
    }

    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;

    if (editingActive && event.key.toLowerCase() === "z") {
        event.preventDefault();
        void reference?.invokeMethodAsync("RunShortcutAsync", event.shiftKey ? "editRedo" : "editUndo");
        return;
    }
    if (editingActive && event.key.toLowerCase() === "y") {
        event.preventDefault();
        void reference?.invokeMethodAsync("RunShortcutAsync", "editRedo");
        return;
    }

    const command = event.key.toLowerCase() === "o"
        ? "open"
        : event.key.toLowerCase() === "s"
            ? "export"
            : event.key.toLowerCase() === "i"
                ? "inspector"
                : event.key.toLowerCase() === "e" ? "explorer" : null;
    if (command === null) return;

    event.preventDefault();
    void reference?.invokeMethodAsync("RunShortcutAsync", command);
}

function handleDocumentClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (target?.closest(".application-menu") === null) {
        void reference?.invokeMethodAsync("DismissMenu");
    }
}

function isFileDrag(event: DragEvent): boolean {
    return event.dataTransfer?.types.includes("Files") === true;
}

function showDropTarget(visible: boolean): void {
    void reference?.invokeMethodAsync("SetDropTargetVisible", visible);
}

function handleDragEnter(event: DragEvent): void {
    if (!isFileDrag(event)) return;

    event.preventDefault();
    fileDragDepth++;
    if (fileDragDepth === 1) showDropTarget(true);
}

function handleDragOver(event: DragEvent): void {
    if (!isFileDrag(event)) return;

    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
}

function handleDragLeave(event: DragEvent): void {
    if (!isFileDrag(event)) return;

    fileDragDepth = Math.max(0, fileDragDepth - 1);
    if (fileDragDepth === 0) showDropTarget(false);
}

function handleDrop(event: DragEvent): void {
    if (!isFileDrag(event)) return;

    event.preventDefault();
    fileDragDepth = 0;
    showDropTarget(false);

    const file = event.dataTransfer?.files[0];
    if (!file || !fileInput) return;

    const transfer = new DataTransfer();
    transfer.items.add(file);
    fileInput.files = transfer.files;
    fileInput.dispatchEvent(new Event("change", { bubbles: true }));
}

export function attachApplicationMenu(
    dotNetReference: MenuReference,
    input: HTMLInputElement,
): void {
    reference = dotNetReference;
    phone.addEventListener("change", reportLayout);
    document.addEventListener("pointerdown", startSheetDrag);
    reportLayout();
    fileInput = input;
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("dragenter", handleDragEnter);
    document.addEventListener("dragover", handleDragOver);
    document.addEventListener("dragleave", handleDragLeave);
    document.addEventListener("drop", handleDrop);
}

export function detachApplicationMenu(): void {
    phone.removeEventListener("change", reportLayout);
    document.removeEventListener("pointerdown", startSheetDrag);
    document.removeEventListener("keydown", handleKeyDown);
    document.removeEventListener("click", handleDocumentClick);
    document.removeEventListener("dragenter", handleDragEnter);
    document.removeEventListener("dragover", handleDragOver);
    document.removeEventListener("dragleave", handleDragLeave);
    document.removeEventListener("drop", handleDrop);
    reference = null;
    fileInput = null;
    fileDragDepth = 0;
    editingActive = false;
}

export function openFilePicker(input: HTMLInputElement): void {
    input.click();
}

export function setEditingActive(active: boolean): void {
    editingActive = active;
}

// Include short landscape phones even when their width exceeds the portrait breakpoint.
const phone = matchMedia("(max-width: 52rem), (max-height: 32rem) and (pointer: coarse)");

function reportLayout(): void {
    void reference?.invokeMethodAsync("SetPhoneLayout", phone.matches);
}

function startSheetDrag(event: PointerEvent): void {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof HTMLElement)) return;
    const bar = event.target.closest<HTMLElement>(".phone-sheet__bar, .explorer-pull");
    const opening = bar?.classList.contains("explorer-pull");
    const sheet = bar?.parentElement;
    if (!bar || !sheet || (!opening && event.target.closest("button"))) return;

    // The handle owns the gesture. Suppress native fling and compatibility clicks.
    if (event.pointerType === "touch") {
        bar.addEventListener("touchstart", touch => touch.preventDefault(), { once: true, passive: false });
    }
    bar.setPointerCapture(event.pointerId);
    const surface = opening ? bar : sheet;
    const distance = (next: PointerEvent) => next.clientY - event.clientY;
    const move = (next: PointerEvent) => {
        if (next.pointerId !== event.pointerId) return;
        const drag = opening ? Math.max(-48, Math.min(0, distance(next))) : Math.max(0, distance(next));
        surface.style.translate = `0 ${drag}px`;
    };
    const finish = (next: PointerEvent) => {
        if (next.pointerId !== event.pointerId) return;
        bar.removeEventListener("pointermove", move);
        bar.removeEventListener("pointerup", finish);
        bar.removeEventListener("lostpointercapture", finish);
        surface.style.removeProperty("translate");
        if (next.type !== "pointerup") return;
        const tap = event.pointerType === "touch" && Math.abs(distance(next)) < 10;
        if (opening ? distance(next) <= -32 || tap : distance(next) >= 56) {
            // Keep the touch target mounted through touchend before Blazor removes the bar.
            requestAnimationFrame(() => {
                if (bar.isConnected) (opening ? bar : bar.querySelector("button"))?.click();
            });
        }
    };
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", finish);
    bar.addEventListener("lostpointercapture", finish);
}
