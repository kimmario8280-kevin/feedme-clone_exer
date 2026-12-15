import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";

import Home from "@/app/page";

test("홈 화면은 서비스 제목, URL 입력 칸, 다크 모드 토글을 보여준다", () => {
  render(<Home />);

  expect(
    screen.getByRole("heading", { level: 1, name: "웹 페이지를 Markdown으로" })
  ).toBeInTheDocument();
  expect(
    screen.getByRole("textbox", { name: "웹 페이지 URL" })
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: /모드로 전환/ })
  ).toBeInTheDocument();
});
