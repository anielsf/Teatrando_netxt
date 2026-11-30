/**
 * Componente: Navbar
 * Barra de navegación principal con control dinámico de rutas según roles
 * Incluye botón de Suscripciones & Membresías VIP visible para todos los usuarios
 */
'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { SubscriptionModal } from '@/components/SubscriptionModal';
import styles from './Navbar.module.css';

export function Navbar() {
  const { user, isAuthenticated, isAdmin, isGrupoTH, logout } = useAuth();
  const pathname = usePathname();
  const [modalSuscripcionOpen, setModalSuscripcionOpen] = useState(false);
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);

  const navLinks = [
    { href: '/', label: 'Inicio', show: true },
    { href: '/cartelera', label: 'Cartelera', show: true },
    // Grupo TH no tiene área "Mi Cuenta" en el producto.
    { href: '/cuenta', label: 'Mi Cuenta', show: isAuthenticated && !isGrupoTH },
    { href: '/estadisticas', label: 'Microteatral & Semanas Pasadas', show: true },
    { href: '/admin', label: isAdmin ? 'Administrar' : 'Gestión Grupo TH', show: isAdmin || isGrupoTH },
  ];

  const rolBadge: Record<string, string> = {
    'Admin': '🎖️ Admin',
    'Crítico': '⭐ Crítico',
    'Grupo th': '🎭 Grupo TH',
    'Usuario': '🎟️ Usuario',
  };

  return (
    <>
      <nav className={styles.navbar}>
        <div className={styles.contenedor}>
          {/* Logo */}
          <Link href="/" className={styles.logo}>
            <Image
              src="/logo.png"
              alt="Teatrando"
              width={32}
              height={32}
              style={{ borderRadius: '6px', flexShrink: 0 }}
              priority
            />
            <span>Teatrando</span>
          </Link>

          {/* Links de navegación */}
          <ul className={styles.navLinks}>
            {navLinks
              .filter((l) => l.show)
              .map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className={`${styles.navLink} ${pathname === link.href ? styles.activo : ''}`}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
          </ul>

          {/* Área de usuario y botón de suscripción */}
          <div className={styles.userArea}>
            {/* Botón de Suscripciones visible para todos */}
            <button
              onClick={() => setModalSuscripcionOpen(true)}
              style={{
                background: 'color-mix(in srgb, var(--color-primario) 15%, transparent)',
                border: '1px solid var(--color-primario)',
                color: 'var(--color-primario)',
                padding: '0.4rem 0.8rem',
                borderRadius: 'var(--border-radius)',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                transition: 'all 0.2s ease',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
              title="Ver planes de membresía y beneficios VIP"
            >
              ★ <span>Suscripciones & VIP</span>
            </button>

            {isAuthenticated && user ? (
              <>
                <span className={styles.userBadge}>
                  {rolBadge[user.rol] || user.rol}
                </span>
                <span className={styles.userName}>{user.nombre}</span>
                <button onClick={logout} className={`btn btn-secundario ${styles.btnLogout}`}>
                  Salir
                </button>
              </>
            ) : (
              <Link href="/auth" className="btn btn-primario" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                Iniciar Sesión
              </Link>
            )}
          </div>

          {/* Botón hamburguesa solo visible en móvil */}
          <button
            type="button"
            className={styles.mobileMenuBtn}
            onClick={() => setMenuMovilAbierto((prev) => !prev)}
            aria-label={menuMovilAbierto ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={menuMovilAbierto}
          >
            <span>{menuMovilAbierto ? '✕' : '☰'}</span>
            <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Menú</span>
          </button>
        </div>

        {/* Segunda barra solo móvil: Suscripciones, Suscripción actual, Nombre del cliente y Salir */}
        <div className={styles.mobileUserBar}>
          <div className={styles.mobileUserLeft}>
            <button
              type="button"
              onClick={() => setModalSuscripcionOpen(true)}
              style={{
                background: 'color-mix(in srgb, var(--color-primario) 15%, transparent)',
                border: '1px solid var(--color-primario)',
                color: 'var(--color-primario)',
                padding: '0.32rem 0.65rem',
                borderRadius: 'var(--border-radius)',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
                whiteSpace: 'nowrap',
              }}
            >
              ★ Suscripciones
            </button>

            {isAuthenticated && user && (
              <>
                <span className={styles.userBadge} style={{ fontSize: '0.72rem', padding: '0.18rem 0.5rem' }}>
                  {rolBadge[user.rol] || user.rol}
                </span>
                <span className={styles.mobileUserName}>{user.nombre}</span>
              </>
            )}
          </div>

          <div className={styles.mobileUserRight}>
            {isAuthenticated && user ? (
              <button
                type="button"
                onClick={logout}
                className="btn btn-secundario"
                style={{ fontSize: '0.76rem', padding: '0.32rem 0.7rem' }}
              >
                Salir
              </button>
            ) : (
              <Link
                href="/auth"
                className="btn btn-primario"
                style={{ fontSize: '0.76rem', padding: '0.32rem 0.75rem' }}
              >
                Iniciar Sesión
              </Link>
            )}
          </div>
        </div>

        {/* Menú desplegable solo móvil */}
        {menuMovilAbierto && (
          <div className={styles.mobileDrawer}>
            {navLinks
              .filter((l) => l.show)
              .map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuMovilAbierto(false)}
                  className={`${styles.mobileNavLink} ${pathname === link.href ? styles.activo : ''}`}
                >
                  <span>{link.label}</span>
                  <span style={{ opacity: 0.6, fontSize: '0.85rem' }}>›</span>
                </Link>
              ))}
          </div>
        )}
      </nav>

      {/* Modal interactivo de Suscripciones */}
      <SubscriptionModal
        isOpen={modalSuscripcionOpen}
        onClose={() => setModalSuscripcionOpen(false)}
      />
    </>
  );
}