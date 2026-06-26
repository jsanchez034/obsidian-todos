import "@testing-library/jest-dom/vitest";

// jsdom doesn't implement HTMLCanvasElement.getContext — stub it so canvas-using
// components don't spam "Not implemented" errors across every test that renders them.
// Individual tests that need to assert on ctx calls use vi.spyOn(canvas, "getContext")
// to override this stub on a per-instance basis.
const noop = () => {};
const gradientStub = { addColorStop: noop };
const canvasCtxStub = {
  scale: noop,
  clearRect: noop,
  fillRect: noop,
  beginPath: noop,
  arc: noop,
  fill: noop,
  stroke: noop,
  moveTo: noop,
  lineTo: noop,
  save: noop,
  restore: noop,
  translate: noop,
  rotate: noop,
  createLinearGradient: () => gradientStub,
  createRadialGradient: () => gradientStub,
  fillStyle: "",
  strokeStyle: "",
  lineWidth: 1,
  globalAlpha: 1,
} as unknown as CanvasRenderingContext2D;

HTMLCanvasElement.prototype.getContext = ((
  _contexttype: string,
  _contextAttributes?: CanvasRenderingContext2DSettings,
) => canvasCtxStub) as typeof HTMLCanvasElement.prototype.getContext;

// @base-ui/react requires PointerEvent which jsdom doesn't provide
if (typeof globalThis.PointerEvent === "undefined") {
  class PointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 0;
      this.pointerType = params.pointerType ?? "";
    }
  }
  globalThis.PointerEvent = PointerEvent as any;
}

// next-themes requires window.matchMedia which jsdom doesn't provide
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});
