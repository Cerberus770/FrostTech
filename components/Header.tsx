'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  time: string;
  type: 'order' | 'warning' | 'service';
  link?: string;
}

export default function Header({ hideSearch = false }: { hideSearch?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [headerSearch, setHeaderSearch] = useState('');
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const syncQuery = () => {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        setHeaderSearch(params.get('q') || '');
      }
    };
    syncQuery();
    window.addEventListener('popstate', syncQuery);
    return () => window.removeEventListener('popstate', syncQuery);
  }, []);

  useEffect(() => {
    // Get cart count from localStorage (matching cart page)
    const updateCartCount = () => {
      try {
        const cart = JSON.parse(localStorage.getItem('frostTechCart') || '[]');
        setCartCount(cart.length);
      } catch {
        setCartCount(0);
      }
    };

    updateCartCount();
    const loggedIn = sessionStorage.getItem('isLoggedIn') === 'true';
    const isLandingPage = typeof window !== 'undefined' && window.location.pathname === '/';

    // On a fresh landing page visit without an active tab login, show guest header (Log In button only)
    if (isLandingPage && !loggedIn) {
      setIsLoggedIn(false);
      setUserRole(null);
    } else {
      setIsLoggedIn(loggedIn);
      setUserRole(sessionStorage.getItem('userRole'));
      fetch('/api/auth/me')
        .then((r) => (r.ok ? r.json() : { authenticated: false, user: null }))
        .then((authData) => {
          if (authData?.authenticated && authData?.user) {
            setIsLoggedIn(true);
            setUserRole(authData.user.role);
            sessionStorage.setItem('isLoggedIn', 'true');
            sessionStorage.setItem('userId', authData.user.id);
            sessionStorage.setItem('userName', `${authData.user.firstName} ${authData.user.lastName}`.trim());
            sessionStorage.setItem('userEmail', authData.user.email);
            sessionStorage.setItem('userRole', authData.user.role);
          } else {
            setIsLoggedIn(false);
            setUserRole(null);
            sessionStorage.removeItem('isLoggedIn');
            sessionStorage.removeItem('isCustomer');
            sessionStorage.removeItem('userId');
            sessionStorage.removeItem('userName');
            sessionStorage.removeItem('userEmail');
            sessionStorage.removeItem('userRole');
            window.dispatchEvent(new Event('storage'));
          }
        })
        .catch(() => {});
    }

    // Fetch user status notifications if logged in
    const userId = sessionStorage.getItem('userId');
    if (loggedIn && userId) {
      Promise.all([
        fetch(`/api/orders?userId=${userId}`).then(r => r.json()).catch(() => []),
        fetch(`/api/dispatch?userId=${userId}`).then(r => r.json()).catch(() => []),
        fetch(`/api/maintenance?userId=${userId}`).then(r => r.json()).catch(() => [])
      ]).then(([orders, dispatches, maints]) => {
        const notifs: NotificationItem[] = [];

        if (Array.isArray(orders)) {
          orders.forEach((o: any) => {
            if (o.status === 'Cancelled') {
              notifs.push({
                id: `cancel-${o.id}`,
                title: 'Order Cancelled',
                message: `Order ${o.orderNo} was cancelled.`,
                time: o.date || 'Recent',
                type: 'warning',
                link: '/profile#tab-orders',
              });
            } else {
              notifs.push({
                id: `order-${o.id}`,
                title: `Order Status: ${o.status}`,
                message: `Your AC order (${o.orderNo}) is currently ${o.status.toLowerCase()}.`,
                time: o.date || 'Recent',
                type: 'order',
                link: '/profile#tab-orders',
              });
            }
          });
        }

        if (Array.isArray(dispatches)) {
          dispatches.forEach((d: any) => {
            if (d.scheduledDate) {
              notifs.push({
                id: `disp-${d.id}`,
                title: 'Installation/Delivery Scheduled',
                message: `AC unit "${d.item}" scheduled for ${d.scheduledDate}.`,
                time: 'Scheduled',
                type: 'service',
                link: '/profile',
              });
            }
          });
        }

        if (Array.isArray(maints)) {
          maints.forEach((m: any) => {
            notifs.push({
              id: `maint-${m.id}`,
              title: 'AC Maintenance Reminder',
              message: `${m.serviceType} for "${m.item}" on ${m.scheduledDate}.`,
              time: m.scheduledDate || 'Upcoming',
              type: 'service',
              link: '/profile',
            });
          });
        }

        setNotifications(notifs);
      }).catch(console.error);
    }

    // Listen for storage events (fired by addToCart)
    window.addEventListener('storage', updateCartCount);
    window.addEventListener('cartUpdated', updateCartCount);

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => {
      document.removeEventListener('click', handleClickOutside);
      window.removeEventListener('storage', updateCartCount);
      window.removeEventListener('cartUpdated', updateCartCount);
    };
  }, []);

  const handleLogout = async (e: React.MouseEvent) => {
    e.preventDefault();
    await fetch('/api/logout', { method: 'POST' }).catch(() => {});
    sessionStorage.removeItem('isLoggedIn');
    sessionStorage.removeItem('isAdmin');
    sessionStorage.removeItem('isTech');
    sessionStorage.removeItem('isCustomer');
    sessionStorage.removeItem('userId');
    sessionStorage.removeItem('userName');
    sessionStorage.removeItem('userEmail');
    sessionStorage.removeItem('userRole');
    window.location.reload();
  };

  return (
    <header style={{
      background: 'linear-gradient(135deg, #072a6b 0%, #0b3080 100%)',
      backdropFilter: 'blur(16px)',
      borderBottom: '1px solid rgba(255,255,255,0.15)',
      color: '#f0f4f8',
      padding: '0.8rem 5%',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      position: 'sticky',
      top: 0,
      zIndex: 100,
      boxShadow: '0 4px 15px rgba(7, 42, 107, 0.25)',
    }}>
      <Link href="/" className="logo" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '10px' }}>
        <img src="/LOGO.jpg" alt="FrostTech Logo" className="logo-mark" style={{ width: '36px', height: '36px', borderRadius: '8px', objectFit: 'cover' }} />
        <span className="logo-text" style={{ fontWeight: 800, fontSize: '1.4rem', color: '#f5f5f5', letterSpacing: '-0.5px' }}>
          Frost<span style={{ color: '#c3e4ff' }}>Tech</span>
        </span>
      </Link>

      {!hideSearch && (
        <form
          className="search-bar"
          onSubmit={(e) => {
            e.preventDefault();
            const query = headerSearch.trim();
            const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
            const targetBase = currentPath === '/profile' ? '/profile' : '/';
            if (query) {
              router.push(`${targetBase}?q=${encodeURIComponent(query)}`);
            } else {
              router.push(targetBase);
            }
          }}
          style={{
            display: 'flex',
            flex: 1,
            maxWidth: '520px',
            margin: '0 1.5rem',
            background: 'rgba(255,255,255,0.15)',
            border: '1px solid rgba(255,255,255,0.25)',
            borderRadius: '999px',
            overflow: 'hidden',
            alignItems: 'center',
            transition: 'all 0.2s',
            paddingRight: '6px',
          }}
        >
          <input
            type="text"
            id="search-input"
            value={headerSearch}
            onChange={(e) => setHeaderSearch(e.target.value)}
            placeholder="Search air conditioners, horsepower, parts..."
            style={{
              flex: 1,
              padding: '0.65rem 1.2rem',
              border: 'none',
              background: 'transparent',
              fontSize: '0.92rem',
              color: '#f5f5f5',
              outline: 'none',
            }}
          />
          {headerSearch && (
            <button
              type="button"
              onClick={() => {
                setHeaderSearch('');
                const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
                const targetBase = currentPath === '/profile' ? '/profile' : '/';
                if (typeof window !== 'undefined' && window.location.search) {
                  router.push(targetBase);
                }
              }}
              title="Clear search"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'rgba(255, 255, 255, 0.7)',
                cursor: 'pointer',
                padding: '0 6px',
                fontSize: '1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          )}
          <button
            type="submit"
            id="search-btn"
            title="Search"
            style={{
              background: 'transparent',
              border: 'none',
              padding: '0 0.8rem',
              cursor: 'pointer',
              color: '#c3e4ff',
              fontSize: '1rem',
            }}
          >
            <i className="fa-solid fa-magnifying-glass"></i>
          </button>
        </form>
      )}

      <div className="header-icons" style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
        {isLoggedIn && userRole === 'ADMIN' && (
          <Link
            href="/admin"
            style={{
              display: 'inline-flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '7px',
              color: '#072a6b',
              background: '#ffffff',
              textDecoration: 'none',
              fontSize: '0.84rem',
              fontWeight: 700,
              borderRadius: '999px',
              padding: '0.5rem 1rem',
              whiteSpace: 'nowrap',
              opacity: 1,
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
            }}
          >
            <i className="fa-solid fa-arrow-left" style={{ fontSize: '0.85rem' }}></i>
            <span>Back to Admin Portal</span>
          </Link>
        )}
        {isLoggedIn ? (
          <>
            {/* Cart Icon */}
            <Link
              href="/cart"
              id="header-cart-btn"
              title="My Cart"
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '42px',
                height: '42px',
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.15)',
                color: '#ffffff',
                textDecoration: 'none',
                fontSize: '1.15rem',
                transition: 'all 0.2s',
                border: '1px solid rgba(255,255,255,0.25)',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.25)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.15)'; }}
            >
              <i className="fa-solid fa-cart-shopping"></i>
              {cartCount > 0 && (
                <span
                  id="cart-badge-count"
                  style={{
                    position: 'absolute',
                    top: '-4px',
                    right: '-4px',
                    background: '#ef4444',
                    color: 'white',
                    borderRadius: '999px',
                    minWidth: '20px',
                    height: '20px',
                    padding: '0 5px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 4px rgba(239, 68, 68, 0.4)',
                  }}
                >
                  {cartCount}
                </span>
              )}
            </Link>

            {/* Notification Icon */}
            <div style={{ position: 'relative' }} ref={notifRef}>
              <button
                id="header-notif-btn"
                title="Order Updates & Notifications"
                onClick={() => setNotifOpen(!notifOpen)}
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '42px',
                  height: '42px',
                  borderRadius: '50%',
                  background: notifOpen ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.15)',
                  color: '#ffffff',
                  border: '1px solid rgba(255,255,255,0.25)',
                  fontSize: '1.15rem',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                <i className="fa-regular fa-bell"></i>
                {notifications.length > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '-4px',
                      right: '-4px',
                      background: '#0284c7',
                      color: 'white',
                      borderRadius: '999px',
                      minWidth: '19px',
                      height: '19px',
                      padding: '0 4px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {notifications.length}
                  </span>
                )}
              </button>

              {/* Notifications Dropdown */}
              {notifOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: '50px',
                    right: 0,
                    width: '340px',
                    maxHeight: '420px',
                    overflowY: 'auto',
                    background: '#ffffff',
                    borderRadius: '16px',
                    boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.2)',
                    border: '1px solid #e2e8f0',
                    padding: '0.8rem',
                    zIndex: 200,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '0.6rem', borderBottom: '1px solid #e2e8f0', marginBottom: '0.6rem' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#0f172a' }}>
                      <i className="fa-solid fa-bell" style={{ color: '#0284c7', marginRight: '6px' }}></i> AC Order Updates
                    </span>
                    <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{notifications.length} updates</span>
                  </div>

                  {notifications.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '1.5rem 0.5rem', color: '#64748b' }}>
                      <i className="fa-regular fa-bell-slash" style={{ fontSize: '1.8rem', color: '#cbd5e1', marginBottom: '0.5rem', display: 'block' }}></i>
                      <p style={{ fontSize: '0.85rem', margin: 0 }}>No new notifications at this time.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.link || '/profile'}
                          onClick={() => setNotifOpen(false)}
                          style={{
                            display: 'block',
                            textDecoration: 'none',
                            background: n.type === 'warning' ? '#fffbeb' : '#f8fafc',
                            border: n.type === 'warning' ? '1px solid #fde68a' : '1px solid #e2e8f0',
                            borderRadius: '10px',
                            padding: '0.65rem 0.8rem',
                            transition: 'background 0.2s',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '3px' }}>
                            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: n.type === 'warning' ? '#b45309' : '#0284c7' }}>
                              {n.type === 'warning' && <i className="fa-solid fa-clock" style={{ marginRight: '5px' }}></i>}
                              {n.title}
                            </span>
                            <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>{n.time}</span>
                          </div>
                          <p style={{ margin: 0, fontSize: '0.78rem', color: '#334155', lineHeight: 1.35 }}>
                            {n.message}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          <Link
            href="/login"
            id="header-login-btn"
            style={{
              display: 'inline-flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: '7px',
              color: '#072a6b',
              background: '#ffffff',
              textDecoration: 'none',
              fontSize: '0.85rem',
              fontWeight: 700,
              borderRadius: '999px',
              padding: '0.5rem 1.15rem',
              whiteSpace: 'nowrap',
              opacity: 1,
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
              transition: 'all 0.2s',
            }}
          >
            <i className="fa-solid fa-right-to-bracket" style={{ fontSize: '0.95rem' }}></i>
            <span>Log In</span>
          </Link>
        )}

        {/* Kebab / User Menu */}
        {isLoggedIn && (
        <div className="kebab-menu" ref={menuRef}>
          <button
            className="kebab-btn"
            onClick={() => setMenuOpen(!menuOpen)}
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: menuOpen ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.15)',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              fontSize: '1.1rem',
            }}
          >
            <i className="fa-solid fa-bars"></i>
          </button>

          <div
            className={`kebab-dropdown ${menuOpen ? 'active' : ''}`}
            id="kebab-dropdown"
            style={{
              display: menuOpen ? 'block' : 'none',
              position: 'absolute',
              top: '50px',
              right: 0,
              background: '#ffffff',
              borderRadius: '16px',
              boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.2)',
              border: '1px solid #e2e8f0',
              minWidth: '220px',
              overflow: 'hidden',
              zIndex: 200,
            }}
          >
            {userRole === 'ADMIN' && (
              <Link
                href="/admin"
                onClick={() => setMenuOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.85rem 1.2rem',
                  color: '#072a6b',
                  textDecoration: 'none',
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  background: '#f0f9ff',
                  borderBottom: '1px solid #e2e8f0',
                }}
              >
                <i className="fa-solid fa-shield-halved" style={{ color: '#0284c7', width: '18px' }}></i> Admin Portal
              </Link>
            )}
            <Link
              href="/"
              onClick={() => setMenuOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '0.85rem 1.2rem',
                color: '#0f172a',
                textDecoration: 'none',
                fontSize: '0.9rem',
                fontWeight: 600,
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <i className="fa-solid fa-gauge" style={{ color: '#0284c7', width: '18px' }}></i> Customer Dashboard
            </Link>
            <Link
              href="/cart"
              onClick={() => setMenuOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '0.85rem 1.2rem',
                color: '#0f172a',
                textDecoration: 'none',
                fontSize: '0.9rem',
                fontWeight: 600,
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <i className="fa-solid fa-cart-shopping" style={{ color: '#0284c7', width: '18px' }}></i> My Cart ({cartCount})
            </Link>
            <Link
              href="/feedback"
              onClick={() => setMenuOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '0.85rem 1.2rem',
                color: '#0f172a',
                textDecoration: 'none',
                fontSize: '0.9rem',
                fontWeight: 600,
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <i className="fa-solid fa-comments" style={{ color: '#052e80', width: '18px' }}></i> Customer Feedback & Proof
            </Link>
            <Link
              href="/profile#tab-settings"
              onClick={() => setMenuOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '0.85rem 1.2rem',
                color: '#0f172a',
                textDecoration: 'none',
                fontSize: '0.9rem',
                fontWeight: 600,
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <i className="fa-solid fa-gear" style={{ color: '#0284c7', width: '18px' }}></i> Settings
            </Link>
            {isLoggedIn ? (
              <a
                href="#"
                id="logout-link"
                onClick={handleLogout}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.85rem 1.2rem',
                  color: '#ef4444',
                  textDecoration: 'none',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              >
                <i className="fa-solid fa-right-from-bracket" style={{ width: '18px' }}></i> Log Out
              </a>
            ) : (
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.85rem 1.2rem',
                  color: '#0284c7',
                  textDecoration: 'none',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              >
                <i className="fa-solid fa-right-to-bracket" style={{ width: '18px' }}></i> Log In
              </Link>
            )}
          </div>
        </div>
        )}
      </div>
    </header>
  );
}

