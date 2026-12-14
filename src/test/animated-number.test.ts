import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAnimatedNumber } from "@/hooks/use-animated-number";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Inventory counting animation", () => {
  it("counts toward the exact stock quantity and settles on later updates", () => {
    let callback: FrameRequestCallback | undefined;
    vi.spyOn(performance, "now").mockReturnValue(0);
    vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
      callback = next;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const { result, rerender } = renderHook(({ target }) => useAnimatedNumber(target), {
      initialProps: { target: 3 },
    });
    expect(result.current).toBe(0);
    act(() => callback?.(650));
    expect(result.current).toBeGreaterThan(0);
    expect(result.current).toBeLessThan(3);
    act(() => callback?.(1300));
    expect(result.current).toBe(3);
    rerender({ target: 5 });
    act(() => callback?.(1300));
    expect(result.current).toBe(5);
  });
  it("shows the final quantity immediately when reduced motion is requested", () => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    vi.spyOn(window, "matchMedia").mockReturnValue({ ...preference, matches: true });
    const request = vi.fn();
    vi.stubGlobal("requestAnimationFrame", request);
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const { result } = renderHook(() => useAnimatedNumber(3));
    expect(result.current).toBe(3);
    expect(request).not.toHaveBeenCalled();
  });
});
