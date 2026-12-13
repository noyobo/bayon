import { Button, Hint, PaneEmpty, PaneHeader, Spinner, ToggleButton } from '@bayon/design-system';
import { Eye, FileCode, RefreshCw } from 'lucide-react';
import { isValidElement, type ReactNode, useEffect, useRef, useState } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { PathTip } from '@/components/FilePathLabel';
import { ipc, isTauri, openExternal } from '@/core/ipc';
import { PaneCloseButton } from '@/features/diff/DiffViewChrome';
import { useRepo } from '@/features/repository/store';
import { useUi } from '@/features/ui/store';
import { highlightBlock } from '@/shared/highlight';
import { copyToClipboard } from '@/shared/opFeedback';
import { DeletedMark } from './DeletedMark';
import { FileViewModeToggle } from './FileViewModeToggle';
import { fileViewSessionKey } from './fileViewContext';
import { MermaidDiagram } from './MermaidDiagram';
import { headingSlug, markdownAssetUrl, markdownLink } from './markdownLinks';
import {
  type PreviewReaders,
  type PreviewText,
  previewReadRev,
  readPreviewText,
} from './previewRev';
import { useViewScrollPosition } from './useViewScrollPosition';
import './markdown.css';

/**
 * Rendered preview of a Markdown file.
 *
 * The document is read through the same command the diff uses, so any revision
 * can be previewed, and it is rendered with react-markdown: raw HTML in the
 * source is dropped, not executed, because a repository file is untrusted input.
 * Typography comes from `markdown.css`. Custom renderers handle external links,
 * sibling images, code highlighting, and Mermaid diagrams.
 *
 * This is one kind of the file dock, so closing it returns to the diff of the
 * same file rather than emptying the dock.
 */
