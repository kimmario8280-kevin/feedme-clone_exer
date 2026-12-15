import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { Converter } from "@/components/converter";
import { Toaster } from "@/components/ui/sonner";

const SAW = {
  url: "https://stephango.com/saw",
  title: "Use the saw, fear the saw",
  author: "Steph Ango",
  published: "2025-10-20T00:00:00+00:00",
  markdown:
    "Fear the saw!\n\n## Tools\n\n- one\n- two\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n```js\nconst x = 1\n```",
};

const NO_AUTHOR = {
  url: "https://react.dev/learn",
  title: "Quick Start",
  author: "",
  published: "",
  markdown: "Welcome to the React documentation!",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

let fetchMock: ReturnType<typeof vi.fn>;
let writeText: ReturnType<typeof vi.fn>;
let openMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async () => jsonResponse({ doc: SAW }));
  vi.stubGlobal("fetch", fetchMock);
  writeText = vi.fn(async () => {});
  openMock = vi.fn();
  vi.stubGlobal("open", openMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup() {
  const user = userEvent.setup();
  // userEvent.setup() installs its own clipboard; replace writeText after it.
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  render(
    <>
      <Converter />
      <Toaster />
    </>
  );
  const input = screen.getByRole("textbox", { name: "웹 페이지 URL" });
  const submit = screen.getByRole("button", { name: "변환" });
  return { user, input, submit };
}

async function convert(user: ReturnType<typeof userEvent.setup>, url: string) {
  const input = screen.getByRole("textbox", { name: "웹 페이지 URL" });
  await user.clear(input);
  await user.type(input, url);
  await user.click(screen.getByRole("button", { name: "변환" }));
}

function chip(name: string) {
  return within(screen.getByRole("group", { name: "프롬프트" })).getByRole(
    "button",
    { name }
  );
}

function requestedUrl(call = 0) {
  const [, init] = fetchMock.mock.calls[call] as [string, RequestInit];
  return JSON.parse(String(init.body)).url as string;
}

describe("입력", () => {
  test("처음에는 빈 상태 안내를 보여 준다", () => {
    setup();
    expect(
      screen.getByText("변환할 페이지 주소를 붙여넣으세요")
    ).toBeInTheDocument();
  });

  test("올바른 주소를 붙여넣으면 버튼 없이 변환한다", async () => {
    const { user, input } = setup();
    await user.click(input);
    await user.paste("https://stephango.com/saw");

    expect(
      await screen.findByRole("heading", { name: "Use the saw, fear the saw" })
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestedUrl()).toBe("https://stephango.com/saw");
  });

  test("입력 중인 주소에 일부만 붙여넣으면 자동으로 변환하지 않는다", async () => {
    const { user, input } = setup();
    await user.type(input, "https://stephango.com/");
    await user.paste("saw");

    await new Promise((r) => setTimeout(r, 20));
    expect(input).toHaveValue("https://stephango.com/saw");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("프로토콜 없는 주소는 https://를 붙여 요청한다", async () => {
    const { user } = setup();
    await convert(user, "stephango.com/saw");
    await screen.findByRole("heading", { name: SAW.title });
    expect(requestedUrl()).toBe("https://stephango.com/saw");
  });

  test("주소 형식이 틀리면 오류 문구를 보이고 서버에 요청하지 않는다", async () => {
    const { user, input } = setup();
    await convert(user, "not a url");

    expect(
      screen.getByText(
        "http:// 또는 https://로 시작하는 웹 페이지 주소를 입력하세요."
      )
    ).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("변환 중에는 버튼과 입력 칸이 비활성화되고 스켈레톤이 보인다", async () => {
    let resolve!: (r: Response) => void;
    fetchMock.mockImplementation(
      () => new Promise<Response>((r) => (resolve = r))
    );
    const { user, input } = setup();
    await convert(user, "https://stephango.com/saw");

    const busy = screen.getByRole("button", { name: /변환 중…/ });
    expect(busy).toBeDisabled();
    expect(input).toBeDisabled();
    expect(screen.getByLabelText("변환 중")).toHaveAttribute(
      "aria-busy",
      "true"
    );

    await act(async () => resolve(jsonResponse({ doc: SAW })));
    expect(
      await screen.findByRole("heading", { name: SAW.title })
    ).toBeInTheDocument();
    expect(input).toBeEnabled();
  });
});

describe("결과", () => {
  test("제목 아래에 작성자·게시일·도메인을 구분점으로 잇는다", async () => {
    const { user } = setup();
    await convert(user, SAW.url);
    const meta = await screen.findByTestId("doc-meta");
    expect(meta).toHaveTextContent(
      "Steph Ango·2025년 10월 20일·stephango.com ↗"
    );
    expect(within(meta).getByRole("link")).toHaveAttribute("href", SAW.url);
  });

  test("작성자와 게시일이 없으면 그 자리와 구분점이 빠진다", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ doc: NO_AUTHOR }));
    const { user } = setup();
    await convert(user, NO_AUTHOR.url);
    const meta = await screen.findByTestId("doc-meta");
    expect(meta).toHaveTextContent(/^react\.dev ↗$/);
  });

  test("본문 Markdown을 제목·목록·표·코드 블록으로 렌더링한다", async () => {
    const { user } = setup();
    await convert(user, SAW.url);
    const body = await screen.findByTestId("doc-body");
    expect(within(body).getByRole("heading", { name: "Tools" })).toBeVisible();
    expect(within(body).getAllByRole("listitem")).toHaveLength(2);
    expect(within(body).getByRole("table")).toBeInTheDocument();
    expect(body.querySelector("pre code")).toHaveTextContent("const x = 1");
  });

  test("[Markdown 복사]는 프롬프트 없이 본문만 복사하고 알림을 띄운다", async () => {
    const { user } = setup();
    await convert(user, SAW.url);
    await screen.findByTestId("doc-body");
    await user.click(chip("요약해줘"));
    await user.click(screen.getByRole("button", { name: "Markdown 복사" }));

    expect(writeText).toHaveBeenCalledWith(SAW.markdown);
    expect(
      await screen.findByText("Markdown을 클립보드에 복사했습니다.")
    ).toBeInTheDocument();
  });

  test("[.md 다운로드]는 <제목>.md 파일로 본문을 내려받는다", async () => {
    const blobs: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((b) => {
      blobs.push(b as Blob);
      return "blob:mock";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const downloads: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      }
    );
    fetchMock.mockImplementation(async () =>
      jsonResponse({ doc: { ...SAW, title: 'A/B: "C"?' } })
    );
    const { user } = setup();
    await convert(user, SAW.url);
    await screen.findByTestId("doc-body");
    await user.click(screen.getByRole("button", { name: ".md 다운로드" }));

    expect(downloads).toEqual(["AB C.md"]);
    expect(await blobs[0].text()).toBe(SAW.markdown);
  });
});

describe("LLM으로 보내기", () => {
  test("칩은 하나만 선택되고 새 결과를 받으면 '프롬프트 없음'으로 돌아간다", async () => {
    const { user } = setup();
    await convert(user, SAW.url);
    await screen.findByTestId("doc-body");
    const none = chip("프롬프트 없음");
    expect(none).toHaveAttribute("aria-pressed", "true");

    await user.click(chip("요약해줘"));
    await user.click(chip("쉽게 설명해줘"));
    expect(chip("쉽게 설명해줘")).toHaveAttribute("aria-pressed", "true");
    expect(chip("요약해줘")).toHaveAttribute("aria-pressed", "false");
    expect(none).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText(/보낼 내용:/)).toHaveTextContent(
      "보낼 내용: 쉽게 설명해줘 + 본문 Markdown"
    );

    // 선택된 칩을 다시 눌러도 선택이 비지 않는다
    await user.click(chip("쉽게 설명해줘"));
    expect(chip("쉽게 설명해줘")).toHaveAttribute("aria-pressed", "true");

    await convert(user, NO_AUTHOR.url);
    await waitFor(() =>
      expect(chip("프롬프트 없음")).toHaveAttribute("aria-pressed", "true")
    );
    expect(screen.queryByText(/보낼 내용:/)).not.toBeInTheDocument();
  });

  test("'직접 입력'을 고르면 입력 칸이 나타나고 포커스가 옮겨 간다", async () => {
    const { user } = setup();
    await convert(user, SAW.url);
    await screen.findByTestId("doc-body");
    await user.click(chip("직접 입력"));

    const custom = screen.getByRole("textbox", {
      name: "직접 입력한 프롬프트",
    });
    expect(custom).toHaveFocus();
    await user.type(custom, "세 줄로");
    expect(screen.getByText(/보낼 내용:/)).toHaveTextContent(
      "보낼 내용: 세 줄로 + 본문 Markdown"
    );
    await user.click(screen.getByRole("button", { name: /ChatGPT로 열기/ }));
    expect(openMock).toHaveBeenCalledWith(
      "https://chatgpt.com/?q=" + encodeURIComponent(`세 줄로\n\n${SAW.markdown}`),
      "_blank",
      "noopener,noreferrer"
    );
  });

  test("짧은 본문은 프롬프트+빈 줄+본문을 채운 새 대화를 연다", async () => {
    const { user } = setup();
    await convert(user, SAW.url);
    await screen.findByTestId("doc-body");

    await user.click(screen.getByRole("button", { name: /Claude로 열기/ }));
    expect(openMock).toHaveBeenLastCalledWith(
      "https://claude.ai/new?q=" + encodeURIComponent(SAW.markdown),
      "_blank",
      "noopener,noreferrer"
    );

    await user.click(chip("요약해줘"));
    await user.click(screen.getByRole("button", { name: /ChatGPT로 열기/ }));
    expect(openMock).toHaveBeenLastCalledWith(
      "https://chatgpt.com/?q=" +
        encodeURIComponent(`요약해줘\n\n${SAW.markdown}`),
      "_blank",
      "noopener,noreferrer"
    );
    expect(writeText).not.toHaveBeenCalled();
  });

  test("긴 본문은 전체를 클립보드에 담고 붙여넣기 안내 후 새 대화를 연다", async () => {
    const long = { ...SAW, markdown: "가".repeat(5000) };
    fetchMock.mockImplementation(async () => jsonResponse({ doc: long }));
    const { user } = setup();
    await convert(user, SAW.url);
    await screen.findByTestId("doc-body");
    await user.click(chip("한국어로 번역해줘"));
    await user.click(screen.getByRole("button", { name: /Claude로 열기/ }));

    expect(writeText).toHaveBeenCalledWith(
      `한국어로 번역해줘\n\n${long.markdown}`
    );
    const dialog = await screen.findByRole("dialog", {
      name: "본문이 길어 붙여넣기가 필요합니다",
    });
    expect(openMock).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Claude 열기" }));
    expect(openMock).toHaveBeenCalledWith(
      "https://claude.ai/new",
      "_blank",
      "noopener,noreferrer"
    );
  });
});

