import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LandscapeArt } from "./landscape-art";

/* A film's wide art when only one poster exists. */

// next/image needs a loader in tests; a plain img keeps the classes visible
vi.mock("next/image", () => ({
  default: ({ fill: _fill, priority: _priority, ...props }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} />
  ),
}));

describe("landscape art", () => {
  it("shows the landscape poster when there is one", () => {
    render(<LandscapeArt landscape="/l.jpg" portrait="/p.jpg" alt="Still" />);
    expect(screen.getByAltText("Still")).toHaveAttribute("src", "/l.jpg");
    expect(screen.getByAltText("Still")).toHaveClass("object-cover");
  });

  it("shows the portrait whole on a blurred copy of itself when there's no landscape", () => {
    const { container } = render(<LandscapeArt landscape="" portrait="/p.jpg" alt="Still" />);
    expect(screen.getByAltText("Still")).toHaveClass("object-contain");
    const images = container.querySelectorAll("img");
    expect(images).toHaveLength(2);
    expect(images[0]).toHaveClass("blur-[24px]");
  });
});
