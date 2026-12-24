import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";

interface EffectSlot {
  fn: () => void | (() => void);
  deps?: unknown[];
  cleanup?: () => void;
}

const hookState = {
  refs: [] as Array<{ current: unknown }>,
  refIndex: 0,
  effects: [] as EffectSlot[],
  effectIndex: 0,
};

function depsChanged(a?: unknown[], b?: unknown[]): boolean {
  if (!a || !b || a.length !== b.length) return true;
  return a.some((value, idx) => !Object.is(value, b[idx]));
}

vi.mock("react", async () => {
  const actual = await vi.importActual<typeof import("react")>("react");
  const useRefImpl = <T,>(initial: T) => {
    const idx = hookState.refIndex++;
    if (!(idx in hookState.refs)) {
      hookState.refs[idx] = { current: initial };
    }
    return hookState.refs[idx] as { current: T };
  };
  const useEffectImpl = (fn: () => void | (() => void), deps?: unknown[]) => {
    const idx = hookState.effectIndex++;
    const prev = hookState.effects[idx];
    if (!prev || deps === undefined || depsChanged(prev.deps, deps)) {
      hookState.effects[idx] = { fn, deps, cleanup: prev?.cleanup };
    }
  };
  const useMemoImpl = <T,>(factory: () => T) => factory();

  return {
    ...actual,
    default: {
      ...actual,
      useRef: useRefImpl,
      useEffect: useEffectImpl,
      useMemo: useMemoImpl,
    },
    useRef: useRefImpl,
    useEffect: useEffectImpl,
    useMemo: useMemoImpl,
  };
});

import {
  ModalDialog,
  buildDialogClassName,
  isPointerOutsideRect,
  type ModalDialogProps,
} from "@/components/ui/ModalDialog";

interface FakePointerEvent {
  clientX: number;
  clientY: number;
  button?: number;
  target?: unknown;
}

interface FakeDialogElement {
  open: boolean;
  showModal: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  getBoundingClientRect: () => DOMRect;
  listeners: Map<string, Set<(e: FakePointerEvent) => void>>;
  emitPointer: (type: string, event: FakePointerEvent) => void;
}

interface FakePanelElement {
  getBoundingClientRect: () => DOMRect;
  contains: (node: unknown) => boolean;
}

interface RenderedDialogElement {
  type: string;
  props: {
    ref: { current: FakeDialogElement | null };
    className: string;
    closedby?: string;
    role?: string;
    "aria-modal"?: string;
    "aria-label"?: string;
    "aria-labelledby"?: string;
    onCancel: (e: { preventDefault: () => void }) => void;
    onClose: (e: { currentTarget: { open: boolean } }) => void;
    children: {
      type: string;
      props: {
        ref: { current: FakePanelElement | null };
        className: string;
        children: React.ReactNode;
      };
    };
  };
}

function makeRect(
  left: number,
  top: number,
  width: number,
  height: number
): DOMRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    x: left,
    y: top,
    toJSON: () => ({}),
  };
}

function createFakeDialog(
  onNativeCloseRef: { current: ((e: { currentTarget: { open: boolean } }) => void) | null }
): FakeDialogElement {
  const listeners = new Map<string, Set<(e: FakePointerEvent) => void>>();
  const dialog: FakeDialogElement = {
    open: false,
    listeners,
    showModal: vi.fn(() => {
      dialog.open = true;
    }),
    close: vi.fn(() => {
      if (!dialog.open) return;
      dialog.open = false;
      onNativeCloseRef.current?.({ currentTarget: dialog });
    }),
    addEventListener: vi.fn(
      (type: string, handler: (e: FakePointerEvent) => void) => {
        if (!listeners.has(type)) {
          listeners.set(type, new Set());
        }
        listeners.get(type)!.add(handler);
      }
    ),
    removeEventListener: vi.fn(
      (type: string, handler: (e: FakePointerEvent) => void) => {
        listeners.get(type)?.delete(handler);
      }
    ),
    getBoundingClientRect: () => makeRect(0, 0, 1280, 800),
    emitPointer(type: string, event: FakePointerEvent) {
      for (const handler of listeners.get(type) ?? []) {
        handler(event);
      }
    },
  };
  return dialog;
}

