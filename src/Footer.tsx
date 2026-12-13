import { CONTRIBUTING } from './contribute';
import './footer.css';

export const links = [
  ['Blog', 'neonronin.sh', 'https://neonronin.sh'],
  [
    'Sandbar SDK',
    'sandbarsdk.dev',
    'https://sandbarsdk.dev',
    'One TypeScript SDK to rule them all.',
  ],
];
export const social = [
  ['GitHub', '@pandemicsyn', 'https://github.com/pandemicsyn'],
  ['X', '@pandemicsyn', 'https://x.com/pandemicsyn'],
];
// Brand marks from Simple Icons (CC0), 24×24 viewBox.
const icons: Record<string, string> = {
  GitHub:
    'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12',
  X: 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z',
};

export default function Footer() {
  return (
    <footer className="ln-footer">
      <div className="ln-footer-grid">
        <div>
          <a className="ln-brand" href="/">
            <span>Sandbox</span> <b>Wars</b>
          </a>
          <p>A totally unserious sandbox provider comparison.</p>
          <p>Provider facts come from each provider’s public docs.</p>
        </div>
        <div>
          <h2>Credits</h2>
          <p className="ln-made">
            Made by pandemicsyn
            {social.map(([label, , href]) => (
              <a
                key={href}
                className="ln-icon"
                href={href}
                target="_blank"
                rel="noreferrer"
                aria-label={`pandemicsyn on ${label}`}
                title={label}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={icons[label]} />
                </svg>
              </a>
            ))}
          </p>
          <p>
            Fights judged by Jev from{' '}
            <a href="https://typesafe.ai" target="_blank" rel="noreferrer">
              TypeSafe
            </a>
            .
          </p>
        </div>
        <nav aria-label="Footer">
          <h2>Links</h2>
          <a href="/about">About</a>
          <a href={CONTRIBUTING} target="_blank" rel="noreferrer">
            Contribute <span aria-hidden="true">↗</span>
          </a>
          {links.map(([label, , href]) => (
            <a key={href} href={href} target="_blank" rel="noreferrer">
              {label} <span aria-hidden="true">↗</span>
            </a>
          ))}
        </nav>
      </div>
      <p className="ln-fineprint">
        Not affiliated with or endorsed by any sandbox provider. Product names belong to their
        owners; the fighters are unofficial characters, not provider mascots. © 2026 pandemicsyn.
      </p>
    </footer>
  );
}
