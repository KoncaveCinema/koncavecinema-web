"use client";

import { useEffect, useState, type ReactNode } from "react";

import { usePrefersReducedMotion } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";

const SLIDE_MS = 9000;
/** The cross-fade between slides, matching `duration-1000` */
const FADE_MS = 1000;

/**
 * Rotating premiere billboard. The first slide is server-rendered (it holds the LCP image); the
 * next one mounts once the browser is idle, so it never competes with it, and each later one
 * as the slide before it shows, so a visitor who leaves early never downloads them. Advancing is
 * driven by the CSS progress animation (no JavaScript timers), pauses on hover, keyboard focus
 * and off-screen tabs, and is disabled for people who prefer reduced motion.
 */
export function HeroCarousel({ slides, labels }: { slides: ReactNode[]; labels: string[] }) {
  const [active, setActive] = useState(0);
  // The furthest slide mounted (with its image): always one ahead of the one showing
  const [reach, setReach] = useState(0);
  const [paused, setPaused] = useState(false);
  // The slide that takes taps: during a change, the one mostly in view (the outgoing slide for
  // the first half of the fade, the incoming one after), so a tap lands on what is seen
  const [tappable, setTappable] = useState(0);
  const autoplay = !usePrefersReducedMotion();

  useEffect(() => {
    const handle = setTimeout(() => setTappable(active), FADE_MS / 2);
    return () => clearTimeout(handle);
  }, [active]);

  useEffect(() => {
    const idle =
      window.requestIdleCallback ?? ((callback: () => void) => setTimeout(callback, 1200));
    const handle = idle(() => setReach((furthest) => Math.max(furthest, 1)));
    return () => {
      if (typeof handle === "number" && window.cancelIdleCallback)
        window.cancelIdleCallback(handle);
    };
  }, []);

  const count = slides.length;
  const go = (index: number) => {
    const next = ((index % count) + count) % count;
    setActive(next);
    setReach((furthest) => Math.max(furthest, next + 1));
  };

  return (
    <div
      className="relative"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      // Keyboard focus only: a tapped bar keeps focus on phones, which would pause it for good
      onFocusCapture={(event) => setPaused(event.target.matches(":focus-visible"))}
      onBlurCapture={() => setPaused(false)}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") go(active + 1);
        if (event.key === "ArrowLeft") go(active - 1);
      }}
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured premieres"
    >
      {slides.map((slide, index) => {
        if (index > reach) return null;
        const isActive = index === active;
        return (
          <div
            key={labels[index]}
            data-slide
            data-active={isActive}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${count}: ${labels[index]}`}
            inert={index !== tappable}
            // A tap on the outgoing slide keeps it in view
            onClickCapture={() => setActive(index)}
            className={cn(
              "transition-opacity duration-1000 ease-out",
              index === 0 ? "relative" : "absolute inset-0",
              isActive ? "opacity-100" : "opacity-0",
              index === tappable ? "z-10" : "z-0",
            )}
          >
            {slide}
          </div>
        );
      })}

      {count > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 mx-auto flex max-w-360 justify-end gap-2 px-5 sm:bottom-8 sm:px-8 lg:bottom-16 lg:px-16">
          {labels.map((label, index) => (
            <button
              key={label}
              type="button"
              onClick={() => go(index)}
              aria-label={`Show ${label}`}
              aria-current={index === active ? "true" : undefined}
              className="group pointer-events-auto py-3"
            >
              <span className="block h-0.75 w-10 overflow-hidden rounded-full bg-white/25 transition-colors group-hover:bg-white/40 sm:w-14">
                <span
                  className={cn(
                    "block h-full origin-left rounded-full bg-brand",
                    index === active ? "" : "scale-x-0",
                  )}
                  style={
                    index === active && autoplay
                      ? {
                          animation: `progress-fill ${SLIDE_MS}ms linear forwards`,
                          animationPlayState: paused ? "paused" : "running",
                        }
                      : undefined
                  }
                  onAnimationEnd={() => go(active + 1)}
                />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
