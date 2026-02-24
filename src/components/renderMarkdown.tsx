// src/components/renderMarkdown.tsx
const renderMarkdownText = (text: string) => {
  if (!text) return null;

  // Split by bold (**text**) and italic (*text*)
  const parts = text.split(/(\*\*.*?\*\*|\*.*?\*)/g);

  return (
    <>
      {parts.map((part, index) => {
        // Bold text
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={index} className="font-bold text-foreground">
              {part.slice(2, -2)}
            </strong>
          );
        }
        // Italic text
        if (part.startsWith('*') && part.endsWith('*')) {
          return (
            <em key={index} className="italic">
              {part.slice(1, -1)}
            </em>
          );
        }
        // Regular text
        return <span key={index}>{part}</span>;
      })}
    </>
  );
};

export default renderMarkdownText;