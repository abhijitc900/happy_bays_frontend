import { useEffect, useRef, useState } from "react";
import styles from "./form.module.css";

function useClickOutside(
  ref: React.RefObject<HTMLDivElement | null>,
  callback: () => void,
) {
  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        callback();
      }
    };

    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [ref, callback]);
}

type Item = { id: number; color: string; name: string; price: number };
type Group = { group: string; items: Item[] };

const getItem = (options: Group[], id: number) =>
  options.flatMap((group) => group.items).find((item) => item.id === id);

// Light tinted background + border, text uses the same color as the dot
const getTagStyle = (color: string): React.CSSProperties => ({
  color: color,
  backgroundColor: `color-mix(in srgb, ${color} 12%, white)`,
  borderColor: `color-mix(in srgb, ${color} 35%, white)`,
});

function PackageSelector({
  value,
  onChange,
  options,
  placeholder,
  showCheckbox = false,
}: {
  value: number[];
  onChange: (v: number[]) => void;
  options: Group[];
  placeholder: string;
  showCheckbox?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const ref = useRef<HTMLDivElement>(null);

  useClickOutside(ref, () => {
    setOpen(false);
    setSearch("");
  });

  return (
    <div ref={ref} className={styles.packageSelect}>
      <div
        className={styles.packageInput}
        onClick={() => setOpen((prev) => !prev)}
      >
        {value.map((id) => {
          const option = getItem(options, id);
          if (!option) return null;

          return (
            <span
              key={id}
              className={styles.tag}
              style={getTagStyle(option.color)}
            >
              <span
                className={styles.dot}
                style={{ backgroundColor: option.color }}
              />

              {option.name}

              <button
                type="button"
                aria-label={`Remove ${option.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(value.filter((x) => x !== id));
                }}
              >
                ×
              </button>
            </span>
          );
        })}

        {!value.length && (
          <span className={styles.placeholder}>{placeholder}</span>
        )}
      </div>

      {open && (
        <div className={styles.dropdown}>
          <input
            className={styles.search}
            placeholder="Search packages..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClick={(e) => e.stopPropagation()}
          />

          {options.map((group) => {
            const items = group.items.filter((item) =>
              item.name.toLowerCase().includes(search.toLowerCase()),
            );

            if (!items.length) return null;

            return (
              <div key={group.group}>
                <div className={styles.groupTitle}>{group.group}</div>

                {items.map((item) => {
                  const selected = value.includes(item.id);

                  return (
                    <div
                      key={item.id}
                      className={styles.option}
                      onClick={() =>
                        onChange(
                          selected
                            ? value.filter((x) => x !== item.id)
                            : [...value, item.id],
                        )
                      }
                    >
                      <div className={styles.optionLeft}>
                        {showCheckbox && (
                          <input type="checkbox" checked={selected} readOnly />
                        )}

                        <span
                          className={styles.dot}
                          style={{ backgroundColor: item.color }}
                        />

                        {item.name}
                      </div>

                      <div>
                        {item.price === 0
                          ? "Free"
                          : `$${item.price?.toFixed(2)}`}

                        {selected && <span className={styles.check}>✓</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}

          <div className={styles.footer}>
            <span>{value.length} selected</span>

            <button type="button" onClick={() => onChange([])}>
              Clear all
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default PackageSelector;