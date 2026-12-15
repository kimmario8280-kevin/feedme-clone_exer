// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { convertUrl, type ConvertDeps } from "@/lib/convert";

const ARTICLE_HTML = `<!doctype html><html><head>
<title>Use the saw, fear the saw</title>
<meta name="author" content="Steph Ango">
<meta property="article:published_time" content="2025-10-20T00:00:00+00:00">
</head><body>
<nav><a href="/">Home</a><a href="/about">About</a></nav>
<article>
<h1>Use the saw, fear the saw</h1>
<p>When I learned to use a table saw, my teacher impressed upon me that the machine wants to cut fingers. Fear the saw!</p>
<p>Powerful tools can do powerful things. If you want to make handmade wooden furniture you have to cut wood.</p>
<ul><li>Decide what to cut first</li><li>Keep your hands away from the blade</li></ul>
</article>
<footer>Copyright</footer>
</body></html>`;

const EMPTY_HTML = `<!doctype html><html><head><title>Search</title></head><body></body></html>`;

function html(body: string, init: ResponseInit = {}) {
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
    ...init,
  });
}

function deps(overrides: Partial<ConvertDeps> = {}): ConvertDeps {
  return {
    fetch: vi.fn(async () => html(ARTICLE_HTML)),
    lookup: vi.fn(async () => ["93.184.215.14"]),
    ...overrides,
  };
}

describe("convertUrl", () => {
  test("본문이 있는 페이지는 제목·작성자·게시일과 Markdown 본문을 돌려준다", async () => {
    const result = await convertUrl("https://stephango.com/saw", deps());

    expect(result).toMatchObject({
      ok: true,
      doc: {
        url: "https://stephango.com/saw",
        title: "Use the saw, fear the saw",
        author: "Steph Ango",
        published: "2025-10-20T00:00:00+00:00",
      },
    });
    if (!result.ok) throw new Error("unreachable");
    expect(result.doc.markdown).toContain("Fear the saw!");
    expect(result.doc.markdown).toContain("- Decide what to cut first");
    expect(result.doc.markdown).not.toContain("Copyright");
  });

  test("본문이 없는 페이지는 no_content로 알린다", async () => {
    const result = await convertUrl(
      "https://example.com/search",
      deps({ fetch: vi.fn(async () => html(EMPTY_HTML)) })
    );
    expect(result).toEqual({ ok: false, reason: "no_content" });
  });

  test.each([
    "http://localhost/",
    "http://127.0.0.1/",
    "http://192.168.0.1/",
    "http://10.0.0.5/",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
  ])("%s 처럼 내부망 주소는 가져오지 않는다", async (url) => {
    const d = deps({ lookup: vi.fn(async () => ["127.0.0.1"]) });
    const result = await convertUrl(url, d);
    expect(result).toEqual({ ok: false, reason: "fetch_failed" });
    expect(d.fetch).not.toHaveBeenCalled();
  });

  test("도메인이 사설 IP로 풀리면 가져오지 않는다", async () => {
    const d = deps({ lookup: vi.fn(async () => ["8.8.8.8", "10.1.2.3"]) });
    const result = await convertUrl("https://internal.example.com/", d);
    expect(result).toEqual({ ok: false, reason: "fetch_failed" });
    expect(d.fetch).not.toHaveBeenCalled();
  });

  test("리디렉션이 사설 주소로 향하면 따라가지 않는다", async () => {
    const fetch = vi.fn(async () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://192.168.0.1/admin" },
      })
    );
    const result = await convertUrl("https://example.com/", deps({ fetch }));
    expect(result).toEqual({ ok: false, reason: "fetch_failed" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test("공개 주소로 향하는 리디렉션은 따라가서 변환한다", async () => {
    const fetch = vi
      .fn<ConvertDeps["fetch"]>()
      .mockResolvedValueOnce(
        new Response(null, { status: 301, headers: { location: "/saw" } })
      )
      .mockResolvedValueOnce(html(ARTICLE_HTML));
    const result = await convertUrl("https://stephango.com/old", deps({ fetch }));
    expect(result.ok).toBe(true);
    expect(fetch.mock.calls[1][0]).toBe("https://stephango.com/saw");
  });

  test.each([
    ["404 응답", async () => html("not found", { status: 404 })],
    ["500 응답", async () => html("oops", { status: 500 })],
    [
      "HTML이 아닌 응답",
      async () =>
        new Response("{}", { headers: { "content-type": "application/json" } }),
    ],
    [
      "네트워크 실패",
      async () => {
        throw new TypeError("fetch failed");
      },
    ],
    [
      "시간 초과",
      async () => {
        throw new DOMException("timed out", "TimeoutError");
      },
    ],
  ] as const)("%s는 fetch_failed로 알린다", async (_name, impl) => {
    const result = await convertUrl(
      "https://example.com/",
      deps({ fetch: vi.fn(impl) })
    );
    expect(result).toEqual({ ok: false, reason: "fetch_failed" });
  });

  // "한국어 본문입니다" in EUC-KR
  const KOREAN_EUC_KR = [
    0xc7, 0xd1, 0xb1, 0xb9, 0xbe, 0xee, 0x20, 0xba, 0xbb, 0xb9, 0xae, 0xc0,
    0xd4, 0xb4, 0xcf, 0xb4, 0xd9,
  ];
  function eucKrPage(head: string) {
    const enc = new TextEncoder();
    const sentence = [...KOREAN_EUC_KR, 0x2e, 0x20];
    return new Uint8Array([
      ...enc.encode(`<!doctype html><html><head>${head}<title>t</title></head><body><article><p>`),
      ...Array.from({ length: 20 }, () => sentence).flat(),
      ...enc.encode("</p></article></body></html>"),
    ]);
  }

  test.each([
    ["Content-Type 헤더", "text/html; charset=EUC-KR", ""],
    [
      "HTML meta 태그",
      "text/html",
      '<meta http-equiv="Content-Type" content="text/html; charset=euc-kr">',
    ],
  ])("%s에 선언된 EUC-KR 인코딩으로 본문을 읽는다", async (_name, type, head) => {
    const fetch = vi.fn(
      async () =>
        new Response(eucKrPage(head), { headers: { "content-type": type } })
    );
    const result = await convertUrl("https://example.co.kr/", deps({ fetch }));
    if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
    expect(result.doc.markdown).toContain("한국어 본문입니다.");
    expect(result.doc.markdown).not.toContain("�");
  });

  test("존재하지 않는 도메인(DNS 실패)은 fetch_failed로 알린다", async () => {
    const d = deps({
      lookup: vi.fn(async () => {
        throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
      }),
    });
    expect(await convertUrl("https://no-such-domain.invalid/", d)).toEqual({
      ok: false,
      reason: "fetch_failed",
    });
  });
});
