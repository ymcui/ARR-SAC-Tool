import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export const ThreadContent = memo(function ThreadContent({ content }: { content: string }) {
  return (
    <div className="thread-content">
      <ReactMarkdown components={{ img: () => null }} remarkPlugins={[remarkGfm]}>
        {content}
      </ReactMarkdown>
    </div>
  );
});
