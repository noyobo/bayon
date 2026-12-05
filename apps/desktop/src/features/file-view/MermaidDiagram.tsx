import { themeBase } from '@bayon/design-system';
import { Fragment, useEffect, useState } from 'react';
import { useSettings } from '@/features/settings/store';
import { type MermaidLook, mermaidLookConfig } from './mermaidLook';

type DiagramTheme = 'default' | 'dark';
type DiagramImage = { url: string; alt: string; width?: number };

let nextDiagramId = 0;
let renderQueue = Promise.resolve();

function renderSvg(
  source: string,
  theme: DiagramTheme,
  look: MermaidLook,
  signal: AbortSignal,
): Promise<string> {
  // Mermaid's configuration is shared by every diagram, including those still rendering.
  const result = renderQueue.then(async () => {
    signal.throwIfAborted();
    const { default: mermaid } = await import('mermaid');
    signal.throwIfAborted();
    const { secure, ...appearance } = mermaidLookConfig(look);
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      suppressErrorRendering: true,
      htmlLabels: false,
      fontFamily: 'system-ui, sans-serif',
      theme,
      ...appearance,
      secure: [
        ...(mermaid.mermaidAPI.defaultConfig.secure ?? []),
        'htmlLabels',
        'theme',
        'themeCSS',
        'themeVariables',
        'fontFamily',
        ...secure,
      ],
    });

    const measurement = document.createElement('div');
    measurement.className = 'mermaid-measurement';
    measurement.setAttribute('aria-hidden', 'true');
    document.body.append(measurement);
    try {
      const { svg } = await mermaid.render(
        `markdown-diagram-${++nextDiagramId}`,
        source,
        measurement,
      );
      return svg;
    } finally {
      measurement.remove();
    }
  });
  renderQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

function diagramImage(svg: string): DiagramImage {
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  if (root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg') {
    throw new Error('Mermaid did not return SVG');
  }
  const viewBox = root
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/);
  const width = Number(viewBox?.[2]);
  return {
    url: URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })),
    alt: root.querySelector(':scope > title')?.textContent?.trim() || 'Mermaid diagram',
    width: Number.isFinite(width) && width > 0 ? Math.ceil(width) : undefined,
  };
}

export function MermaidDiagram({ source }: { source: string }) {
  const theme = useSettings((state) => (themeBase(state.theme) === 'light' ? 'default' : 'dark'));
  const look = useSettings((state) => state.mermaidLook);
  return <Diagram key={`${theme}:${look}:${source}`} source={source} theme={theme} look={look} />;
}

function Diagram({
  source,
  theme,
  look,
}: {
  source: string;
  theme: DiagramTheme;
  look: MermaidLook;
}) {
  const [result, setResult] = useState<DiagramImage | 'failed' | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    void renderSvg(source, theme, look, signal)
      .then((svg) => {
        if (signal.aborted) return;
        const image = diagramImage(svg);
        url = image.url;
        setResult(image);
      })
      .catch(() => {
        if (!signal.aborted) setResult('failed');
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, theme, look]);

  return (
    <figure className="mermaid-diagram">
      {result === null ? (
        <p role="status" className="text-muted">
          Rendering Mermaid diagram…
        </p>
      ) : result === 'failed' ? (
        <Fragment>
          <figcaption className="text-muted">Could not render Mermaid diagram.</figcaption>
          <pre>
            <code>{source}</code>
          </pre>
        </Fragment>
      ) : (
        <img src={result.url} alt={result.alt} width={result.width} />
      )}
    </figure>
  );
}
