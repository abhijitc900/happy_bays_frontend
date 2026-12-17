// import { useEffect, useRef, useState } from "react";
// import styles from "./form.module.css";

// function useClickOutside(
//   ref: React.RefObject<HTMLDivElement | null>,
//   callback: () => void,
// ) {
//   useEffect(() => {
//     const handler = (event: MouseEvent) => {
//       if (ref.current && !ref.current.contains(event.target as Node)) {
//         callback();
//       }
//     };

//     document.addEventListener("mousedown", handler);

//     return () => {
//       document.removeEventListener("mousedown", handler);
//     };
//   }, [ref, callback]);
// }

// const getItem = (options: any, name: string) =>
//   options
//     .flatMap((group: any) => group.items)
//     .find((item: any) => item.name === name);

// function PackageSelector({
//   value,
//   onChange,
//   options,
//   placeholder,
//   showCheckbox = false,
// }: {
//   value: string[];
//   onChange: (v: string[]) => void;
//   options: {
//     group: string;
//     items: {
//       color: string;
//       name: string;
//       price: number;
//     }[];
//   }[];
//   placeholder: string;
//   showCheckbox?: boolean;
// }) {
//   console.log('Field ^^^^', value)
//   const [open, setOpen] = useState(false);
//   const [search, setSearch] = useState("");

//   const ref = useRef<HTMLDivElement>(null);

//   useClickOutside(ref, () => {
//     setOpen(false);
//     setSearch(""); // reset search on close
//   });

//   return (
//     <div ref={ref} className={styles.packageSelect}>
//       <div
//         className={styles.packageInput}
//         onClick={() => setOpen((prev) => !prev)}
//       >
//         {value?.map((item) => {
//           const option = getItem(options, item);
//           return (
//           <span key={item} className={styles.tag}>
//             <span
//               className={styles.dot}
//               style={{
//                 backgroundColor: option.color,
//                 marginRight: 5
//               }}
//             />
//             {item}
//             <button
//               type="button"
//               onClick={(e) => {
//                 e.stopPropagation();
//                 onChange(value.filter((x) => x !== item));
//               }}
//             >
//               ×
//             </button>
//           </span>
//         )})}

//         {!value.length && (
//           <span className={styles.placeholder}>{placeholder}</span>
//         )}
//       </div>

//       {open && (
//         <div className={styles.dropdown}>
//           <input
//             className={styles.search}
//             placeholder="Search packages..."
//             value={search}
//             onChange={(e) => setSearch(e.target.value)}
//             onClick={(e) => e.stopPropagation()}
//           />

//           {options.map((group) => {
//             const items = group.items.filter((x) =>
//               x.name.toLowerCase().includes(search.toLowerCase()),
//             );

//             if (!items.length) return null;

//             return (
//               <div key={group.group}>
//                 <div className={styles.groupTitle}>{group.group}</div>

//                 {items.map((item) => {
//                   const selected = value.includes(item.name);

//                   return (
//                     <div
//                       key={item.name}
//                       className={styles.option}
//                       onClick={() => {
//                         onChange(
//                           selected
//                             ? value.filter((x) => x !== item.name)
//                             : [...value, item.name],
//                         );
//                       }}
//                     >
//                       <div className={styles.optionLeft}>
//                         {showCheckbox && (
//                           <input type="checkbox" checked={selected} readOnly />
//                         )}

//                         <span
//                           className={styles.dot}
//                           style={{
//                             backgroundColor: item.color,
//                           }}
//                         />

//                         {item.name}
//                       </div>

//                       <div>
//                         {item.price === 0 ? "Free" : `$${item.price}.00`}

//                         {selected && <span className={styles.check}>✓</span>}
//                       </div>
//                     </div>
//                   );
//                 })}
//               </div>
//             );
//           })}

//           <div className={styles.footer}>
//             <span>{value.length} selected</span>

//             <button type="button" onClick={() => onChange([])}>
//               Clear all
//             </button>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }

// export default PackageSelector;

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

const getItem = (options: any, id: number) =>
  options
    .flatMap((group: any) => group.items)
    .find((item: any) => item.id === id);

function PackageSelector({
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
    <div ref={ref} className={styles.packageSelect}>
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
                      onClick={() => {
                        onChange(
                          selected
                            ? value.filter((x) => x !== item.id)
                            : [...value, item.id],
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
