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

    return () => {
      document.removeEventListener("mousedown", handler);
    };
  }, [ref, callback]);
}

const getItem = (options: any[], id: number) =>
  options
    .flatMap((group: any) => group.items || [])
    .find((item: any) => Number(item.id) === Number(id));

function AddOnPackageSelector({
  value,
  onChange,
  options,
  placeholder,
  showCheckbox = false,
}: {
  value: number[];
  onChange: (v: number[]) => void;
  options: {
    group: string;
    items: {
      id: number;
      color: string;
      name: string;
      price: number;
    }[];
  }[];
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
    <div
      ref={ref}
      className={`${styles.packageSelect} ${styles.packageSelectBx}`}
    >
      <div
        className={styles.packageInput}
        onClick={() => setOpen((prev) => !prev)}
      >
        {value.map((id) => {
          const option = getItem(options, id);

          if (!option) return null;

          return (
            <span key={id} className={styles.tag}>
              <span
                className={styles.dot}
                style={{
                  backgroundColor: option.color,
                  marginRight: 5,
                }}
              />

              {option.name}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();

                  onChange(value.filter((x) => Number(x) !== Number(id)));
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
            placeholder="Filter add-ons..."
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
                  const selected = value.some(
                    (id) => Number(id) === Number(item.id),
                  );

                  return (
                    <div
                      key={item.id}
                      className={styles.option}
                      onClick={() => {
                        onChange(
                          selected
                            ? value.filter(
                                (id) => Number(id) !== Number(item.id),
                              )
                            : [...value, Number(item.id)],
                        );
                      }}
                    >
                      <div className={styles.optionLeft}>
                        {showCheckbox && (
                          <input type="checkbox" checked={selected} readOnly />
                        )}

                        <span
                          className={styles.dot}
                          style={{
                            backgroundColor: item.color,
                          }}
                        />

                        {item.name}
                      </div>

                      <div>
                        {Number(item.price) === 0
                          ? "Free"
                          : `$${Number(item.price).toFixed(2)}`}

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

export default AddOnPackageSelector;