export function MarkdownPreview({ repoPath, file }: { repoPath: string; file: string }) {
  const closeFilePreview = useUi((state) => state.closeFilePreview);
  const target = useUi((state) => state.fileView?.target ?? null);
  const oid = target?.oid;
  const headOid = useRepo((state) => (state.repo?.path === repoPath ? state.repo.headOid : null));
  // The working copy can change under an open preview (an outside edit, a stage).
  // A commit or a range cannot, so only the worktree read follows the status.
  const statusVersion = useRepo((state) =>
    state.repo?.path === repoPath ? state.statusVersion : 0,
  );
  const refreshKey = target && !previewReadRev(target) ? statusVersion : 0;
  // The subject the pane is showing. A refresh of the same subject keeps the
  // document on screen; a new subject clears it so the previous file's text can
  // never appear under the next file's header.
  const subject = `${repoPath}\u0000${file}\u0000${target?.oid ?? ''}\u0000${target?.toOid ?? ''}\u0000${target?.staged ?? ''}`;
  const subjectRef = useRef(subject);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletedRev, setDeletedRev] = useState<string | null>(null);
  const [reason, setReason] = useState<PreviewText['reason']>(null);
  const [source, setSource] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let disposed = false;
    if (subjectRef.current !== subject) {
      subjectRef.current = subject;
      setText(null);
    }
    setLoading(true);
    setError(null);
    setDeletedRev(null);
    setReason(null);
    if (!target) {
      setText(null);
      setLoading(false);
      return;
    }
    const readers: PreviewReaders = {
      fileText: (rev, staged) => ipc.diffFileText(repoPath, file, rev, staged),
      fileState: (rev, staged) => ipc.fileState(repoPath, file, rev, staged),
      firstParent: async (rev) => {
        const info = await ipc.commitInfo(repoPath, rev);
        return info.parents[0] ?? null;
      },
    };
    void readPreviewText(readers, target, headOid)
      .then(async (next) => {
        if (disposed) return;
        // Sibling images load over the HTML preview protocol, which resolves a
        // path against the document's directory and refuses to leave the
        // repository. A deleted document points it at the last version, so its
        // images come from the same revision as the text.
        if (isTauri()) {
          await ipc.htmlPreviewSetTarget(repoPath, file, next.deletedRev).catch(() => {});
        }
        if (disposed) return;
        setText(next.text);
        setDeletedRev(next.deletedRev);
        setReason(next.reason);
        setLoading(false);
      })
      .catch((failure) => {
        if (disposed) return;
        setError((failure as { message?: string }).message ?? String(failure));
        setLoading(false);
      });
    return () => {
      disposed = true;
      if (isTauri()) void ipc.htmlPreviewClearTarget();
    };
  }, [repoPath, file, target, headOid, refreshKey, reload, subject]);

  const dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
  const components: Components = {
    h1: ({ children }) => <Heading level={1}>{children}</Heading>,
    h2: ({ children }) => <Heading level={2}>{children}</Heading>,
    h3: ({ children }) => <Heading level={3}>{children}</Heading>,
    h4: ({ children }) => <Heading level={4}>{children}</Heading>,
    h5: ({ children }) => <Heading level={5}>{children}</Heading>,
    h6: ({ children }) => <Heading level={6}>{children}</Heading>,
    a: ({ href, children }) => (
      <a
        href={href}
        onClick={(event) => {
          event.preventDefault();
          void openLink(href, dir, repoPath);
        }}
      >
        {children}
      </a>
    ),
    img: ({ src, alt }) => {
      const link = markdownLink(src, dir);
      const url =
        link.kind === 'web'
          ? link.url
          : link.kind === 'asset' && isTauri()
            ? markdownAssetUrl(link.path)
            : (src ?? '');
      return <img src={url} alt={alt ?? ''} />;
    },
    pre: ({ node, children, ...props }) => {
      const code = node?.children[0];
      if (code?.type === 'element' && code.tagName === 'code') {
        const classes = code.properties.className;
        const text = code.children[0];
        if (
          Array.isArray(classes) &&
          classes.includes('language-mermaid') &&
          text?.type === 'text'
        ) {
          return <MermaidDiagram source={text.value.replace(/\n$/, '')} />;
        }
      }
      return <pre {...props}>{children}</pre>;
    },
    code: ({ className, children }) => {
      const language = /language-([\w-]+)/.exec(className ?? '')?.[1];
      if (!language) return <code className={className}>{children}</code>;
      return (
        <code
          className={className}
          dangerouslySetInnerHTML={{
            __html: highlightBlock(String(children ?? '').replace(/\n$/, ''), language),
          }}
        />
      );
    },
  };

  const empty = emptyCopy(reason, !previewReadRev(target));
  // Reading position is session state like Blame and File history: stepping to
  // another file and back returns you to the line you were on.
  useViewScrollPosition(
    fileViewSessionKey(repoPath, 'preview', target ?? { path: file }, 'code'),
    scrollRef,
    !error && text != null && text.trim() !== '',
  );

  return (
    <section className="flex h-full min-h-0 flex-col bg-transparent" aria-label="Markdown preview">
      <PaneHeader>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <FileCode className="size-3.5 shrink-0 text-muted" aria-hidden />
          <PathTip path={file} side="left" triggerClassName="min-w-0">
            <span className="truncate text-xs font-medium">{file}</span>
          </PathTip>
          {deletedRev ? <DeletedMark /> : null}
          <span className="shrink-0 text-xs text-muted">Markdown preview</span>
        </span>
        <FileViewModeToggle path={file} kind="preview" oid={oid} />
        <div role="group" aria-label="Rendered or source" className="flex shrink-0 items-center">
          <Hint label="Rendered">
            <ToggleButton
              size="icon-sm"
              aria-label="Rendered"
              pressed={!source}
              onClick={() => setSource(false)}
            >
              <Eye className="size-3.5" />
            </ToggleButton>
          </Hint>
          <Hint label="Source">
            <ToggleButton
              size="icon-sm"
              aria-label="Source"
              pressed={source}
              onClick={() => setSource(true)}
            >
              <FileCode className="size-3.5" />
            </ToggleButton>
          </Hint>
        </div>
        <Hint label="Reload file">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Reload file"
            onClick={() => setReload((value) => value + 1)}
          >
            <RefreshCw className="size-3.5" />
          </Button>
        </Hint>
        <PaneCloseButton onClose={closeFilePreview} label="Close preview" />
      </PaneHeader>

      {/* A refresh of the same subject keeps the document painted; only a
          subject with nothing read yet shows the wait. */}
      {loading && text == null ? (
        <div
          className="flex flex-1 flex-col items-center justify-center gap-2"
          role="status"
          aria-live="polite"
        >
          <Spinner className="size-5 text-primary" />
          <p className="text-sm text-muted">Loading {file}…</p>
        </div>
      ) : error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6">
          <p className="text-sm font-medium text-foreground">Could not read {file}</p>
          <pre className="w-full max-w-lg select-text whitespace-pre-wrap font-mono text-xs text-muted [overflow-wrap:anywhere]">
            {error}
          </pre>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void copyToClipboard(error, 'Copied')}
          >
            Copy error
          </Button>
        </div>
      ) : text == null ? (
        <PaneEmpty icon={<FileCode />} title={empty.title} description={empty.description} />
      ) : text.trim() === '' ? (
        <PaneEmpty
          icon={<FileCode />}
          title="Empty document"
          description="This file has no content to render."
        />
      ) : (
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto bg-surface px-6 py-8">
          <div className="mx-auto w-full max-w-3xl">
            {source ? (
              <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-foreground [overflow-wrap:anywhere]">
                {text}
              </pre>
            ) : (
              <article className="md-preview text-sm">
                <Markdown remarkPlugins={[remarkGfm]} components={components}>
                  {text}
                </Markdown>
              </article>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** Why a document has nothing to render, in the words the pane shows. */
function emptyCopy(reason: PreviewText['reason'], workingCopy: boolean) {
  if (reason === 'too_large')
    return {
      title: 'Too large to render',
      description: 'This file is larger than the preview can read.',
    };
  if (reason === 'binary')
    return { title: 'Binary file', description: 'Only text files can be rendered.' };
  if (reason === 'missing')
    return workingCopy
      ? {
          title: 'Not in the working copy',
          description: 'This file is gone. Its last version is in File history.',
        }
      : {
          title: 'Not at this revision',
          description: 'This file does not exist at the revision on screen.',
        };
  return {
    title: 'No text to render',
    description: 'This file has no readable content at this revision.',
  };
}

/** A heading carries an id, so a link to `#installing` scrolls to it. */
function Heading({ level, children }: { level: 1 | 2 | 3 | 4 | 5 | 6; children?: ReactNode }) {
  const Tag = `h${level}` as const;
  return <Tag id={headingSlug(plainText(children))}>{children}</Tag>;
}

/** Text of rendered children: `## Run \`bun test\`` is "Run bun test". */
function plainText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(plainText).join('');
  if (isValidElement(node)) return plainText((node.props as { children?: ReactNode }).children);
  return '';
}

/** Open a Markdown link: a URL in the system browser, a heading in place. */
async function openLink(href: string | undefined, dir: string, repoPath: string): Promise<void> {
  const link = markdownLink(href, dir);
  if (link.kind === 'web') {
    await openExternal(link.url);
    return;
  }
  if (link.kind === 'anchor') {
    document.getElementById(link.id)?.scrollIntoView({ block: 'start' });
    return;
  }
  if (link.kind === 'asset') {
    await ipc.openPath(`${repoPath}/${link.path}`);
  }
}
