import { Fragment, type ReactNode } from "react";

/**
 * The small Markdown subset staff use for the Terms & Conditions: ## and ### headings, "- " lists, **bold** and
 * paragraphs. Rendered as React elements (never as HTML), so nothing typed in the dashboard can inject markup.
 */
function inline(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i} className="text-white font-semibold">{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>);
}

export function Markdown({ source }: { source: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) { blocks.push(<p key={blocks.length}>{inline(para.join(" "))}</p>); para = []; }
    if (list.length) { blocks.push(<ul key={blocks.length} className="list-disc pl-5 space-y-1.5">{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>); list = []; }
  };
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const h = line.match(/^(#{2,3})\s+(.*)$/);
    if (h) {
      flush();
      blocks.push(h[1] === "##"
        ? <h2 key={blocks.length} className="h-serif text-2xl md:text-3xl text-white pt-6">{h[2]}</h2>
        : <h3 key={blocks.length} className="text-white font-semibold text-[16px] pt-3">{h[2]}</h3>);
      continue;
    }
    if (/^[-*]\s+/.test(line)) { if (para.length) flush(); list.push(line.replace(/^[-*]\s+/, "")); continue; }
    if (list.length) flush();
    para.push(line);
  }
  flush();
  return <div className="text-muted text-[15.5px] leading-relaxed space-y-4">{blocks}</div>;
}
