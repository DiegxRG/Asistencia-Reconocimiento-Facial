import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Building2, ChevronDown, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { dailyNavigation, managementNavigation, managementRoot } from '../navigation';

type Props = {
  pending: number;
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onClose: () => void;
  isMobile: boolean;
};
export function SchoolSidebar({
  pending,
  collapsed,
  onToggle,
  mobileOpen,
  onClose,
  isMobile,
}: Props) {
  const sidebar = useRef<HTMLElement>(null),
    location = useLocation();
  const [managementOpen, setManagementOpen] = useState<boolean | null>(null);
  const compact = collapsed && !isMobile;
  useEffect(() => {
    if (!mobileOpen || !isMobile) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () =>
      Array.from(
        sidebar.current?.querySelectorAll<HTMLElement>(
          ':is(a[href],button):not(.sidebar-collapse):not(:disabled)',
        ) || [],
      );
    controls()[0]?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const items = controls(),
        first = items[0],
        last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', trap);
    return () => {
      document.removeEventListener('keydown', trap);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [mobileOpen, isMobile]);
  const showManagement = managementOpen ?? location.pathname.startsWith('/gestion/');
  return (
    <>
      {mobileOpen && isMobile && (
        <button className="navigation-scrim" aria-label="Cerrar navegación" onClick={onClose} />
      )}
      <aside
        ref={sidebar}
        id="school-navigation"
        data-compact={compact ? 'true' : 'false'}
        role={isMobile && mobileOpen ? 'dialog' : undefined}
        aria-label={isMobile && mobileOpen ? 'Menú principal' : undefined}
        aria-modal={isMobile && mobileOpen ? true : undefined}
        aria-hidden={isMobile && !mobileOpen ? true : undefined}
        inert={isMobile && !mobileOpen ? true : undefined}
        className={`sidebar school-sidebar ${mobileOpen ? 'is-mobile-open' : ''}`}
      >
        <div className="sidebar-brand-row">
          <Link className="brand" to="/" onClick={onClose} aria-label="Trener, inicio">
            {compact ? (
              <img
                className="brand-emblem"
                src="/brand/trener-emblema.svg"
                alt=""
                aria-hidden="true"
                width={42}
                height={42}
              />
            ) : (
              <img
                className="brand-logo"
                src="/brand/trener-logo-horizontal-blanco.svg"
                alt="Colegio Trener"
                width={210}
                height={64}
              />
            )}
          </Link>
          <button
            className="navigation-close icon-button"
            aria-label="Cerrar menú"
            onClick={onClose}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        {!compact && (
          <div className="workspace">
            <span className="workspace-icon">
              <Building2 size={19} aria-hidden="true" />
            </span>
            <div>
              <strong>Colegio Trener</strong>
              <small>Sede única</small>
            </div>
          </div>
        )}
        <nav aria-label="Navegación principal">
          <div className="navigation-group">
            {!compact && <span className="nav-label">Día a día</span>}
            {dailyNavigation.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                title={label}
                aria-label={label}
                onClick={onClose}
                className={({ isActive }) => `nav-item ${isActive ? 'selected' : ''}`}
              >
                <Icon size={20} aria-hidden="true" />
                {!compact && <span>{label}</span>}
                {!compact && to === '/revision' && pending > 0 && <b>{pending}</b>}
              </NavLink>
            ))}
          </div>
          <div className="navigation-group">
            {!compact && <span className="nav-label">Administración</span>}
            <div className="management-nav-root">
              <NavLink
                to="/gestion"
                title="Gestión del colegio"
                aria-label="Gestión del colegio"
                onClick={onClose}
                className={() =>
                  `nav-item ${location.pathname.startsWith('/gestion') ? 'selected' : ''}`
                }
              >
                <managementRoot.Icon size={20} aria-hidden="true" />
                {!compact && <span>Gestión del colegio</span>}
              </NavLink>
              {!compact && (
                <button
                  className="management-expander"
                  aria-label={
                    showManagement ? 'Ocultar opciones de gestión' : 'Mostrar opciones de gestión'
                  }
                  aria-expanded={showManagement}
                  onClick={() => setManagementOpen(!showManagement)}
                >
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
              )}
            </div>
            {!compact && showManagement && (
              <div className="management-nav-children">
                {managementNavigation.map(({ to, label, Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    aria-label={label}
                    onClick={onClose}
                    className={({ isActive }) => `nav-item ${isActive ? 'selected' : ''}`}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        </nav>
        {!compact && (
          <div className="sidebar-school-signature">
            <span className="signature-line" />
            <span>Una comunidad que crece.</span>
          </div>
        )}
        <button
          className="sidebar-collapse"
          onClick={onToggle}
          aria-label={compact ? 'Expandir navegación' : 'Plegar navegación'}
          title={compact ? 'Expandir navegación' : 'Plegar navegación'}
          aria-expanded={!compact}
        >
          {compact ? (
            <PanelLeftOpen size={19} aria-hidden="true" />
          ) : (
            <PanelLeftClose size={19} aria-hidden="true" />
          )}
          {!compact && <span>Plegar menú</span>}
        </button>
      </aside>
    </>
  );
}
