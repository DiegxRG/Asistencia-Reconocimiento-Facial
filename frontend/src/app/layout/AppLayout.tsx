import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useMatches } from 'react-router-dom';
import { CalendarDays, ChevronDown, Home, Menu, ShieldCheck } from 'lucide-react';
import { useSchool } from '../providers/SchoolProvider';
import { LiveSchoolProvider } from '../providers/LiveSchoolProvider';
import { today } from '../../shared/school/types';
import { navigationItems } from '../navigation';
import type { PageMetadata } from '../routes';
import { SchoolSidebar } from './SchoolSidebar';
import { GlobalSearch } from './GlobalSearch';
import { useMediaQuery } from '../../shared/hooks/useMediaQuery';

export function AppLayout() {
  return (
    <LiveSchoolProvider>
      <AppShell />
    </LiveSchoolProvider>
  );
}
export function AppShell() {
  const { day, setDay, data, yearId, setYearId, live } = useSchool();
  const matches = useMatches(),
    location = useLocation();
  const [collapsed, setCollapsed] = useState(() => {
      try {
        return sessionStorage.getItem('trener.nav.collapsed') === 'true';
      } catch {
        return false;
      }
    }),
    [mobileOpen, setMobileOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width: 800px)');
  const page = [...matches].reverse().find((match) => match.handle)?.handle as
    PageMetadata | undefined;
  const navigation = navigationItems.find((item) => item.to === location.pathname);
  const showDate = [
    '/',
    '/salones',
    '/revision',
    '/reportes',
    '/gestion/matriculas',
    '/gestion/horarios',
    '/gestion/calendario',
    '/gestion/camaras',
  ].includes(location.pathname);
  const showYear = !['/ingreso-hoy', '/gestion/padron-piloto', '/gestion/jornada-piloto', '/gestion/usuarios', '/gestion/camaras', '/gestion/estudiantes'].includes(
    location.pathname,
  );
  useEffect(() => {
    document.title = `${page?.title || 'Asistencia'} | Trener`;
  }, [page?.title]);
  useEffect(() => {
    if (!mobileOpen) return;
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [mobileOpen]);
  return (
    <div className={`app-shell school-app campus-shell ${collapsed ? 'is-nav-collapsed' : ''}`}>
      <a className="skip-link" href="#school-main">
        Saltar al contenido
      </a>
      <SchoolSidebar
        pending={data.observations.filter((e) => e.review === 'open').length}
        collapsed={collapsed}
        onToggle={() =>
          setCollapsed((value) => {
            const next = !value;
            try {
              sessionStorage.setItem('trener.nav.collapsed', String(next));
            } catch {}
            return next;
          })
        }
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        isMobile={isMobile}
      />
      <div className="main-shell" inert={mobileOpen && isMobile ? true : undefined}>
        <header className="topbar">
          <div className="workspace-breadcrumb">
            <button
              className="navigation-toggle icon-button"
              aria-label="Abrir menú"
              aria-expanded={mobileOpen}
              aria-controls="school-navigation"
              onClick={() => setMobileOpen((value) => !value)}
            >
              <Menu size={21} aria-hidden="true" />
            </button>
            <Link to="/" aria-label="Inicio">
              <Home size={16} aria-hidden="true" />
            </Link>
            <span>/</span>
            <strong>{page?.breadcrumb}</strong>
          </div>
          <div className="workspace-top-actions">
            <GlobalSearch />
            <span className="workspace-mode">
              <span className="local-status-dot" />
              {live ? 'Padrón escolar' : 'Prototipo'}
            </span>
            <span className="workspace-avatar" aria-label="Trener">
              <img src="/brand/trener-emblema.svg" alt="" aria-hidden="true" width={24} height={24} />
            </span>
          </div>
        </header>
        <main id="school-main" tabIndex={-1}>
          <div className="page-heading">
            <div>
              <h1>{page?.title || 'Trener'}</h1>
              <p>{navigation?.description || page?.description}</p>
            </div>
            <div className="school-heading-controls">
              {showYear && (
                <label className="context-control">
                  <span>Año lectivo</span>
                  <div>
                    <select
                      aria-label="Año lectivo"
                      value={yearId}
                      onChange={(e) => setYearId(e.target.value)}
                    >
                      {data.years.map((y) => (
                        <option key={y.id} value={y.id}>
                          {y.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} aria-hidden="true" />
                  </div>
                </label>
              )}
              {showDate && (
                <label className="context-control">
                  <span>Fecha de consulta</span>
                  <div>
                    <CalendarDays size={16} aria-hidden="true" />
                    <input
                      type="date"
                      aria-label="Fecha de jornada"
                      max={live ? today() : undefined}
                      value={day}
                      onChange={(event) => {
                        if (event.target.value) setDay(event.target.value);
                      }}
                    />
                  </div>
                </label>
              )}
            </div>
          </div>

          {showYear &&
            showDate &&
            data.years.some((y) => y.id === yearId && (day < y.start || day >= y.until)) && (
              <div className="school-callout">
                <strong>La fecha está fuera del año lectivo seleccionado.</strong>
                <p>
                  El padrón y la asistencia se filtran por ese año. Cámaras y revisión muestran las
                  observaciones de la sede en la fecha consultada.
                </p>
              </div>
            )}
          <div key={location.pathname} className="route-content">
            <Outlet />
          </div>
          <footer className="page-footer">
            <span>
              <ShieldCheck size={14} aria-hidden="true" />
              Trener · Portal de asistencia
            </span>
            <span>America/Lima</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
