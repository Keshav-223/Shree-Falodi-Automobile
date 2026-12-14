import { useEffect, useRef, useState } from "react";

type VisibilityCallback = (visible: boolean) => void;

const listenersByElement = new Map<Element, VisibilityCallback>();
let sharedObserver: IntersectionObserver | null = null;

function getSharedObserver(): IntersectionObserver | null {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
    return null;
  }
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          listenersByElement.get(entry.target)?.(entry.isIntersecting);
        }
      },
      { threshold: 0.05 },
    );
  }
  return sharedObserver;
}

/** Observe whether an element is currently visible in the viewport. */
export function useInView<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(
    () => typeof window === "undefined" || typeof IntersectionObserver === "undefined",
  );

  useEffect(() => {
    const node = ref.current;
    const observer = getSharedObserver();
    if (!node || !observer) {
      setInView(true);
      return;
    }
    listenersByElement.set(node, setInView);
    observer.observe(node);
    return () => {
      observer.unobserve(node);
      listenersByElement.delete(node);
    };
  }, []);

  return { ref, inView };
}

export interface UseAnimatedNumberOptions {
  active?: boolean | undefined;
  resetOnInactive?: boolean | undefined;
  replayKey?: string | number | undefined;
  durationMs?: number | undefined;
}

/** Smoothly animate a numeric counter with reduced-motion support and optional viewport replay. */
export function useAnimatedNumber(target: number, options?: UseAnimatedNumberOptions) {
  const active = options?.active ?? true;
  const resetOnInactive = options?.resetOnInactive ?? false;
  const replayKey = options?.replayKey;
  const durationMs = options?.durationMs ?? 1100;

  const [value, setValue] = useState(0);
  const current = useRef(0);
  const prevReplayKey = useRef(replayKey);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;

    if (prevReplayKey.current !== replayKey) {
      prevReplayKey.current = replayKey;
      current.current = 0;
    }

    const finish = (nextValue = target) => {
      cancelAnimationFrame(frame);
      current.current = nextValue;
      setValue(nextValue);
    };

    const onPreferenceChange = () => {
      if (preference.matches) finish(target);
    };

    if (preference.matches) {
      finish(target);
    } else if (!active) {
      if (resetOnInactive) finish(0);
    } else {
      const from = current.current;
      if (from === target) {
        finish(target);
      } else {
        const started = performance.now();
        const tick = (now: number) => {
          const progress = Math.min(1, Math.max(0, (now - started) / durationMs));
          current.current = from + (target - from) * (1 - (1 - progress) ** 3);
          setValue(progress === 1 ? target : current.current);
          if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      }
    }

    preference.addEventListener("change", onPreferenceChange);
    return () => {
      cancelAnimationFrame(frame);
      preference.removeEventListener("change", onPreferenceChange);
    };
  }, [target, active, resetOnInactive, replayKey, durationMs]);

  return value;
}
