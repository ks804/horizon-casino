import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import GlobalError from "@/app/global-error";

describe("GlobalError", () => {
  it("renders its own document with retry and a way home", () => {
    const html = renderToStaticMarkup(
      <GlobalError error={new Error("x")} retry={() => {}} />,
    );
    expect(html).toContain('lang="ko"');
    expect(html).toContain("다시 시도");
    expect(html).toContain('href="/"');
  });
});
