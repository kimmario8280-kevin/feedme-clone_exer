"use client";

import { useRef, useState } from "react";
import {
  AlertCircleIcon,
  ArrowUpRightIcon,
  CopyIcon,
  DownloadIcon,
  FileXIcon,
  Link2Icon,
  Loader2Icon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { MarkdownView } from "@/components/markdown-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ConvertedDoc, ConvertFailure } from "@/lib/convert";
import {
  buildLlmUrl,
  buildSendText,
  newChatUrl,
  toMarkdownFilename,
  type Llm,
} from "@/lib/send";
import { normalizeUrl } from "@/lib/url";

type View =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "failed"; reason: ConvertFailure }
  | { status: "done"; doc: ConvertedDoc; seq: number };

const PRESETS = [
  { value: "none", label: "프롬프트 없음", prompt: "" },
  { value: "summarize", label: "요약해줘", prompt: "요약해줘" },
  { value: "translate", label: "한국어로 번역해줘", prompt: "한국어로 번역해줘" },
  { value: "explain", label: "쉽게 설명해줘", prompt: "쉽게 설명해줘" },
  { value: "custom", label: "직접 입력", prompt: "" },
] as const;

type PresetValue = (typeof PRESETS)[number]["value"];

const OPEN_FEATURES = "noopener,noreferrer";

function openInNewTab(url: string) {
  window.open(url, "_blank", OPEN_FEATURES);
}

