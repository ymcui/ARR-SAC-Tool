import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";
import { memo, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function ThreadMeta({ date, link, children }: { date: string; link: string; children: ReactNode }) {
  return (
    <div className="thread-meta">
      <div className="thread-badges">{children}</div>
      <div className="thread-source">
        <span>{date || "Undated"}</span>
        <a
          aria-label="View on OpenReview"
          className="thread-source-link"
          href={link}
          rel="noreferrer"
          target="_blank"
          title="View on OpenReview"
        >
          <ArrowTopRightOnSquareIcon aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}

export const ThreadContent = memo(function ThreadContent({ content }: { content: string }) {
  return (
    <div className="thread-content">
      <ReactMarkdown components={{ img: () => null }} remarkPlugins={[remarkGfm]}>
        {content}
      </ReactMarkdown>
    </div>
  );
});
