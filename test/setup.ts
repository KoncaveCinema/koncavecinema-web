import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// The test browser has no layout. The code boxes (input-otp) look for a password manager's badge
// beside them whenever they take focus, which they do on arrival: nothing is ever there. (Server
// tests run without a document at all.)
if (typeof document !== "undefined") document.elementFromPoint ??= () => null;

afterEach(() => {
  cleanup();
});
