"use client";

import { useState, memo } from "react";
import ReactMarkdown from "react-markdown";
import { Code, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";

interface MarkdownContentProps {
  content: string;
}

const MARKDOWN_INDICATORS = /^#{1,6}\s|^\*\*|^- |\*\*|`{1,3}|^\d+\.\s|^\[.+\]\(.+\)|^>\s/m;

function hasMarkdown(text: string): boolean {
  return MARKDOWN_INDICATORS.test(text);
}

export const MarkdownContent = memo(function MarkdownContent({ content }: MarkdownContentProps) {
  const isMarkdown = hasMarkdown(content);
  const [showRaw, setShowRaw] = useState(!isMarkdown);

  if (showRaw || !isMarkdown) {
    return (
      <div className="relative">
        <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed">
          {content}
        </pre>
        {isMarkdown && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-0 top-0 h-6 w-6 opacity-50 hover:opacity-100"
            onClick={() => setShowRaw(false)}
            title="Vorschau anzeigen"
          >
            <Eye className="h-3 w-3" />
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="prose prose-sm dark:prose-invert max-w-none break-words">
        <ReactMarkdown
          components={{
            // Prevent external image loading (security)
            img: () => null,
            // Open links in new tab
            a: ({ children, href, ...props }) => (
              <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
                {children}
              </a>
            ),
          }}
        >
          {content}
        </ReactMarkdown>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="absolute right-0 top-0 h-6 w-6 opacity-50 hover:opacity-100"
        onClick={() => setShowRaw(true)}
        title="Quelltext anzeigen"
      >
        <Code className="h-3 w-3" />
      </Button>
    </div>
  );
});
