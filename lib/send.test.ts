import { describe, expect, test } from "vitest";

import {
  buildLlmUrl,
  buildSendText,
  MAX_PREFILL_URL_LENGTH,
  toMarkdownFilename,
} from "@/lib/send";

describe("buildSendText", () => {
  test("프롬프트, 빈 줄, 본문 순서로 잇는다", () => {
    expect(buildSendText("요약해줘", "# 제목\n\n본문")).toBe(
      "요약해줘\n\n# 제목\n\n본문"
    );
  });

  test("프롬프트가 없거나 공백뿐이면 본문만 보낸다", () => {
    expect(buildSendText("", "본문")).toBe("본문");
    expect(buildSendText("   ", "본문")).toBe("본문");
  });
});

describe("buildLlmUrl", () => {
  test("짧은 내용은 ChatGPT 새 대화 주소의 q 매개변수에 싣는다", () => {
    expect(buildLlmUrl("ChatGPT", "요약해줘\n\n본문")).toBe(
      "https://chatgpt.com/?q=%EC%9A%94%EC%95%BD%ED%95%B4%EC%A4%98%0A%0A%EB%B3%B8%EB%AC%B8"
    );
  });

  test("짧은 내용은 Claude 새 대화 주소의 q 매개변수에 싣는다", () => {
    expect(buildLlmUrl("Claude", "a b&c")).toBe(
      "https://claude.ai/new?q=a%20b%26c"
    );
  });

  test("주소가 미리 채우기 한도를 넘으면 null을 돌려준다(긴 본문)", () => {
    const long = "가".repeat(3000); // 한 글자가 %XX%XX%XX 9자로 인코딩된다
    expect(buildLlmUrl("ChatGPT", long)).toBeNull();
    expect(buildLlmUrl("Claude", long)).toBeNull();
  });

  test("한도 바로 아래 길이는 미리 채운다", () => {
    const base = "https://chatgpt.com/?q=";
    const text = "a".repeat(MAX_PREFILL_URL_LENGTH - base.length);
    expect(buildLlmUrl("ChatGPT", text)).toHaveLength(MAX_PREFILL_URL_LENGTH);
    expect(buildLlmUrl("ChatGPT", text + "a")).toBeNull();
  });
});

describe("toMarkdownFilename", () => {
  test("페이지 제목에 .md를 붙인다", () => {
    expect(toMarkdownFilename("Use the saw, fear the saw")).toBe(
      "Use the saw, fear the saw.md"
    );
  });

  test("파일 이름에 쓸 수 없는 문자는 뺀다", () => {
    expect(toMarkdownFilename('a\\b/c:d*e?f"g<h>i|j')).toBe("abcdefghij.md");
  });

  test("남는 글자가 없으면 기본 이름을 쓴다", () => {
    expect(toMarkdownFilename("???")).toBe("document.md");
    expect(toMarkdownFilename("")).toBe("document.md");
  });
});
