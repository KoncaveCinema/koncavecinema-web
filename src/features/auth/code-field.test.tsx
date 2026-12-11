import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CodeField } from "./code-field";

/* The six code boxes are ready to type into: no click needed first. */

// The test browser lacks what the code boxes measure with
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const field = (disabled: boolean) => (
  <CodeField id="code" value="" onChange={() => {}} disabled={disabled} />
);

describe("the code boxes", () => {
  it("take focus as soon as they show", () => {
    render(field(false));
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("take it back once a code has been checked", () => {
    const { rerender } = render(field(false));
    // Checking a code disables the boxes, which drops focus in a browser (not in this test one)
    rerender(field(true));
    screen.getByRole("textbox").blur();
    rerender(field(false));
    expect(screen.getByRole("textbox")).toHaveFocus();
  });
});
