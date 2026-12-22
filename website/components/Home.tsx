import { useLang, withBase } from '@rspress/core/runtime';
import copy from './home.json';
import release from './release.json';

const github = 'https://github.com/noyobo/bayon';

export function Installer() {
  const zh = useLang() === 'zh';
  return (
    <a className="bayon-install" href={release.url}>
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
      </svg>
      {zh ? copy.zh.download : copy.en.download}
    </a>
  );
}

function Branches() {
  return (
    <svg
      className="bayon-branches"
      viewBox="0 0 380 300"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M0 70H95C175 70 140 204 222 204H380M0 204H222M52 204C135 204 106 275 186 275H360" />
      <g fill="var(--rp-c-bg)" strokeWidth="3">
        <circle cx="95" cy="70" r="7" />
        <circle cx="52" cy="204" r="7" />
        <circle cx="222" cy="204" r="7" />
        <circle cx="186" cy="275" r="7" />
      </g>
    </svg>
  );
}

export function Home() {
  const zh = useLang() === 'zh';
  const text = zh ? copy.zh : copy.en;
  const href = (route: string) => withBase(zh ? `/zh${route}` : route);
  return (
    <main className="bayon-home">
      <header className="bayon-hero">
        <Branches />
        <Branches />
        <p className="bayon-kicker">{text.kicker}</p>
        <h1>
          Git{zh ? '，' : ', '}
          <em>{text.title}</em>
        </h1>
        <p className="bayon-lead">{text.intro}</p>
        <div className="bayon-actions">
          <Installer />
          <a href="#features">
            {text.explore} <span aria-hidden="true">→</span>
          </a>
        </div>
        <a className="bayon-platform" href={href('/download.html')}>
          Apple silicon · Intel · {text.platform}
        </a>
      </header>
      <figure className="bayon-preview">
        {(['light', 'dark'] as const).map((mode) => (
          <a
            key={mode}
            className={`bayon-shot-${mode}`}
            href={withBase(`/workspace-${mode}.jpg`)}
            aria-label={text.zoom}
          >
            <img
              width="1309"
              height="818"
              src={withBase(`/workspace-${mode}.jpg`)}
              alt={text.alt}
            />
          </a>
        ))}
        <figcaption>{text.caption}</figcaption>
      </figure>
      <section id="features" className="bayon-tour">
        <h2>{text.features}</h2>
        <ol>
          {text.steps.map(([title, detail], i) => (
            <li key={title}>
              <span aria-hidden="true">0{i + 1}</span>
              <h3>{title}</h3>
              <p>{detail}</p>
            </li>
          ))}
        </ol>
      </section>
      <footer>
        <strong>Bayon</strong>
        <a href={href('/download.html')}>{text.platform}</a>
        <a href={`${github}/releases`}>{text.changes}</a>
        <a href={github}>GitHub ↗</a>
      </footer>
    </main>
  );
}
