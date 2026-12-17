import { useEffect, useMemo, useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import styles from "./settings.module.css";
import { apiCallWithToken } from "../../axios/apiCall";

const pricingTierSchema = z.object({
  mast_pricing_tier_id: z.coerce.number().min(1, "Pricing tier is required."),
  pricing_tier_price: z.coerce.number().min(0, "Price is required."),
});

const schema = z.object({
  mast_service_id: z.coerce.number().min(1, "Service is required."),
  mast_package_type_id: z.coerce.number().min(1, "Package type is required."),
  mast_package_group_id: z.coerce.number().optional(),
  mast_color_id: z.coerce.number().min(1, "Item dot color is required."),
  package_name: z.string().min(2, "Package name is required."),
  package_price: z.coerce.number().min(0, "Price is required.").optional(),
  price_tier_status: z.coerce.number(),
  package_pricing_tiers: z.array(pricingTierSchema).optional(),
  status: z.coerce.number(),
});

type FormInput = z.input<typeof schema>;
type FormData = z.output<typeof schema>;

type Option = {
  id: number;
  name: string;
};

type ColorOption = {
  id: number;
  name: string;
  hex: string;
};

type PricingTierOption = {
  id: number;
  name: string;
  baselinePrice: number;
};

interface PackageFormProps {
  mode?: "add" | "edit";
  defaultValues?: Partial<FormInput>;
  onSave: (data: FormData) => Promise<void>;
  onCancel?: () => void;
}

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className={styles.fieldError}>{message}</p> : null;

const Label = ({
  children,
  required = false,
}: {
  children: React.ReactNode;
  required?: boolean;
}) => (
  <span className={styles.label}>
    {children}
    {required && <span className={styles.required}> *</span>}
  </span>
);

const getArrayData = (res: any) => {
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

const normalizeOptions = (items: any[]): Option[] =>
  items
    .map((item) => ({
      id: Number(
        item.id ??
          item.mast_service_id ??
          item.service_id ??
          item.mast_package_type_id ??
          item.package_type_id ??
          item.mast_package_group_id ??
          item.package_group_id,
      ),
      name:
        item.name ??
        item.title ??
        item.service_name ??
        item.type_name ??
        item.group_name ??
        item.package_group_name,
    }))
    .filter((item) => item.id && item.name);

const normalizeColors = (items: any[]): ColorOption[] =>
  items
    .map((item) => ({
      id: Number(item.id ?? item.mast_color_id),
      name: item.color_name ?? item.name ?? "Color",
      hex: item.color_code ?? item.hex ?? item.color,
    }))
    .filter((item) => item.id && item.hex);

const normalizePricingTiers = (items: any[]): PricingTierOption[] =>
  items
    .map((item) => ({
      id: Number(item.id ?? item.mast_pricing_tier_id),
      name: item.tier_name ?? item.name ?? item.title,
      baselinePrice: Number(item.baseline_price ?? 0),
    }))
    .filter((item) => item.id && item.name);

export default function PackagesForm({
  mode = "add",
  defaultValues,
  onSave,
  onCancel,
}: PackageFormProps) {
  const isEdit = mode === "edit";

  const [services, setServices] = useState<Option[]>([]);
  const [types, setTypes] = useState<Option[]>([]);
  const [groups, setGroups] = useState<Option[]>([]);
  const [colors, setColors] = useState<ColorOption[]>([]);
  const [pricingTiers, setPricingTiers] = useState<PricingTierOption[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [groupsLoading, setGroupsLoading] = useState(false);

  const buildPricingTiers = () =>
  pricingTiers.map((tier) => {
    const saved = defaultValues?.package_pricing_tiers?.find(
      (t) => Number(t.mast_pricing_tier_id) === tier.id,
    );

    return {
      mast_pricing_tier_id: tier.id,
      pricing_tier_price:
        saved?.pricing_tier_price ?? (isEdit ? 0 : tier.baselinePrice),
    };
  });


  const initialValues = useMemo<FormInput>(
    () => ({
      mast_service_id: defaultValues?.mast_service_id ?? services[0]?.id ?? 0,
      mast_package_type_id:
        defaultValues?.mast_package_type_id ?? types[0]?.id ?? 0,
      mast_package_group_id: defaultValues?.mast_package_group_id ?? "",
      mast_color_id: defaultValues?.mast_color_id ?? colors[0]?.id ?? 0,
      package_name: defaultValues?.package_name ?? "",
      package_price: defaultValues?.package_price ?? 0,
      price_tier_status: defaultValues?.price_tier_status ?? 0,
      package_pricing_tiers:
  Number(defaultValues?.price_tier_status) === 1 && pricingTiers.length > 0
    ? buildPricingTiers()
    : [],
      status: defaultValues?.status ?? 1,
    }),
    [defaultValues, services, types, colors],
  );

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, any, FormData>({
    resolver: zodResolver(schema),
    defaultValues: initialValues,
  });

  const { fields, append, replace } = useFieldArray({
    control,
    name: "package_pricing_tiers",
  });

  const selectedServiceId = Number(watch("mast_service_id"));
  const selectedTypeId = Number(watch("mast_package_type_id"));
  const selectedColorId = Number(watch("mast_color_id"));
  const priceTierStatus = Number(watch("price_tier_status"));
  const status = Number(watch("status"));

  const fetchOptions = async (signal?: AbortSignal) => {
    setOptionsLoading(true);

    try {
      const [servicesRes, typesRes, colorsRes, pricingTiersRes] =
        await Promise.all([
          apiCallWithToken({
            url: "/master-services",
            signal,
          }),
          apiCallWithToken({
            url: "/package-types",
            signal,
          }),
          apiCallWithToken({
            url: "/colors",
            signal,
          }),
          apiCallWithToken({
            url: "/pricing-tiers",
            signal,
          }),
        ]);

      setServices(normalizeOptions(getArrayData(servicesRes)));
      setTypes(normalizeOptions(getArrayData(typesRes)));
      setColors(normalizeColors(getArrayData(colorsRes)));
      setPricingTiers(normalizePricingTiers(getArrayData(pricingTiersRes)));
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error fetching package form options", error);
      }
    } finally {
      setOptionsLoading(false);
    }
  };

  const fetchGroups = async (serviceId: number, typeId: number) => {
    if (!serviceId || !typeId) {
      setGroups([]);
      return;
    }

    setGroupsLoading(true);

    try {
      const res = await apiCallWithToken({
        url: `/package-groups-by-service?service_id=${serviceId}&package_type_id=${typeId}`,
      });

      setGroups(normalizeOptions(getArrayData(res)));
    } catch (error) {
      console.error("Error fetching package groups", error);
      setGroups([]);
    } finally {
      setGroupsLoading(false);
    }
  };

  // const buildDefaultPricingTiers = () =>
  //   pricingTiers.map((tier) => ({
  //     mast_pricing_tier_id: tier.id,
  //     pricing_tier_price: tier.baselinePrice,
  //   }));

  useEffect(() => {
    const controller = new AbortController();

    fetchOptions(controller.signal);

    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);

  useEffect(() => {
    if (defaultValues?.mast_package_group_id && groups.length > 0) {
      setValue(
        "mast_package_group_id",
        Number(defaultValues.mast_package_group_id),
        { shouldValidate: false },
      );
    }
  }, [groups, defaultValues, setValue]);

  useEffect(() => {
    fetchGroups(selectedServiceId, selectedTypeId);
  }, [selectedServiceId, selectedTypeId]);

  useEffect(() => {
    if (
      priceTierStatus === 1 &&
      fields.length === 0 &&
      pricingTiers.length > 0
    ) {
      replace(buildPricingTiers());
    }
  }, [priceTierStatus, pricingTiers]);

  const onSubmit = async (data: FormData) => {
    // console.log("Dataaaa", data);
    try {
      await onSave({
        ...data,
        mast_package_group_id: data.mast_package_group_id || ("" as any),
        package_pricing_tiers:
          Number(data.price_tier_status) === 1
            ? data.package_pricing_tiers || []
            : [],
      });
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        Object.entries(apiErrors).forEach(([field, messages]) => {
          setError(field as keyof FormData, {
            type: "server",
            message: Array.isArray(messages)
              ? String(messages[0])
              : String(messages),
          });
        });
      }
    }
  };

  const selectedColorName =
    colors.find((item) => item.id === selectedColorId)?.name ?? "Color";

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  return (
    <div className="w-100 h-100">
      <h2 className={styles.title}>
        {isEdit ? "Edit Package" : "Add Package"}
      </h2>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className={styles.fieldGroup}>
          <div>
            <Label required>SERVICE</Label>
            <select
              className={inp(!!errors.mast_service_id)}
              {...register("mast_service_id")}
              disabled={optionsLoading}
            >
              <option value={0}>Select service</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </select>
            <FieldError message={errors.mast_service_id?.message} />
          </div>

          <div>
            <Label required>TYPE</Label>
            <div className={styles.roleGroup}>
              {types.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  className={`${styles.roleBtn} flex-fill ${
                    selectedTypeId === type.id ? styles.roleBtnActiveRed : ""
                  }`}
                  disabled={optionsLoading}
                  onClick={() =>
                    setValue("mast_package_type_id", type.id, {
                      shouldValidate: true,
                    })
                  }
                >
                  {type.name}
                </button>
              ))}
            </div>
            <FieldError message={errors.mast_package_type_id?.message} />
          </div>

          <div>
            <Label>GROUP (OPTIONAL)</Label>
            <select
              className={inp(!!errors.mast_package_group_id)}
              {...register("mast_package_group_id")}
              disabled={groupsLoading}
            >
              <option value={""}>— No group / Ungrouped —</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </select>
            <small className={styles.helpText}>
              Groups are managed in Settings → Groups
            </small>
            <FieldError message={errors.mast_package_group_id?.message} />
          </div>

          <div>
            <Label required>ITEM DOT COLOR</Label>
            <div className={styles.colorGrid}>
              {colors.map((color) => (
                <button
                  key={color.id}
                  type="button"
                  className={`${styles.colorSwatch} ${
                    selectedColorId === color.id ? styles.colorSwatchActive : ""
                  }`}
                  style={{ background: color.hex }}
                  disabled={optionsLoading}
                  onClick={() =>
                    setValue("mast_color_id", color.id, {
                      shouldValidate: true,
                    })
                  }
                  aria-label={color.name}
                />
              ))}
            </div>
            <p className={styles.colorHint}>
              {selectedColorName} Dot · Independent Of Group Heading Color
            </p>
            <FieldError message={errors.mast_color_id?.message} />
          </div>

          <div>
            <Label required>PACKAGE NAME</Label>
            <input
              className={inp(!!errors.package_name)}
              placeholder="e.g. Gold Detailing"
              {...register("package_name")}
            />
            <FieldError message={errors.package_name?.message} />
          </div>

          <div>
            <Label>PRICE REGULAR</Label>
            <input
              type="number"
              step="0.01"
              className={inp(!!errors.package_price)}
              placeholder="0.00"
              onKeyDown={(e) => {
                if (["e", "E", "+", "-"].includes(e.key)) {
                  e.preventDefault();
                }
              }}
              onInput={(e) => {
                const input = e.currentTarget;
                if (Number(input.value) < 0) {
                  input.value = "0";
                }
              }}
              {...register("package_price")}
            />
            <FieldError message={errors.package_price?.message} />
          </div>

          <div>
            <Label required>VEHICLE-SIZE UPCHARGES</Label>

            <div className="form-check d-inline-flex gap-3">
              <label>
                <input
                  type="radio"
                  className="form-check-input"
                  checked={priceTierStatus === 0}
                  onChange={() => {
                    setValue("price_tier_status", 0, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    replace([]);
                  }}
                />
                <span>No</span>
              </label>

              <label>
                <input
                  type="radio"
                  className="form-check-input"
                  checked={priceTierStatus === 1}
                  onChange={() => {
                    setValue("price_tier_status", 1, {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                    replace(buildPricingTiers());
                  }}
                />
                <span>Yes</span>
              </label>
            </div>
          </div>

          {priceTierStatus === 1 && (
            <div className={styles.upchargeList}>
              {fields.map((field, index) => {
                const tierId = Number(
                  watch(`package_pricing_tiers.${index}.mast_pricing_tier_id`),
                );

                const tierName =
                  pricingTiers.find((tier) => tier.id === tierId)?.name ||
                  `Tier ${index + 1}`;

                return (
                  <div key={field.id} className={styles.upchargeRow}>
                    <span>{tierName}</span>
                    <b>+$</b>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      {...register(
                        `package_pricing_tiers.${index}.pricing_tier_price`,
                      )}
                    />
                  </div>
                );
              })}

              <p className={styles.upchargeHelp}>
                Charged as a separate “Package Upgrade” line on the invoice.
                Leave blank for no upcharge at that size.
              </p>
            </div>
          )}

          <div>
            <Label required>PUBLISHED</Label>
            <div className="form-check d-inline-flex gap-3">
              <label>
                <input
                  type="radio"
                  className="form-check-input"
                  checked={status === 1}
                  onChange={() =>
                    setValue("status", 1, {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                  }
                />
                <span>Yes</span>
              </label>

              <label>
                <input
                  type="radio"
                  className="form-check-input"
                  checked={status === 0}
                  onChange={() =>
                    setValue("status", 0, {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                  }
                />
                <span>No</span>
              </label>
            </div>
            <FieldError message={errors.status?.message} />
          </div>
        </div>

        <div className={styles.actions}>
          <button
            type="submit"
            className={styles.saveBtn}
            disabled={isSubmitting || optionsLoading}
          >
            {isSubmitting ? "Saving..." : isEdit ? "Update" : "Save"}
          </button>

          {isEdit && onCancel && (
            <button
              type="button"
              className={styles.cancelBtn}
              onClick={onCancel}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
