import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HeroCarousel } from "./carousel";

/* The hero downloads a slide's image only when the visitor is about to see it. */

const labels = ["First", "Second", "Third", "Fourth", "Fifth"];
const slides = labels.map((label) => <p key={label}>{label} film</p>);
let idle: (() => void) | undefined;

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal("requestIdleCallback", (callback: () => void) => {
    idle = callback;
    return 1;
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  idle = undefined;
});

const mounted = () => labels.filter((label) => screen.queryByText(`${label} film`));

describe("hero carousel", () => {
  it("mounts only the first slide, then the next one once the browser is idle", () => {
    render(<HeroCarousel slides={slides} labels={labels} />);
    expect(mounted()).toEqual(["First"]);

    act(() => idle?.());
    expect(mounted()).toEqual(["First", "Second"]);
  });

  it("mounts the slide a visitor jumps to and the one after it, nothing beyond", async () => {
    render(<HeroCarousel slides={slides} labels={labels} />);
    await userEvent.click(screen.getByRole("button", { name: "Show Third" }));
    // Slides mount in order up to one past the furthest reached
    expect(mounted()).toEqual(["First", "Second", "Third", "Fourth"]);
  });
});
