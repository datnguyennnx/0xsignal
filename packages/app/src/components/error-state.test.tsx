/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import { cleanup, fireEvent, renderDom, renderMarkup } from "../../test/render";

import { ErrorState } from "./error-state";

describe("ErrorState", () => {
  afterEach(() => {
    cleanup();
  });

  test("renders the brand art at md by default", () => {
    const view = renderDom(<ErrorState />);

    expect(view.container.querySelector("img")?.getAttribute("class")).toContain(
      "w-[clamp(7rem,18vmin,13rem)]",
    );
  });

  test("accepts a smaller table size", () => {
    const view = renderDom(<ErrorState size="sm" />);

    expect(view.container.querySelector("img")?.getAttribute("class")).toContain(
      "w-[clamp(3rem,6vmin,4.5rem)]",
    );
  });

  test("calls the retry action when the retry button is clicked", () => {
    let calls = 0;
    const view = renderDom(
      <ErrorState
        retryAction={() => {
          calls += 1;
        }}
      />,
    );

    fireEvent.click(view.getByRole("button", { name: "Retry" }));

    expect(calls).toBe(1);
  });

  test("keeps the default copy and retry affordance", () => {
    const html = renderMarkup(<ErrorState retryAction={() => {}} />);

    expect(html).toContain("Unable to load data");
    expect(html).toContain("An unexpected error occurred. Please try again.");
    expect(html).toContain("Retry");
    expect(html).toMatch(/<img src="[^"]*state\.webp"/);
  });

  test("honours caller overrides for title and description", () => {
    const html = renderMarkup(<ErrorState title="Custom title" description="Custom description" />);

    expect(html).toContain("Custom title");
    expect(html).toContain("Custom description");
  });

  test("defaults the retry label to Retry and honours an override", () => {
    expect(renderMarkup(<ErrorState retryAction={() => {}} />)).toContain("Retry");

    const html = renderMarkup(<ErrorState retryAction={() => {}} retryLabel="Try again" />);
    expect(html).toContain("Try again");
  });
});
