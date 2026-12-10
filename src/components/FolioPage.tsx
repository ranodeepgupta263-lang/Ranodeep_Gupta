import { useEffect, useRef, useState } from 'react';
import { FOLIO_CATEGORY_LINKS } from '../utils/folioData';
import { FolioBooksScene } from '../utils/folioScene';

interface FolioPageProps {
  active: boolean;
  reducedMotion: boolean;
  onScrollBack: () => void;
  onNavigateFavCam: () => void;
}

export function FolioPage({
  active,
  reducedMotion,
  onScrollBack,
  onNavigateFavCam,
}: FolioPageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const wordmarkRef = useRef<HTMLHeadingElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const linksRef = useRef<HTMLElement | null>(null);

  const [sceneReady, setSceneReady] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [activeInfo, setActiveInfo] = useState<'journey' | 'contact' | null>(null);

  useEffect(() => {
    if (!active) {
      setActiveInfo(null);
    }
  }, [active]);

  // Mount Three.js scene strictly while Folio page is active
  useEffect(() => {
    if (!active || !mountRef.current) {
      setSceneReady(false);
      return;
    }

    const scene = new FolioBooksScene(mountRef.current, {
      reducedMotion,
      onReady: () => setSceneReady(true),
    });

    return () => {
      scene.dispose();
    };
  }, [active, reducedMotion]);

  // Web Animations API intro sequence on entering Folio page
  useEffect(() => {
    if (!active) return;

    const wm = wordmarkRef.current;
    const nav = navRef.current;
    const links = linksRef.current;

    if (reducedMotion) {
      if (wm) {
        wm.style.opacity = '1';
        wm.style.translate = '0 0';
        wm.style.filter = 'none';
      }
      if (nav) {
        nav.style.opacity = '1';
        nav.style.translate = '0 0';
      }
      if (links) {
        links.style.opacity = '1';
        links.style.translate = '0 0';
      }
      return;
    }

    const anims: Animation[] = [];

    if (wm && typeof wm.animate === 'function') {
      anims.push(
        wm.animate(
          [
            { opacity: 0, translate: '0 4vh', filter: 'blur(14px)' },
            { opacity: 1, translate: '0 0', filter: 'blur(0px)' },
          ],
          {
            duration: 1400,
            delay: 150,
            easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
            fill: 'both',
          }
        )
      );
    }

    if (nav && typeof nav.animate === 'function') {
      anims.push(
        nav.animate(
          [
            { opacity: 0, translate: '0 -1.2vh' },
            { opacity: 1, translate: '0 0' },
          ],
          {
            duration: 900,
            delay: 700,
            easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
            fill: 'both',
          }
        )
      );
    }

    if (links && typeof links.animate === 'function') {
      anims.push(
        links.animate(
          [
            { opacity: 0, translate: '0 1.2vh' },
            { opacity: 1, translate: '0 0' },
          ],
          {
            duration: 900,
            delay: 850,
            easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
            fill: 'both',
          }
        )
      );
    }

    return () => {
      anims.forEach((a) => a.cancel());
    };
  }, [active, reducedMotion]);

  const infoContent =
    activeInfo === 'journey'
      ? {
          title: 'Journey',
          lines: [
            'Chapters & creative milestones',
            'Crafted frames & field notes',
            'Personal timeline / archive',
          ],
        }
      : activeInfo === 'contact'
        ? {
            title: 'Contact',
            lines: [
              'Direct studio inquiries',
              'Collaborations & projects',
              'Open dispatch channel',
            ],
          }
        : null;

  return (
    <section
      id="folio-page"
      className="folio-stage"
      aria-label="Folio independent press and bookshop"
      aria-hidden={!active}
      data-folio-ready={sceneReady ? 'true' : 'false'}
    >
      {/* Top Navigation (z: 5) */}
      <header ref={navRef} className="folio-nav">
        <a
          href="#home"
          className="folio-logo"
          aria-label="Folio independent press — back to Home"
          onClick={(e) => {
            e.preventDefault();
            onScrollBack();
          }}
        >
          <span className="folio-logo-tile" aria-hidden="true">
            <span className="folio-logo-bar" />
          </span>
          <span className="folio-logo-text">
            <span className="folio-logo-title">Folio</span>
            <span className="folio-logo-sub">independent press</span>
          </span>
        </a>

        <nav className="folio-nav-center" aria-label="Folio primary navigation">
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              setActiveInfo(null);
              onScrollBack();
            }}
          >
            <span>Home</span>
          </a>
          <a
            href="#ideal-books"
            className="is-active"
            aria-current="page"
            onClick={(e) => {
              e.preventDefault();
              setActiveInfo(null);
            }}
          >
            <span>Ideal Books</span>
          </a>
          <a
            href="#fav-cam"
            onClick={(e) => {
              e.preventDefault();
              setActiveInfo(null);
              onNavigateFavCam();
            }}
          >
            <span>Fav Cam</span>
          </a>
          <a
            href="#journey"
            className={activeInfo === 'journey' ? 'is-active' : undefined}
            onClick={(e) => {
              e.preventDefault();
              setActiveInfo((prev) => (prev === 'journey' ? null : 'journey'));
            }}
          >
            <span>Journey</span>
          </a>
          <a
            href="#contact"
            className={activeInfo === 'contact' ? 'is-active' : undefined}
            onClick={(e) => {
              e.preventDefault();
              setActiveInfo((prev) => (prev === 'contact' ? null : 'contact'));
            }}
          >
            <span>Contact</span>
          </a>
        </nav>

        <div className="folio-nav-right">
          <button
            type="button"
            className="folio-home-mobile"
            onClick={() => {
              setActiveInfo(null);
              onScrollBack();
            }}
          >
            Home
          </button>
          <button
            type="button"
            className="folio-home-mobile"
            onClick={() => {
              setActiveInfo(null);
              onNavigateFavCam();
            }}
          >
            Fav Cam
          </button>
          <a
            href="#signin"
            className="folio-signin"
            onClick={(e) => {
              e.preventDefault();
              setSelectedCategory('Sign in');
            }}
          >
            Sign in
          </a>
          <button
            type="button"
            className="folio-cta"
            onClick={() => setSelectedCategory('Start reading')}
          >
            Start reading
          </button>
        </div>
      </header>

      {infoContent && (
        <aside
          className="folio-info-card"
          role="dialog"
          aria-label={infoContent.title}
        >
          <div className="folio-info-head">
            <h2>{infoContent.title}</h2>
            <button
              type="button"
              className="folio-info-close"
              aria-label={`Close ${infoContent.title}`}
              onClick={() => setActiveInfo(null)}
            >
              ×
            </button>
          </div>
          <ul>
            {infoContent.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </aside>
      )}

      {/* Giant Wordmark (z: 1) */}
      <h1 ref={wordmarkRef} className="folio-wordmark">
        Folio
      </h1>

      {/* Category Link Row (z: 1) */}
      <nav
        ref={linksRef}
        className="folio-link-row"
        aria-label="Bookshop categories"
      >
        {FOLIO_CATEGORY_LINKS.map((label) => (
          <a
            key={label}
            href={`#${label.toLowerCase().replace(/\s+/g, '-')}`}
            className={selectedCategory === label ? 'is-active' : undefined}
            onClick={(e) => {
              e.preventDefault();
              setSelectedCategory((prev) => (prev === label ? null : label));
            }}
          >
            {label}
          </a>
        ))}
      </nav>

      {/* Full-screen transparent Three.js WebGL Canvas (z: 2) */}
      <div ref={mountRef} className="folio-canvas-mount" />
    </section>
  );
}