function mountModalDialog(
  initialProps: Partial<ModalDialogProps> = {},
  options: { panelRect?: DOMRect } = {}
) {
  const onClose = initialProps.onClose ?? vi.fn();
  const onNativeCloseRef: {
    current: ((e: { currentTarget: { open: boolean } }) => void) | null;
  } = { current: null };

  const dialog = createFakeDialog(onNativeCloseRef);
  const panelRect = options.panelRect ?? makeRect(400, 200, 480, 400);
  const panel: FakePanelElement = {
    getBoundingClientRect: () => panelRect,
    contains: () => false,
  };

  let currentElement: RenderedDialogElement;
  const ranEffects = new WeakSet<() => void | (() => void)>();

  const render = (overrideProps: Partial<ModalDialogProps> = {}) => {
    hookState.refIndex = 0;
    hookState.effectIndex = 0;
    const props: ModalDialogProps = {
      onClose,
      panelClassName:
        "animate-sheet relative flex max-h-[90vh] w-full flex-col sm:max-w-[460px]",
      children: React.createElement("p", null, "Contenu de la modale"),
      ...initialProps,
      ...overrideProps,
    };

    currentElement = ModalDialog(props) as unknown as RenderedDialogElement;
    currentElement.props.ref.current = dialog;
    currentElement.props.children.props.ref.current = panel;
    onNativeCloseRef.current = currentElement.props.onClose;

    for (const eff of hookState.effects) {
      if (eff && !ranEffects.has(eff.fn)) {
        eff.cleanup?.();
        const cleanup = eff.fn();
        eff.cleanup = typeof cleanup === "function" ? cleanup : undefined;
        ranEffects.add(eff.fn);
      }
    }

    return currentElement;
  };

  const unmount = () => {
    for (const eff of hookState.effects) {
      eff?.cleanup?.();
    }
  };

  render();

  return {
    get element() {
      return currentElement;
    },
    dialog,
    panel,
    onClose,
    rerender: render,
    unmount,
  };
}

