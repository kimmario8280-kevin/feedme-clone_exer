import { Converter } from "@/components/converter";
import { ThemeToggle } from "@/components/theme-toggle";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-7 px-4 pt-3 pb-8">
      <header className="flex items-center justify-between border-b py-2">
        <div className="flex items-center gap-2 text-[15px] font-semibold">
          <span
            aria-hidden="true"
            className="grid size-6 place-items-center rounded-sm bg-primary font-mono text-xs font-semibold text-primary-foreground"
          >
            M↓
          </span>
          Feedme
        </div>
        <ThemeToggle />
      </header>

      <main className="flex flex-col gap-7">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[22px] font-semibold tracking-tight sm:text-[26px]">
            웹 페이지를 Markdown으로
          </h1>
          <p className="text-[15px] text-muted-foreground">
            URL을 붙여넣으면 본문만 깔끔하게 뽑아 LLM에 바로 넘길 수 있게 만들어
            드립니다.
          </p>
        </div>
        <Converter />
      </main>
    </div>
  );
}
