import { useEffect, useState } from "react";
import styles from "./invoiceModal.module.css";
import { Loader2 } from "lucide-react";

type ModalDetails = {
  appointmentId: number;
  customerName: string;
  appointmentCode: string;
  carDetails: string;
  serviceType: string;
  packages: any[];
  totalCost: number;
  upgrade_packages: any[];
  next_invoice_code:number;
};
interface GenerateInvoiceModalProps {
  info: ModalDetails;
  isOpen: boolean;
  loading: boolean;
  infoDataLoading?: boolean;
  onClose?: () => void;
  onSubmit?: (values: any) => void;
}

export default function GenerateInvoiceModal({
  info,
  isOpen = false,
  loading = false,
  infoDataLoading = false,
  onClose,
  onSubmit,
}: GenerateInvoiceModalProps) {
  const [subTotal, setSubTotal] = useState(info?.totalCost);
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">(
    "PERCENTAGE",
  );
  const [discount, setDiscount] = useState("0");
  const [carColor, setCarColor] = useState("");
  const [plateNo, setPlateNo] = useState("");

  const discountAmount =
    discountType === "PERCENTAGE"
      ? info.totalCost * (Number(discount) / 100)
      : Number(discount);

  const gst = Number((subTotal * 0.05).toFixed(2));

  const total = Number((subTotal + gst).toFixed(2));

  useEffect(() => {
    let subtotal = info.totalCost;

    if (discountType === "PERCENTAGE") {
      subtotal = info.totalCost * (1 - Number(discount) / 100);
    } else {
      subtotal = info.totalCost - Number(discount);
    }

    if (subtotal < 0) subtotal = 0;

    setSubTotal(Number(subtotal.toFixed(2)));
  }, [discount, discountType, info.totalCost]);

  const handleSubmit = () => {
    onSubmit?.({
      appt_id: info.appointmentId,
      discount_type: discountType,
      discount_value: Number(discount),
      gst_percent: 5,
      car_color: carColor,
      car_plate_no: plateNo,
    });
  };

  if (!isOpen) return null;

  return (
    <div className={styles.overlay}>
      <div className={styles.modal}>
        {/* Header */}
        <div className={styles.header}>
          <div>
            <h2>Generate Invoice</h2>
            <p>Invoice #{info?.next_invoice_code} will be assigned</p>
          </div>

          <button type="button" className={styles.closeBtn} onClick={onClose}>
            ×
          </button>
        </div>

        {/* Body */}
        {infoDataLoading ? (
          <div className={styles.loaderContainer}>
            <Loader2 size={36} className={styles.loader} />
            <p>Loading details...</p>
          </div>
        ) : (
          <div className={styles.body}>
            {/* Service */}
            <div className={styles.serviceBox}>
              <p>
                <span>{info?.customerName}</span>
                <span>{info?.appointmentCode}</span>
                <span>{info?.carDetails || "—"}</span>
              </p>
              <span className={styles.serviceTag}>DETAILING</span>
            </div>

            {/* Packages */}
            <div className={styles.section}>
              <label>PACKAGES</label>

              {info?.packages?.length > 0 ? (
                info.packages.map((pkg: any, index: number) => (
                  <div
                    className={`${styles.summaryRow} py-1`}
                    key={`package-${index}`}
                  >
                    <span>{pkg.pck_name}</span>
                    <span>${Number(pkg.pck_cost || 0).toFixed(2)}</span>
                  </div>
                ))
              ) : (
                <p className={styles.emptyText}>
                  No packages on this appointment
                </p>
              )}

              {info?.upgrade_packages?.length > 0 &&
                info.upgrade_packages.map((upgrade: any, index: number) => (
                  <div
                    className={`${styles.summaryRow} py-1`}
                    key={`upgrade-${index}`}
                  >
                    <span>Package Upgrade For {upgrade.pricing_tier_name}</span>
                    <span>
                      ${Number(upgrade.pricing_tier_price || 0).toFixed(2)}
                    </span>
                  </div>
                ))}
            </div>

            <hr />

            {/* Totals */}
            <div className={styles.summary}>
              <div className={styles.summaryRow}>
                <span>Subtotal</span>
                <span>${Number(info?.totalCost || 0).toFixed(2)}</span>
              </div>

              <div className={styles.summaryRow}>
                <span className={styles.discountLabel}>
                  Discount
                  <div className={styles.discountSwitch}>
                    <button
                      type="button"
                      className={`${styles.typeBtn} ${
                        discountType === "PERCENTAGE"
                          ? styles.typeBtnActive
                          : ""
                      }`}
                      onClick={() => setDiscountType("PERCENTAGE")}
                    >
                      %
                    </button>

                    <button
                      type="button"
                      className={`${styles.typeBtn} ${
                        discountType === "FIXED" ? styles.typeBtnActive : ""
                      }`}
                      onClick={() => setDiscountType("FIXED")}
                    >
                      $
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={discount}
                    inputMode="numeric"
                    onKeyDown={(e) => {
                      if (["e", "E", "+", "-"].includes(e.key)) {
                        e.preventDefault();
                      }
                    }}
                    // onChange={(e) => {
                    //   let value = e.target.value;
                    //   value = value.replace(/\D/g, "");
                    //   value = value.slice(0, discountType === "PERCENTAGE" ? 2 : 4);
                    //   value = value.replace(/^0+(?=\d)/, "");
                    //   setDiscount(value);
                    // }}
                    onChange={(e) => {
                      let value = e.target.value;

                      // Allow only digits and one decimal point
                      value = value.replace(/[^0-9.]/g, "");
                      value = value.replace(/(\..*)\./g, "$1");

                      if (discountType === "PERCENTAGE") {
                        // Max: 99.99
                        const match = value.match(
                          /^(\d{0,2})(?:\.(\d{0,2})?)?/,
                        );
                        value = match
                          ? match[1] +
                            (match[2] !== undefined ? "." + match[2] : "")
                          : "";
                      } else {
                        // Max: 9999.99
                        const match = value.match(
                          /^(\d{0,4})(?:\.(\d{0,2})?)?/,
                        );
                        value = match
                          ? match[1] +
                            (match[2] !== undefined ? "." + match[2] : "")
                          : "";
                      }

                      // Remove leading zeros (except 0.xx)
                      value = value.replace(/^0+(?=\d)/, "");

                      setDiscount(value);
                    }}
                    className={styles.discountInput}
                  />
                </span>

                <span>
                  {Number(discount) > 0
                    ? `-$${discountAmount?.toFixed(2)}`
                    : "$0.00"}
                </span>
              </div>

              <div className={styles.summaryRow}>
                <span>GST (5%)</span>
                <span>${gst.toFixed(2)}</span>
              </div>

              <div className={`${styles.summaryRow} ${styles.totalRow}`}>
                <strong>Total</strong>
                <strong className={styles.totalAmount}>
                  ${total.toFixed(2)}
                </strong>
              </div>
            </div>

            <hr />

            {/* Vehicle */}
            <div className={styles.field}>
              <label>CAR COLOR</label>

              <input
                type="text"
                placeholder="e.g. Black"
                onChange={(e) => setCarColor(e.target.value)}
              />
            </div>

            <div className={styles.field}>
              <label>PLATE #</label>

              <input
                type="text"
                placeholder="e.g. ABC 123"
                onChange={(e) => setPlateNo(e.target.value)}
              />

              <small>
                Optional — from the work order. Helps identify the vehicle.
              </small>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className={styles.footer}>
          <button className={styles.cancelBtn} onClick={onClose}>
            Cancel
          </button>

          <button
            className={styles.createBtn}
            onClick={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 size={16} className={styles.spinner} />
                Creating...
              </>
            ) : (
              "Create Invoice"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
