import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, History, LogOut, Menu, Palette, Shield, UserRound, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import Logo from './Logo';
import ThemeToggle from './ThemeToggle';

const MAIN_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/education', label: 'Education', end: false },
  { to: '/dashboard', label: 'Dashboard', end: false },
  { to: '/account', label: 'Account', end: false },
];

const initials = (name?: string) =>
  (name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'U';

const Header: React.FC = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const { user, logout, isAdmin } = useAuth();
  const location = useLocation();
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close menus when the page changes
  useEffect(() => {
    setIsMenuOpen(false);
    setIsUserMenuOpen(false);
  }, [location]);

  // Close the account menu on outside click or Escape
  useEffect(() => {
    if (!isUserMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setIsUserMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [isUserMenuOpen]);

  const linkClass = ({ isActive }: { isActive: boolean }) => (isActive ? 'nav-link-active' : 'nav-link');

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-4">
      <div className="nav-glass mx-auto max-w-7xl rounded-[1.35rem] px-3 sm:px-4">
        <div className="flex h-16 items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 rounded-full pr-2" aria-label="SkinVision AI home">
            <Logo size={38} />
            <span className="font-display text-lg font-semibold tracking-tight text-white">
              SkinVision <span className="text-emerald-200">AI</span>
            </span>
          </Link>

          {/* Desktop navigation */}
          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            {MAIN_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={linkClass}>
                {link.label}
              </NavLink>
            ))}
            {isAdmin && (
              <NavLink to="/admin" className={linkClass}>
                <Shield size={16} aria-hidden="true" />
                Admin
              </NavLink>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />

            {/* Desktop account controls */}
            <div className="hidden items-center gap-2 lg:flex">
              {user ? (
                <div className="relative" ref={userMenuRef}>
                  <button
                    type="button"
                    onClick={() => setIsUserMenuOpen((open) => !open)}
                    aria-haspopup="menu"
                    aria-expanded={isUserMenuOpen}
                    className="flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-white/10 py-1 pl-1 pr-3 text-white transition-colors hover:bg-white/15"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-emerald-200 to-teal-300 font-display text-sm font-bold text-[#05231B]">
                      {initials(user.name)}
                    </span>
                    <span className="max-w-[9rem] truncate text-sm font-medium">{user.name || 'Account'}</span>
                    <ChevronDown size={16} className={`transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>

                  {isUserMenuOpen && (
                    <div
                      role="menu"
                      className="nav-glass absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl p-1.5 text-white animate-fadeIn"
                      style={{ background: 'rgb(var(--nav-bg) / 0.97)' }}
                    >
                      <div className="px-3 py-2">
                        <p className="mb-0 truncate text-sm font-semibold">{user.name}</p>
                        <p className="mb-0 truncate text-xs text-white/70">{user.email}</p>
                      </div>
                      <div className="my-1 h-px bg-white/10" />
                      <Link role="menuitem" to="/account" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-white/10">
                        <UserRound size={16} aria-hidden="true" /> Account settings
                      </Link>
                      <Link role="menuitem" to="/account?section=history" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-white/10">
                        <History size={16} aria-hidden="true" /> Prediction history
                      </Link>
                      <Link role="menuitem" to="/account?section=appearance" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-white/10">
                        <Palette size={16} aria-hidden="true" /> Appearance
                      </Link>
                      {isAdmin && (
                        <Link role="menuitem" to="/admin" className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-white/10">
                          <Shield size={16} aria-hidden="true" /> Admin dashboard
                        </Link>
                      )}
                      <div className="my-1 h-px bg-white/10" />
                      <button
                        role="menuitem"
                        type="button"
                        onClick={logout}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-rose-200 hover:bg-white/10"
                      >
                        <LogOut size={16} aria-hidden="true" /> Log out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <NavLink to="/login" className={linkClass}>
                    Log in
                  </NavLink>
                  <Link to="/signup" className="btn-primary px-5">
                    Sign up
                  </Link>
                </>
              )}
            </div>

            {/* Mobile menu button */}
            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-white/10 lg:hidden"
              onClick={() => setIsMenuOpen((open) => !open)}
              aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={isMenuOpen}
              aria-controls="mobile-menu"
            >
              {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {isMenuOpen && (
        <div id="mobile-menu" className="nav-glass mx-auto mt-2 max-w-7xl rounded-[1.35rem] p-3 text-white animate-fadeIn lg:hidden">
          <nav aria-label="Main" className="flex flex-col gap-1">
            {MAIN_LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => `${linkClass({ isActive })} justify-start`}>
                {link.label}
              </NavLink>
            ))}
            {isAdmin && (
              <NavLink to="/admin" className={({ isActive }) => `${linkClass({ isActive })} justify-start`}>
                <Shield size={16} aria-hidden="true" /> Admin
              </NavLink>
            )}
          </nav>
          <div className="my-3 h-px bg-white/10" />
          {user ? (
            <div className="flex items-center justify-between gap-3 px-2">
              <div className="min-w-0">
                <p className="mb-0 truncate text-sm font-semibold">{user.name}</p>
                <p className="mb-0 truncate text-xs text-white/70">{user.email}</p>
              </div>
              <button type="button" onClick={logout} className="nav-link text-rose-200">
                <LogOut size={16} aria-hidden="true" /> Log out
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link to="/login" className="nav-link justify-center border border-white/15">
                Log in
              </Link>
              <Link to="/signup" className="btn-primary">
                Sign up
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
};

export default Header;
