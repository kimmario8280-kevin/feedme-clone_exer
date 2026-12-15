import { describe, expect, test } from "vitest";

import { normalizeUrl } from "@/lib/url";

describe("normalizeUrl", () => {
  test("프로토콜 없이 입력한 주소에는 https://를 붙인다", () => {
    expect(normalizeUrl("stephango.com/saw")).toBe("https://stephango.com/saw");
  });

  test("http·https 주소는 앞뒤 공백만 걷어 그대로 쓴다", () => {
    expect(normalizeUrl("  https://stephango.com/saw ")).toBe(
      "https://stephango.com/saw"
    );
    expect(normalizeUrl("http://example.com/")).toBe("http://example.com/");
  });

  test("주소 형식이 아니면 null을 돌려준다", () => {
    expect(normalizeUrl("not a url")).toBeNull();
    expect(normalizeUrl("")).toBeNull();
    expect(normalizeUrl("hello")).toBeNull();
  });

  test("http·https가 아닌 프로토콜은 받지 않는다", () => {
    expect(normalizeUrl("ftp://example.com/file")).toBeNull();
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
  });

  test("프로토콜을 직접 쓴 localhost·IP 주소는 형식상 통과시킨다(차단은 서버가 한다)", () => {
    expect(normalizeUrl("http://localhost")).toBe("http://localhost/");
    expect(normalizeUrl("http://192.168.0.1")).toBe("http://192.168.0.1/");
  });
});
