import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Menu, X } from 'lucide-react';
import { useSelector } from 'react-redux';
import { Link, useLocation } from 'react-router-dom';

const primaryLinks = [
  { label: 'Jobs', to: '/jobs' },
  { label: 'Interview Prep', to: '/interview' },
  { label: 'Interview Guide', to: '/interview-guide' },
];

const exploreLinks = [
  { label: 'Features', id: 'features', description: 'Discover what you can do' },
  { label: 'How it works', id: 'how-it-works', description: 'From your first CV to your next role' },
  { label: 'Pricing', id: 'pricing', description: 'Find the right plan for you' },
];

const primaryButton = 'inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-xl bg-brand-orange px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-orange-hover motion-reduce:transition-none';

export default function Navbar() {
  const { user } = useSelector((state) => state.auth);
  const location = useLocation();
  const headerRef = useRef(null);
  const exploreRef = useRef(null);
  const menuButtonRef = useRef(null);
  const [mobileMenuRoute, setMobileMenuRoute] = useState(null);
  const [isScrolled, setIsScrolled] = useState(() => window.scrollY > 16);
  const [activeSection, setActiveSection] = useState(() => location.hash.slice(1));
  const mobileMenuOpen = mobileMenuRoute === location.key;
  const exploreActive = location.pathname === '/' && exploreLinks.some(({ id }) => id === activeSection);
  const cta = user ? { to: '/app', label: 'My CVs' } : { to: '/app/builder/guest', label: 'Build my CV' };

  const closeMenus = () => {
    setMobileMenuRoute(null);
    if (exploreRef.current) exploreRef.current.open = false;
  };

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 16);
      if (location.pathname !== '/') return;

      const offset = (headerRef.current?.offsetHeight || 76) + 80;
      const current = exploreLinks
        .map(({ id }) => ({ id, top: document.getElementById(id)?.getBoundingClientRect().top }))
        .filter(({ top }) => top !== undefined && top <= offset)
        .sort((a, b) => b.top - a.top)[0];
      setActiveSection(current?.id || '');
    };

    const handlePointerDown = (event) => {
      if (!headerRef.current?.contains(event.target)) setMobileMenuRoute(null);
      if (!exploreRef.current?.contains(event.target) && exploreRef.current) {
        exploreRef.current.open = false;
      }
    };

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (exploreRef.current?.open) {
        exploreRef.current.open = false;
        exploreRef.current.querySelector('summary')?.focus();
      }
      if (menuButtonRef.current?.getAttribute('aria-expanded') === 'true') {
        menuButtonRef.current.focus();
      }
      setMobileMenuRoute(null);
    };

    const desktop = window.matchMedia('(min-width: 1024px)');
    const handleResize = () => {
      setMobileMenuRoute(null);
      if (exploreRef.current) exploreRef.current.open = false;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    desktop.addEventListener('change', handleResize);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      desktop.removeEventListener('change', handleResize);
    };
  }, [location.pathname]);

  const handleSectionClick = (event, id) => {
    closeMenus();
    if (location.pathname !== '/' || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const section = document.getElementById(id);
    if (!section) return;

    event.preventDefault();
    const offset = (headerRef.current?.offsetHeight || 76) + 24;
    window.scrollTo({
      top: section.getBoundingClientRect().top + window.scrollY - offset,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
    window.history.replaceState(window.history.state, '', `/#${id}`);
    setActiveSection(id);
    section.setAttribute('tabindex', '-1');
    section.focus({ preventScroll: true });
  };

  return (
    <header
      ref={headerRef}
      className={`sticky top-0 z-50 border-b border-border-hairline bg-canvas/95 backdrop-blur-xl transition-shadow duration-200 motion-reduce:transition-none ${isScrolled ? 'shadow-[0_4px_20px_rgba(45,45,45,0.04)]' : ''}`}
    >
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-5 lg:px-8">
        <Link to="/" onClick={closeMenus} aria-label="Careerly home" className="inline-flex w-fit shrink-0 items-start gap-1.5 rounded-md text-charcoal">
          <span className="text-2xl font-extrabold tracking-[-0.055em]">Careerly</span>
          <span aria-hidden="true" className="mt-1.5 size-2 rounded-full bg-brand-red" />
        </Link>

        <nav aria-label="Main navigation" className="hidden h-full items-center gap-1 lg:flex">
          <details
            ref={exploreRef}
            className="group relative"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }}
          >
            <summary className={`inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors hover:bg-white/70 hover:text-charcoal group-open:bg-white group-open:text-charcoal motion-reduce:transition-none [&::-webkit-details-marker]:hidden ${exploreActive ? 'text-charcoal underline decoration-brand-orange decoration-2 underline-offset-[14px]' : 'text-ink-muted'}`}>
              Explore
              <ChevronDown aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="absolute left-0 top-full mt-3 w-72 rounded-2xl border border-border-hairline bg-white p-2 shadow-[0_12px_40px_rgba(45,45,45,0.10)]">
              {exploreLinks.map(({ label, id, description }) => (
                <a
                  key={id}
                  href={`/#${id}`}
                  onClick={(event) => handleSectionClick(event, id)}
                  aria-current={location.pathname === '/' && activeSection === id ? 'location' : undefined}
                  className="block rounded-xl px-3 py-3 text-charcoal transition-colors hover:bg-canvas motion-reduce:transition-none"
                >
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-ink-muted">{description}</span>
                </a>
              ))}
            </div>
          </details>

          {primaryLinks.map(({ label, to }) => {
            const active = location.pathname === to;
            return (
              <Link
                key={to}
                to={to}
                onClick={closeMenus}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full motion-reduce:transition-none ${active ? 'text-charcoal after:bg-brand-orange' : 'text-ink-muted hover:bg-white/70 hover:text-charcoal'}`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center justify-self-end gap-2 sm:gap-4">
          {!user && (
            <Link to="/login" onClick={closeMenus} className="hidden min-h-11 items-center rounded-lg px-2 text-sm font-semibold text-ink-muted transition-colors hover:text-charcoal sm:inline-flex">
              Log in
            </Link>
          )}
          <Link to={cta.to} onClick={closeMenus} className={`${primaryButton} max-sm:px-3.5 max-sm:text-xs`}>
            {cta.label}
          </Link>
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMobileMenuRoute(mobileMenuOpen ? null : location.key)}
            aria-label={mobileMenuOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            className="inline-flex size-11 items-center justify-center rounded-xl border border-border-hairline bg-white text-charcoal transition-colors hover:bg-canvas lg:hidden"
          >
            {mobileMenuOpen ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav id="mobile-navigation" aria-label="Mobile navigation" className="absolute inset-x-0 top-full max-h-[calc(100dvh-76px)] overflow-y-auto rounded-b-2xl border-b border-border-hairline bg-canvas px-4 pb-5 shadow-[0_12px_24px_rgba(45,45,45,0.06)] sm:px-6 lg:hidden">
          <div className="border-t border-border-hairline py-3">
            <p className="px-3 pb-2 pt-1 text-xs font-medium text-ink-muted">Explore Careerly</p>
            {exploreLinks.map(({ label, id }) => (
              <a key={id} href={`/#${id}`} onClick={(event) => handleSectionClick(event, id)} aria-current={location.pathname === '/' && activeSection === id ? 'location' : undefined} className={`flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-white ${location.pathname === '/' && activeSection === id ? 'text-charcoal underline decoration-brand-orange decoration-2 underline-offset-8' : 'text-ink-muted'}`}>
                {label}
              </a>
            ))}
          </div>
          <div className="border-t border-border-hairline py-3">
            {primaryLinks.map(({ label, to }) => {
              const active = location.pathname === to;
              return (
                <Link key={to} to={to} onClick={closeMenus} aria-current={active ? 'page' : undefined} className={`flex min-h-12 items-center rounded-xl px-3 text-sm font-semibold ${active ? 'bg-white text-charcoal underline decoration-brand-orange decoration-2 underline-offset-8' : 'text-ink-muted hover:bg-white hover:text-charcoal'}`}>
                  {label}
                </Link>
              );
            })}
          </div>
          {!user && (
            <div className="border-t border-border-hairline pt-3">
              <Link to="/login" onClick={closeMenus} className="flex min-h-11 items-center justify-center rounded-xl border border-border-strong bg-white text-sm font-semibold text-charcoal hover:bg-brand-orange-soft">
                Log in to your account
              </Link>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}