describe("오류와 지우기", () => {
  test("가져오기 실패는 경고와 [다시 시도]를 보이고, 다시 시도하면 같은 주소로 재요청한다", async () => {
    fetchMock.mockImplementationOnce(async () =>
      jsonResponse({ reason: "fetch_failed" }, 422)
    );
    const { user } = setup();
    await convert(user, "http://localhost");

    expect(
      await screen.findByText("페이지를 가져오지 못했습니다")
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "다시 시도" }));
    await screen.findByRole("heading", { name: SAW.title });
    expect(requestedUrl(1)).toBe("http://localhost/");
  });

  test("API 호출 자체가 실패해도 가져오기 실패로 안내한다", async () => {
    fetchMock.mockImplementationOnce(async () => {
      throw new TypeError("Failed to fetch");
    });
    const { user } = setup();
    await convert(user, SAW.url);
    expect(
      await screen.findByText("페이지를 가져오지 못했습니다")
    ).toBeInTheDocument();
  });

  test("본문이 없으면 '본문을 찾지 못했습니다'를 보인다", async () => {
    fetchMock.mockImplementationOnce(async () =>
      jsonResponse({ reason: "no_content" }, 422)
    );
    const { user } = setup();
    await convert(user, "https://example.com/search");
    expect(await screen.findByText("본문을 찾지 못했습니다")).toBeInTheDocument();
  });

  test("지우기는 입력과 결과를 비우고 빈 상태로 돌아간다", async () => {
    const { user, input } = setup();
    await convert(user, SAW.url);
    await screen.findByTestId("doc-body");

    await user.click(screen.getByRole("button", { name: "지우기" }));
    expect(input).toHaveValue("");
    expect(screen.queryByTestId("doc-body")).not.toBeInTheDocument();
    expect(
      screen.getByText("변환할 페이지 주소를 붙여넣으세요")
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "지우기" })).not.toBeInTheDocument();
  });

  test("변환 중에 지우면 늦게 도착한 결과를 보여 주지 않는다", async () => {
    let resolve!: (r: Response) => void;
    fetchMock.mockImplementation(
      () => new Promise<Response>((r) => (resolve = r))
    );
    const { user } = setup();
    await convert(user, SAW.url);
    await user.click(screen.getByRole("button", { name: "지우기" }));
    await act(async () => resolve(jsonResponse({ doc: SAW })));

    expect(screen.queryByTestId("doc-body")).not.toBeInTheDocument();
    expect(
      screen.getByText("변환할 페이지 주소를 붙여넣으세요")
    ).toBeInTheDocument();
  });
});
