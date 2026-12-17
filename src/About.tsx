import Footer, { links, social } from './Footer';
import { CONTRIBUTING, PUBLIC_REPO } from './contribute';
import './landing.css';

export default function About() {
  return (
    <div className="landing">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="ln-ticker">
        <a className="ln-brand" href="/" aria-label="Sandbox Wars home">
          <span>Sandbox</span> <b>Wars</b>
        </a>
        <nav className="ln-nav" aria-label="Main navigation">
          <a href="/">Home</a>
          <a href="/arena">Arena</a>
          <a href="/about" aria-current="page">
            About
          </a>
        </nav>
      </header>
      <main id="main" className="ln-about">
        <h1>About</h1>
        <p>
          Sandbox Wars is a totally unserious sandbox provider comparison. I’m just fucking around:
          the facts come from each provider’s public docs, and we don’t run speed tests. The house
          checks required features, calls a draw on matching facts and awards clear feature wins.
          Jev judges the remaining matchups. Each game mode uses a reviewed monthly estimate with
          recurring plan allowances. We exclude trials and signup credits. The house treats
          estimates within 5% as tied. Free tier checks for recurring free usage. See each receipt
          for the plan and calculation. Some features require a different tier. If something’s wrong
          or your favorite sandbox is missing, let me know.
        </p>
        <p>
          Vibes and shit-talk are our deeply scientific opinions. Pick them as priorities and
          higher vibes or less shit-talk wins. As house rules, they require an exact match.
          Jev’s one-liners are just for show.
        </p>
        <p>
          The fighter profiles, the research behind them and the tools for adding a new provider
          live in the public{' '}
          <a href={PUBLIC_REPO} target="_blank" rel="noreferrer">
            pandemicsyn/sandboxwars
          </a>{' '}
          repo.
        </p>
        <ul className="ln-links" aria-label="Links">
          {[
            ['Contribute a fighter', 'pandemicsyn/sandboxwars', CONTRIBUTING],
            ...links,
            ...social,
          ].map(([label, handle, href, note]) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noreferrer">
                <div>
                  <span>{label}</span>
                  {note && <p>{note}</p>}
                </div>
                <strong>
                  {handle} <i aria-hidden="true">↗</i>
                </strong>
              </a>
            </li>
          ))}
        </ul>
      </main>
      <Footer />
    </div>
  );
}
