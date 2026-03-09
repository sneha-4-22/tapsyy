const renderInline = (text: string) => {
  const parts = text.split(/(\*\*.*?\*\*|\*.*?\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**'))
      return <strong key={i} className="font-bold text-foreground">{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*'))
      return <em key={i} className="italic">{part.slice(1, -1)}</em>;
    return <span key={i}>{part}</span>;
  });
};

// Detects if a line is a list item and returns its number/bullet and content
const parseListItem = (line: string): { num: string; content: string } | null => {
  // Numbered: "1. text"
  const numbered = line.match(/^(\d+)[.)]\s+(.+)$/);
  if (numbered) return { num: numbered[1], content: numbered[2] };

  // Bullet with dash or dot: "- text" or "• text"
  const bullet = line.match(/^[-•]\s+(.+)$/);
  if (bullet) return { num: '•', content: bullet[1] };

  // Emoji-prefixed line: starts with an emoji character
  // Matches lines where first char(s) are emoji (unicode range)
  const emojiMatch = line.match(/^(\p{Emoji_Presentation}|\p{Extended_Pictographic})\s*(.+)$/u);
  if (emojiMatch) return { num: emojiMatch[1], content: emojiMatch[2] };

  return null;
};

const renderMarkdownText = (text: string) => {
  if (!text) return null;

  const lines = text.split('\n').filter(l => l.trim() !== '');

  // Segment lines into runs: list items vs plain text
  type Segment =
    | { type: 'list'; items: { num: string; content: string }[] }
    | { type: 'text'; lines: string[] };

  const segments: Segment[] = [];
  let currentSegment: Segment | null = null;

  for (const line of lines) {
    const listItem = parseListItem(line);

    if (listItem) {
      if (currentSegment?.type === 'list') {
        currentSegment.items.push(listItem);
      } else {
        currentSegment = { type: 'list', items: [listItem] };
        segments.push(currentSegment);
      }
    } else {
      if (currentSegment?.type === 'text') {
        currentSegment.lines.push(line);
      } else {
        currentSegment = { type: 'text', lines: [line] };
        segments.push(currentSegment);
      }
    }
  }

  // If only plain text with no lists, return inline
  if (segments.length === 1 && segments[0].type === 'text') {
    return <>{renderInline(text)}</>;
  }

  return (
    <div className="w-full text-left space-y-3">
      {segments.map((seg, si) => {
        if (seg.type === 'text') {
          return (
            <p key={si} className="text-sm text-muted-foreground leading-relaxed text-center">
              {renderInline(seg.lines.join(' '))}
            </p>
          );
        }

        // List segment
        return (
          <div key={si} className="space-y-2">
            {seg.items.map(({ num, content }, i) => {
              // Split "Bold title — description" if em-dash present
              const dashIdx = content.indexOf(' — ');
              const title = dashIdx !== -1 ? content.slice(0, dashIdx) : null;
              const desc = dashIdx !== -1 ? content.slice(dashIdx + 3) : content;

              const isNumbered = /^\d+$/.test(num);
              const isEmoji = !/^[\d•]$/.test(num) && num !== '•';

              return (
                <div
                  key={i}
                  className="flex items-start gap-3 px-4 py-3 rounded-2xl border"
                  style={{ background: "var(--muted)", borderColor: "var(--border)" }}
                >
                  {/* Badge */}
                  <span
                    className="shrink-0 flex items-center justify-center text-sm font-bold"
                    style={
                      isEmoji
                        ? {
                            width: "28px",
                            height: "28px",
                            fontSize: "18px",
                            lineHeight: 1,
                          }
                        : isNumbered
                        ? {
                            width: "28px",
                            height: "28px",
                            borderRadius: "8px",
                            fontSize: "12px",
                            background:
                              "color-mix(in srgb, var(--primary) 15%, transparent)",
                            color: "var(--primary)",
                          }
                        : {
                            width: "28px",
                            height: "28px",
                            borderRadius: "8px",
                            fontSize: "16px",
                            background:
                              "color-mix(in srgb, var(--primary) 10%, transparent)",
                            color: "var(--primary)",
                          }
                    }
                  >
                    {num}
                  </span>

                  {/* Content */}
                  <p className="text-sm leading-snug flex-1" style={{ color: "var(--fg)" }}>
                    {title ? (
                      <>
                        <strong className="font-bold">{renderInline(title)}</strong>
                        {" — "}
                        {renderInline(desc)}
                      </>
                    ) : (
                      renderInline(desc)
                    )}
                  </p>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

export default renderMarkdownText;