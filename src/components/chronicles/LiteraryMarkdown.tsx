import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ReaderAlign } from '../../utils/readerStorage';

interface LiteraryMarkdownProps {
  content: string;
  align?: ReaderAlign;
  dropCap?: boolean;
  className?: string;
}

export function LiteraryMarkdown({
  content,
  align = 'justify',
  dropCap = true,
  className = '',
}: LiteraryMarkdownProps) {
  return (
    <div
      lang="fr"
      className={`chronicle-prose ${
        align === 'justify' ? 'chronicle-justify' : 'chronicle-left'
      } ${dropCap ? 'chronicle-dropcap' : ''} ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          hr: () => (
            <div className="chronicle-scene-break" aria-hidden="true">
              <span>✦</span>
              <span>✦</span>
              <span>✦</span>
            </div>
          ),
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
