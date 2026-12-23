interface Movable {
  stop(): void;
  drag(dx: number, dy: number): void;
  zoom(factor: number, at: { x: number; y: number }, smoothly?: boolean): void;
}

const CLICK_TOLERANCE_PX = 4;
const CONTROLS = "button, fieldset";

/** Dragging, pinching and the wheel. Every movement also has a button or a key. */
export function listenToPointers(element: HTMLElement, stage: Movable, onEmptyClick: () => void): void {
  const pointers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  let spread = 0;

  const local = (x: number, y: number) => {
    const area = element.getBoundingClientRect();
    return { x: x - area.left, y: y - area.top };
  };
  const onControl = (event: Event) => event.target instanceof Element && event.target.closest(CONTROLS) !== null;

  element.addEventListener("pointerdown", (event) => {
    if (onControl(event)) return;
    stage.stop();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    moved = 0;
    element.setPointerCapture(event.pointerId);
    element.classList.add("drag");
  });

  element.addEventListener("pointermove", (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const now = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, now);
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const distance = Math.hypot(now.x - other.x, now.y - other.y);
      if (spread > 0) stage.zoom(distance / spread, local((now.x + other.x) / 2, (now.y + other.y) / 2));
      spread = distance;
      moved = CLICK_TOLERANCE_PX;
      return;
    }
    moved += Math.abs(now.x - last.x) + Math.abs(now.y - last.y);
    stage.drag(now.x - last.x, now.y - last.y);
  });

  const release = (event: PointerEvent) => {
    spread = 0;
    if (!pointers.delete(event.pointerId) || pointers.size > 0) return;
    element.classList.remove("drag");
    if (event.type === "pointerup" && moved < CLICK_TOLERANCE_PX) onEmptyClick();
  };
  element.addEventListener("pointerup", release);
  element.addEventListener("pointercancel", release);

  element.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      stage.stop();
      const speed = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 0.0016 : 0.05;
      stage.zoom(Math.exp(-event.deltaY * speed), local(event.clientX, event.clientY));
    },
    { passive: false },
  );

  element.addEventListener("dblclick", (event) => {
    if (!onControl(event)) stage.zoom(2.2, local(event.clientX, event.clientY), true);
  });
}
