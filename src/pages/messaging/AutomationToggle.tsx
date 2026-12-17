import styles from "./messaging.module.css";

type AutomationToggleProps = {
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

const AutomationToggle = ({
  title,
  description,
  checked,
  onChange,
}: AutomationToggleProps) => {
  return (
    <div className={`${styles.item} d-flex p-0 py-3 gap-3 gap-md-4`}>
      <label className={styles.switch}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />

        <span className={styles.slider}></span>
      </label>

      <div className={styles.content}>
        <h4>{title}</h4>
        <p>{description}</p>
      </div>
    </div>
  );
};

export default AutomationToggle;
