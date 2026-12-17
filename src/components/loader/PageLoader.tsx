import styles from "./loader.module.css";

interface PageLoaderProps {
  loading: boolean;
}

export default function PageLoader({ loading }: PageLoaderProps) {
  if (!loading) return null;

  return (
    <div className={styles.overlay}>
      <div className={styles.box}>
        <div className={styles.spinnerWrap}>
          <svg className={styles.spinner} viewBox="0 0 40 40">
            <circle className={styles.track} cx="20" cy="20" r="16" />
            <circle className={styles.arc} cx="20" cy="20" r="16" />
          </svg>
          {/* <div className={styles.hbBadge}>HB</div> */}
        </div>
        <p className={styles.title}>Happy Bays</p>
        <p className={styles.sub}>Loading your data…</p>
      </div>
    </div>
  );
}
