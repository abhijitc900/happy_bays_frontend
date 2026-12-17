import styles from "./messaging.module.css";

type TemplateEditorProps = {
  title: string;
  placeholders: string[];
  value: string;
  preview: string;
  onChange: (value: string) => void;
};

const TemplateEditor = ({
  title,
  placeholders,
  value,
  preview,
  onChange,
}: TemplateEditorProps) => {
  const insertPlaceholder = (placeholder: string) => {
    const token = `{${placeholder}}`;

    if (value && !value.endsWith(" ")) {
      onChange(`${value} ${token}`);
    } else {
      onChange(`${value}${token}`);
    }
  };

  return (
    <div className={styles.templateCard}>
      <label className={styles.title}>{title}</label>

      <textarea
        rows={4}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={styles.textarea}
      />

      <div className={styles.badges}>
        {placeholders.map((item) => (
          <button
            key={item}
            type="button"
            className={styles.badge}
            onClick={() => insertPlaceholder(item)}
          >
            {`{${item}}`}
          </button>
        ))}
      </div>

      <label className={styles.previewTitle}>LIVE PREVIEW</label>

      <div className={styles.preview}>{preview}</div>
    </div>
  );
};

export default TemplateEditor;
