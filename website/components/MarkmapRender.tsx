import { Transformer } from 'markmap-lib';
import { Markmap, deriveOptions } from 'markmap-view';
import { useEffect, useId, useRef } from 'react';
import './MarkmapRender.css';

export type MarkmapRenderProps = {
  code: string;
};

const transformer = new Transformer();

const defaultOptions = deriveOptions({
  colorFreezeLevel: 2,
  duration: 300,
  maxWidth: 240,
  initialExpandLevel: 2,
});

/**
 * Renders a ```markmap fenced block (wired by rspress-plugin-markmap).
 */
export default function MarkmapRender({ code }: MarkmapRenderProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const mmRef = useRef<Markmap | null>(null);
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !code.trim()) return;

    const { root } = transformer.transform(code);
    const mm = Markmap.create(svg, defaultOptions, root);
    mmRef.current = mm;
    void mm.fit();

    return () => {
      mm.destroy();
      mmRef.current = null;
    };
  }, [code]);

  return (
    <div className="mm-root" data-markmap-id={reactId}>
      <div className="mm-toolbar" role="toolbar" aria-label="Markmap tools">
        <button
          type="button"
          className="mm-btn"
          onClick={() => void mmRef.current?.fit()}
        >
          Fit
        </button>
        <span className="mm-hint">Drag to pan · scroll to zoom · click node to fold</span>
      </div>
      <div className="mm-viewport">
        <svg
          ref={svgRef}
          className="mm-svg"
          role="img"
          aria-label="Markmap diagram"
        />
      </div>
    </div>
  );
}
