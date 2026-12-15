import { Button, Link, Tooltip, TooltipTrigger } from 'react-aria-components';
import type { ReactElement } from 'react';
import type { Halaman, Kepadatan, Tema } from '../hooks/usePreferensi';
import { Icon } from './Icon';

function Tip({ label, children }: { label: string; children: ReactElement }) {
  return (
    <TooltipTrigger delay={300} closeDelay={0}>
      {children}
      <Tooltip className="tooltip" placement="right" offset={8}>
        {label}
      </Tooltip>
    </TooltipTrigger>
  );
}

export function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M14 0H64V50A14 14 0 0 1 50 64H0V14A14 14 0 0 1 14 0Z" fill="currentColor" />
      <ellipse cx="17" cy="38" rx="8" ry="4.5" fill="var(--surface)" opacity="0.55" />
      <ellipse cx="33" cy="30" rx="9" ry="5" fill="var(--surface)" opacity="0.8" />
      <ellipse cx="49" cy="23" rx="7" ry="4.5" fill="var(--surface)" />
    </svg>
  );
}

export function Rail({
  halaman,
  tema,
  kepadatan,
  onTema,
  onKepadatan,
  onPalet,
}: {
  halaman: Halaman;
  tema: Tema;
  kepadatan: Kepadatan;
  onTema: () => void;
  onKepadatan: () => void;
  onPalet: () => void;
}) {
  return (
    <aside className="rail">
      <a className="rail-logo" href="#/" aria-label="Data Indonesia lewat MCP, ke Konsol">
        <Logo />
      </a>
      <nav aria-label="Halaman">
        <Tip label="Konsol">
          <Link
            href="#/"
            className="rail-btn"
            aria-label="Konsol"
            aria-current={halaman === 'konsol' ? 'page' : undefined}
          >
            <Icon name="konsol" size={18} />
          </Link>
        </Tip>
        <Tip label="Daftar tool">
          <Link
            href="#/tool"
            className="rail-btn"
            aria-label="Daftar tool"
            aria-current={halaman === 'tool' ? 'page' : undefined}
          >
            <Icon name="tool" size={18} />
          </Link>
        </Tip>
        <Tip label="Data lokal dan cari langsung">
          <Link
            href="#/data"
            className="rail-btn"
            aria-label="Data"
            aria-current={halaman === 'data' ? 'page' : undefined}
          >
            <Icon name="data" size={18} />
          </Link>
        </Tip>
      </nav>
      <div className="rail-end">
        <Tip label="Palet perintah (Ctrl K)">
          <Button className="rail-btn" aria-label="Buka palet perintah" onPress={onPalet}>
            <Icon name="command" size={18} />
          </Button>
        </Tip>
        <Tip label={kepadatan === 'compact' ? 'Baris lega' : 'Baris rapat'}>
          <Button
            className="rail-btn"
            aria-label={kepadatan === 'compact' ? 'Pakai baris lega' : 'Pakai baris rapat'}
            onPress={onKepadatan}
          >
            <Icon name={kepadatan === 'compact' ? 'lega' : 'rapat'} size={18} />
          </Button>
        </Tip>
        <Tip label={tema === 'dark' ? 'Tema terang' : 'Tema gelap'}>
          <Button
            className="rail-btn"
            aria-label={tema === 'dark' ? 'Pakai tema terang' : 'Pakai tema gelap'}
            onPress={onTema}
          >
            <Icon name={tema === 'dark' ? 'sun' : 'moon'} size={18} />
          </Button>
        </Tip>
      </div>
    </aside>
  );
}
