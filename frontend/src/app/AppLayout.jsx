import { appUrl, routes } from './routes.js';
import styles from './AppLayout.module.css';

export function AppLayout({ children, path, onNavigate }) {
  return (
    <>
      <a className={styles.skipLink} href="#main-content">Skip to main content</a>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.monogram} aria-hidden="true">S</span>
          <div><strong>Sennott</strong><span>Observability Platform</span></div>
        </div>
        <nav className={styles.navigation} aria-label="Main navigation">
          <a href={appUrl(routes.priorities)} onClick={onNavigate} aria-current={path === "/" || path === routes.priorities ? "page" : undefined}>Priorities</a>
          <a href={appUrl(routes.explore)} onClick={onNavigate} aria-current={path === routes.explore ? "page" : undefined}>Explore</a>
        </nav>
        <span className={styles.operations}>BUILDING OPERATIONS</span>
      </header>
      <main id="main-content" className={styles.main} tabIndex={-1}>{children}</main>
    </>
  );
}