function formatPublished(published: string): string {
  const m = published.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일` : published;
}

export function Converter() {
  const [input, setInput] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [view, setView] = useState<View>({ status: "idle" });
  const lastUrl = useRef("");
  const seq = useRef(0);
  const request = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function convert(url: string) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    lastUrl.current = url;
    setView({ status: "loading" });

    let next: View;
    try {
      const res = await fetch("/api/convert", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
        signal: controller.signal,
      });
      const data = await res.json();
      next = res.ok
        ? { status: "done", doc: data.doc, seq: ++seq.current }
        : {
            status: "failed",
            reason: data.reason === "no_content" ? "no_content" : "fetch_failed",
          };
    } catch {
      next = { status: "failed", reason: "fetch_failed" };
    }
    if (request.current !== controller || controller.signal.aborted) return;
    request.current = null;
    setView(next);
  }

  function submit(value: string) {
    const url = normalizeUrl(value);
    setInvalid(!url);
    if (!url) return;
    setInput(url);
    void convert(url);
  }

  function clear() {
    request.current?.abort();
    request.current = null;
    setInput("");
    setInvalid(false);
    setView({ status: "idle" });
    inputRef.current?.focus();
  }

  const busy = view.status === "loading";

  return (
    <div className="flex flex-col gap-7">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
        }}
      >
        <Field data-invalid={invalid || undefined}>
          <div className="flex flex-col gap-2 sm:flex-row">
            <InputGroup className="flex-1">
              <InputGroupInput
                ref={inputRef}
                type="url"
                inputMode="url"
                autoComplete="off"
                placeholder="https://example.com/article"
                aria-label="웹 페이지 URL"
                aria-invalid={invalid}
                disabled={busy}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setInvalid(false);
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text").trim();
                  // Read the value once the paste has landed in the field, and
                  // convert only when the pasted text became the whole value.
                  setTimeout(() => {
                    const value = inputRef.current?.value.trim() ?? "";
                    if (value === pasted && normalizeUrl(value)) submit(value);
                  }, 0);
                }}
              />
              {input && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="지우기"
                    title="지우기"
                    onClick={clear}
                  >
                    <XIcon />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
            <Button type="submit" disabled={busy}>
              {busy && (
                <Loader2Icon data-icon="inline-start" className="animate-spin" />
              )}
              {busy ? "변환 중…" : "변환"}
            </Button>
          </div>
          {invalid && (
            <FieldError>
              http:// 또는 https://로 시작하는 웹 페이지 주소를 입력하세요.
            </FieldError>
          )}
        </Field>
      </form>

      {view.status === "idle" && (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Link2Icon />
            </EmptyMedia>
            <EmptyTitle>변환할 페이지 주소를 붙여넣으세요</EmptyTitle>
            <EmptyDescription>
              블로그 글, 뉴스 기사, 문서 페이지처럼 본문이 있는 페이지에서 가장
              잘 동작합니다.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}

      {busy && <LoadingCard />}

      {view.status === "failed" && view.reason === "fetch_failed" && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>페이지를 가져오지 못했습니다</AlertTitle>
          <AlertDescription>
            <p>
              주소가 맞는지 확인해 주세요. 로그인이 필요하거나 외부 접근을 막은
              페이지는 변환할 수 없습니다.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => void convert(lastUrl.current)}
            >
              다시 시도
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {view.status === "failed" && view.reason === "no_content" && (
        <Alert variant="destructive">
          <FileXIcon />
          <AlertTitle>본문을 찾지 못했습니다</AlertTitle>
          <AlertDescription>
            페이지는 열렸지만 추출할 글이 없습니다. 검색 결과나 앱 화면처럼
            본문이 없는 페이지일 수 있습니다.
          </AlertDescription>
        </Alert>
      )}

      {view.status === "done" && (
        // key resets the prompt choice for every new result.
        <ResultCard key={view.seq} doc={view.doc} />
      )}
    </div>
  );
}

function LoadingCard() {
  return (
    <Card aria-busy="true" aria-label="변환 중" className="gap-0 py-0">
      <div className="flex flex-col gap-2 border-b p-5">
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-4 w-2/5" />
      </div>
      <div className="flex flex-col gap-2.5 p-5">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-[94%]" />
        <Skeleton className="h-4 w-[97%]" />
        <Skeleton className="h-4 w-3/5" />
      </div>
    </Card>
  );
}

function DocMeta({ doc }: { doc: ConvertedDoc }) {
  const host = new URL(doc.url).hostname;
  const items = [
    doc.author && <span key="author">{doc.author}</span>,
    doc.published && <span key="published">{formatPublished(doc.published)}</span>,
    <a
      key="host"
      href={doc.url}
      target="_blank"
      rel="noopener noreferrer"
      title={doc.url}
      className="underline underline-offset-3"
    >
      {host} ↗
    </a>,
  ].filter(Boolean);

  return (
    <div
      data-testid="doc-meta"
      className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted-foreground"
    >
      {items.flatMap((item, i) =>
        i === 0
          ? [item]
          : [
              <span key={`dot-${i}`} aria-hidden="true" className="opacity-50">
                ·
              </span>,
              item,
            ]
      )}
    </div>
  );
}

function ResultCard({ doc }: { doc: ConvertedDoc }) {
  const [preset, setPreset] = useState<PresetValue>("none");
  const [custom, setCustom] = useState("");
  const [pasteFor, setPasteFor] = useState<Llm | null>(null);

  const prompt =
    preset === "custom"
      ? custom.trim()
      : PRESETS.find((p) => p.value === preset)!.prompt;

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(doc.markdown);
      toast.success("Markdown을 클립보드에 복사했습니다.");
    } catch {
      toast.error("클립보드에 복사하지 못했습니다.");
    }
  }

  function download() {
    const blob = new Blob([doc.markdown], {
      type: "text/markdown;charset=utf-8",
    });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = toMarkdownFilename(doc.title);
    a.click();
    URL.revokeObjectURL(href);
  }

  async function sendTo(llm: Llm) {
    const text = buildSendText(prompt, doc.markdown);
    const url = buildLlmUrl(llm, text);
    if (url) {
      openInNewTab(url);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setPasteFor(llm);
    } catch {
      toast.error("클립보드에 복사하지 못했습니다.");
    }
  }

  return (
    <Card className="@container gap-0 overflow-visible py-0">
      <header className="flex flex-col gap-1.5 border-b px-4 pt-5 pb-4 sm:px-5">
        <h2 className="text-xl leading-snug font-semibold tracking-tight">
          {doc.title}
        </h2>
        <DocMeta doc={doc} />
      </header>

      <div className="flex flex-wrap gap-2 border-b bg-muted/50 px-4 py-3.5 sm:px-5">
        <Button variant="outline" size="sm" onClick={copyMarkdown}>
          <CopyIcon data-icon="inline-start" />
          Markdown 복사
        </Button>
        <Button variant="outline" size="sm" onClick={download}>
          <DownloadIcon data-icon="inline-start" />
          .md 다운로드
        </Button>
      </div>

      <MarkdownView data-testid="doc-body" markdown={doc.markdown} />

      <section
        aria-label="LLM으로 보내기"
        className="sticky bottom-0 z-10 flex flex-col gap-2 rounded-b-xl border-t bg-card/90 px-4 py-2.5 shadow-[0_-6px_20px_rgb(0_0_0/0.06)] backdrop-blur-md"
      >
        {preset === "custom" && (
          <Input
            autoFocus
            aria-label="직접 입력한 프롬프트"
            placeholder="예: 핵심 주장 3가지와 반론을 정리해줘"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          />
        )}
        {prompt && (
          <p className="text-xs text-muted-foreground">
            보낼 내용:{" "}
            <code className="rounded bg-muted px-1.5 py-px font-mono text-foreground">
              {prompt}
            </code>{" "}
            + 본문 Markdown
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            aria-label="프롬프트"
            value={[preset]}
            onValueChange={(value) => {
              const next = value[0] as PresetValue | undefined;
              if (!next) return; // keep exactly one chip selected
              setPreset(next);
              if (next === "custom") setCustom("");
            }}
            className="flex-auto flex-wrap p-px @max-[620px]:basis-full @max-[620px]:flex-nowrap @max-[620px]:overflow-x-auto @max-[620px]:[scrollbar-width:none]"
          >
            {PRESETS.map((p) => (
              <ToggleGroupItem
                key={p.value}
                value={p.value}
                variant="outline"
                size="sm"
                className="rounded-full px-3 text-[13px] font-normal aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              >
                {p.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="ml-auto flex gap-2 @max-[620px]:w-full @max-[620px]:*:flex-1">
            <Button onClick={() => void sendTo("ChatGPT")}>
              ChatGPT로 열기
              <ArrowUpRightIcon data-icon="inline-end" />
            </Button>
            <Button onClick={() => void sendTo("Claude")}>
              Claude로 열기
              <ArrowUpRightIcon data-icon="inline-end" />
            </Button>
          </div>
        </div>
      </section>

      <Dialog
        open={pasteFor !== null}
        onOpenChange={(open) => !open && setPasteFor(null)}
      >
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>본문이 길어 붙여넣기가 필요합니다</DialogTitle>
            <DialogDescription>
              이 글은 너무 길어서 <b>{pasteFor}</b> 입력창에 자동으로 채울 수
              없습니다. 대신 프롬프트와 본문 전체를 클립보드에 복사해
              두었습니다.
            </DialogDescription>
          </DialogHeader>
          <ol className="flex list-decimal flex-col gap-1 pl-5">
            <li>아래 버튼으로 {pasteFor} 새 대화를 엽니다.</li>
            <li>
              입력창에 <Kbd>Ctrl</Kbd> + <Kbd>V</Kbd>로 붙여넣고 보냅니다.
            </li>
          </ol>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPasteFor(null)}>
              취소
            </Button>
            <Button
              autoFocus
              onClick={() => {
                if (pasteFor) openInNewTab(newChatUrl(pasteFor));
                setPasteFor(null);
              }}
            >
              {pasteFor} 열기
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
