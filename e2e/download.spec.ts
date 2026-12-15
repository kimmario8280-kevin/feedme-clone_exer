import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

const DOC = {
  url: "https://example.com/post",
  title: 'Notes: "A/B" test?',
  author: "",
  published: "",
  markdown: "# Heading\n\n본문 첫 줄\n\n- item",
};

test("[.md 다운로드]는 <제목>.md 파일에 본문 Markdown을 저장한다", async ({
  page,
}) => {
  await page.route("**/api/convert", (route) =>
    route.fulfill({ json: { doc: DOC } })
  );
  await page.goto("/");
  await page.getByRole("textbox", { name: "웹 페이지 URL" }).fill(DOC.url);
  await page.getByRole("button", { name: "변환" }).click();
  await expect(page.getByRole("heading", { name: DOC.title })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: ".md 다운로드" }).click(),
  ]);

  expect(download.suggestedFilename()).toBe("Notes AB test.md");
  expect(await readFile(await download.path(), "utf8")).toBe(DOC.markdown);
});
