import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TrailerButton } from "./trailer-button";

/* The teaser button still goes somewhere before the page's code has started. */

const teaser = { src: "https://example.com/teaser.mp4", title: "The Film", slug: "the-film" };

// jsdom plays no video
beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
});
afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("trailer button", () => {
  it("links to the film page with the teaser open", () => {
    render(<TrailerButton {...teaser} />);
    expect(screen.getByRole("link", { name: /watch teaser/i })).toHaveAttribute(
      "href",
      "/movies/the-film?teaser",
    );
  });

  it("opens the teaser here once the page is running, without leaving", async () => {
    render(<TrailerButton {...teaser} />);
    await userEvent.click(screen.getByRole("link", { name: /watch teaser/i }));
    expect(screen.getByRole("dialog", { name: "The Film" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/");
  });

  it("keeps the click from the page's top loader, which would wait for a navigation", async () => {
    const topLoader = vi.fn();
    document.addEventListener("click", topLoader);
    render(<TrailerButton {...teaser} />);
    await userEvent.click(screen.getByRole("link", { name: /watch teaser/i }));
    document.removeEventListener("click", topLoader);
    expect(topLoader).not.toHaveBeenCalled();
  });

  it("opens on arrival by the teaser link, and drops it from the address when closed", async () => {
    window.history.replaceState(null, "", "/movies/the-film?teaser");
    render(<TrailerButton {...teaser} />);
    expect(screen.getByRole("dialog", { name: "The Film" })).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("stays closed for the teaser link of another film", () => {
    window.history.replaceState(null, "", "/movies/another-film?teaser");
    render(<TrailerButton {...teaser} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
