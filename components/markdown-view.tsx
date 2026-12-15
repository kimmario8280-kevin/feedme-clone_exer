import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { cn } from "@/lib/utils";

/** Rendered Markdown body. Raw HTML in the source is not rendered. */
export function MarkdownView({
  markdown,
  className,
  ...props
}: React.ComponentProps<"div"> & { markdown: string }) {
  return (
    <div className={cn("markdown-body px-4 py-5 sm:px-5", className)} {...props}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, title, children }) => (
            <a href={href} title={title} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table>{children}</table>
            </div>
          ),
        }}
      >
        {markdown}
      </Markdown>
    </div>
  );
}