describe("ModalDialog", () => {
  const originalHtmlDialogElement = globalThis.HTMLDialogElement;

  beforeEach(() => {
    hookState.refs = [];
    hookState.refIndex = 0;
    hookState.effects = [];
    hookState.effectIndex = 0;
    Reflect.deleteProperty(globalThis, "HTMLDialogElement");
  });

  afterEach(() => {
    if (originalHtmlDialogElement === undefined) {
      Reflect.deleteProperty(globalThis, "HTMLDialogElement");
    } else {
      Object.defineProperty(globalThis, "HTMLDialogElement", {
        value: originalHtmlDialogElement,
        configurable: true,
        writable: true,
      });
    }
  });

  it("renders a native <dialog>, calls showModal(), and omits redundant ARIA dialog attributes", () => {
    const mounted = mountModalDialog({
      ariaLabel: "Mot de passe oublié",
    });

    expect(mounted.element.type).toBe("dialog");
    expect(mounted.element.props.role).toBeUndefined();
    expect(mounted.element.props["aria-modal"]).toBeUndefined();
    expect(mounted.element.props["aria-label"]).toBe("Mot de passe oublié");
    expect(mounted.element.props.closedby).toBe("any");
    expect(mounted.dialog.showModal).toHaveBeenCalledTimes(1);
    expect(mounted.dialog.open).toBe(true);

    mounted.unmount();
  });

  it('sets closedby="none" when disableClose is true and prevents native cancel', () => {
    const mounted = mountModalDialog({ disableClose: true });

    expect(mounted.element.props.closedby).toBe("none");

    const preventDefault = vi.fn();
    mounted.element.props.onCancel({ preventDefault });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(mounted.onClose).not.toHaveBeenCalled();

    mounted.unmount();
  });

  it("allows native cancel and invokes onClose once on native close", () => {
    const mounted = mountModalDialog({ disableClose: false });

    const preventDefault = vi.fn();
    mounted.element.props.onCancel({ preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();

    // Simulate browser closing dialog and firing native close event
    mounted.dialog.open = false;
    mounted.element.props.onClose({ currentTarget: mounted.dialog });
    expect(mounted.onClose).toHaveBeenCalledTimes(1);

    // Guard against duplicate close notifications
    mounted.element.props.onClose({ currentTarget: mounted.dialog });
    expect(mounted.onClose).toHaveBeenCalledTimes(1);

    mounted.unmount();
    expect(mounted.onClose).toHaveBeenCalledTimes(1);
  });

  it("does not invoke onClose during unmount cleanup or stale StrictMode close events", () => {
    const mounted = mountModalDialog();

    // Stale close event while dialog is still open (React StrictMode race)
    mounted.element.props.onClose({ currentTarget: { open: true } });
    expect(mounted.onClose).not.toHaveBeenCalled();

    // Unmount closes dialog cleanly without notifying onClose
    mounted.unmount();
    expect(mounted.dialog.close).toHaveBeenCalledTimes(1);
    expect(mounted.onClose).not.toHaveBeenCalled();
  });

  it("focuses initialFocusRef element on mount when provided", () => {
    const focus = vi.fn();
    const initialFocusRef = {
      current: { focus } as unknown as HTMLElement,
    };

    const mounted = mountModalDialog({ initialFocusRef });
    expect(focus).toHaveBeenCalledTimes(1);

    mounted.unmount();
  });

  describe("Safari closedby fallback (pointerdown + pointerup outside panel)", () => {
    beforeEach(() => {
      // Simulate Safari: HTMLDialogElement exists without closedBy in prototype
      class SafariHTMLDialogElement {}
      Object.defineProperty(globalThis, "HTMLDialogElement", {
        value: SafariHTMLDialogElement,
        configurable: true,
        writable: true,
      });
    });

    it("dismisses when both pointerdown and pointerup occur outside visible panel", () => {
      const mounted = mountModalDialog(
        {},
        { panelRect: makeRect(400, 200, 480, 400) }
      );

      mounted.dialog.emitPointer("pointerdown", {
        clientX: 50,
        clientY: 50,
        button: 0,
      });
      mounted.dialog.emitPointer("pointerup", {
        clientX: 55,
        clientY: 52,
        button: 0,
      });

      expect(mounted.dialog.close).toHaveBeenCalledTimes(1);
      expect(mounted.onClose).toHaveBeenCalledTimes(1);

      mounted.unmount();
    });

    it("does NOT dismiss on clicks inside the panel", () => {
      const mounted = mountModalDialog(
        {},
        { panelRect: makeRect(400, 200, 480, 400) }
      );

      mounted.dialog.emitPointer("pointerdown", {
        clientX: 500,
        clientY: 300,
        button: 0,
      });
      mounted.dialog.emitPointer("pointerup", {
        clientX: 520,
        clientY: 310,
        button: 0,
      });

      expect(mounted.dialog.close).not.toHaveBeenCalled();
      expect(mounted.onClose).not.toHaveBeenCalled();

      mounted.unmount();
    });

    it("does NOT dismiss on drag-out text selection starting inside panel and ending on backdrop", () => {
      const mounted = mountModalDialog(
        {},
        { panelRect: makeRect(400, 200, 480, 400) }
      );

      mounted.dialog.emitPointer("pointerdown", {
        clientX: 450,
        clientY: 250,
        button: 0,
      });
      mounted.dialog.emitPointer("pointerup", {
        clientX: 100,
        clientY: 100,
        button: 0,
      });

      expect(mounted.dialog.close).not.toHaveBeenCalled();
      expect(mounted.onClose).not.toHaveBeenCalled();

      mounted.unmount();
    });

    it("does NOT dismiss on drag-in starting on backdrop and ending inside panel", () => {
      const mounted = mountModalDialog(
        {},
        { panelRect: makeRect(400, 200, 480, 400) }
      );

      mounted.dialog.emitPointer("pointerdown", {
        clientX: 50,
        clientY: 50,
        button: 0,
      });
      mounted.dialog.emitPointer("pointerup", {
        clientX: 500,
        clientY: 300,
        button: 0,
      });

      expect(mounted.dialog.close).not.toHaveBeenCalled();
      expect(mounted.onClose).not.toHaveBeenCalled();

      mounted.unmount();
    });

    it("does NOT dismiss when disableClose is true or on right-click", () => {
      const mounted = mountModalDialog(
        { disableClose: true },
        { panelRect: makeRect(400, 200, 480, 400) }
      );

      mounted.dialog.emitPointer("pointerdown", {
        clientX: 20,
        clientY: 20,
        button: 0,
      });
      mounted.dialog.emitPointer("pointerup", {
        clientX: 20,
        clientY: 20,
        button: 0,
      });
      expect(mounted.onClose).not.toHaveBeenCalled();

      mounted.rerender({ disableClose: false });
      mounted.dialog.emitPointer("pointerdown", {
        clientX: 20,
        clientY: 20,
        button: 2,
      });
      mounted.dialog.emitPointer("pointerup", {
        clientX: 20,
        clientY: 20,
        button: 2,
      });
      expect(mounted.onClose).not.toHaveBeenCalled();

      mounted.unmount();
    });

    it("skips Safari pointer fallback listeners when native closedBy is supported", () => {
      class ModernHTMLDialogElement {
        get closedBy() {
          return "any";
        }
      }
      Object.defineProperty(globalThis, "HTMLDialogElement", {
        value: ModernHTMLDialogElement,
        configurable: true,
        writable: true,
      });

      const mounted = mountModalDialog();
      expect(mounted.dialog.addEventListener).not.toHaveBeenCalled();

      mounted.unmount();
    });

    it("resets pending outside press on pointercancel and respects dynamic disableClose toggles", () => {
      const mounted = mountModalDialog(
        { disableClose: false },
        { panelRect: makeRect(400, 200, 480, 400) }
      );

      // pointercancel clears pointerDownOutside so subsequent pointerup does not close
      mounted.dialog.emitPointer("pointerdown", {
        clientX: 20,
        clientY: 20,
        button: 0,
      });
      mounted.dialog.emitPointer("pointercancel", {
        clientX: 20,
        clientY: 20,
      });
      mounted.dialog.emitPointer("pointerup", {
        clientX: 20,
        clientY: 20,
        button: 0,
      });
      expect(mounted.onClose).not.toHaveBeenCalled();

      // Dynamically disable close (e.g. while uploading/submitting)
      mounted.rerender({ disableClose: true });
      expect(mounted.element.props.closedby).toBe("none");
      mounted.dialog.emitPointer("pointerdown", {
        clientX: 20,
        clientY: 20,
        button: 0,
      });
      mounted.dialog.emitPointer("pointerup", {
        clientX: 20,
        clientY: 20,
        button: 0,
      });
      expect(mounted.onClose).not.toHaveBeenCalled();

      mounted.unmount();
    });
  });

  describe("layout helpers", () => {
    it("maps bottom-sheet and GlobalSearchModal classes without leaking display utilities to <dialog>", () => {
      const sheetClasses = buildDialogClassName(
        "animate-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-0 sm:items-center sm:p-4 dark:bg-black/60",
        "animate-sheet relative flex max-h-[92vh] w-full flex-col overflow-hidden sm:max-w-[520px]"
      );
      expect(sheetClasses.split(" ")).toEqual([
        "mwg-dialog",
        "max-h-[92vh]",
        "w-full",
        "sm:max-w-[520px]",
      ]);

      const searchClasses = buildDialogClassName(
        "fixed inset-0 z-50 flex items-start justify-center bg-black/35 backdrop-blur-[2px] md:pt-[10vh] dark:bg-black/60",
        "flex h-full w-full flex-col bg-[var(--bg-page)] md:h-auto md:max-h-[72vh] md:max-w-[560px]"
      );
      expect(searchClasses.split(" ")).toEqual([
        "mwg-dialog",
        "mwg-dialog--top",
        "mwg-dialog--top-offset-md",
        "mwg-dialog--blur",
        "mwg-dialog--mobile-full-md-fit",
        "w-full",
        "md:max-h-[72vh]",
        "md:max-w-[560px]",
      ]);
    });

    it("correctly detects points inside vs outside a DOMRect", () => {
      const rect = makeRect(100, 100, 200, 150);
      expect(isPointerOutsideRect(150, 150, rect)).toBe(false);
      expect(isPointerOutsideRect(100, 100, rect)).toBe(false);
      expect(isPointerOutsideRect(300, 250, rect)).toBe(false);
      expect(isPointerOutsideRect(99, 150, rect)).toBe(true);
      expect(isPointerOutsideRect(301, 150, rect)).toBe(true);
      expect(isPointerOutsideRect(150, 99, rect)).toBe(true);
      expect(isPointerOutsideRect(150, 251, rect)).toBe(true);
    });
  });
});
