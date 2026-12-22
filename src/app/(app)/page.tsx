import { ClipboardView } from "@/components/clipboard-view";
import { isMegapromptEnabled } from "@/lib/megaprompt/openai";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      {/* The page had no h1 at all. Item titles render as h2, so this is what keeps
          the heading hierarchy from starting at level 2. */}
      <h1 className="sr-only">Zwischenablage</h1>
      <ClipboardView megapromptEnabled={isMegapromptEnabled()} />
    </div>
  );
}
