import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import styles from "./settings.module.css";
import { apiCallWithToken } from "../../axios/apiCall";

const schema = z.object({
  mast_service_id: z.coerce.number().min(1, "Service is required."),
  mast_package_type_id: z.coerce.number().min(1, "Package type is required."),
  group_name: z.string().min(2, "The group name field is required."),
  mast_color_id: z.coerce.number().min(1, "Handling color is required."),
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

interface PackageGroupFormProps {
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

const normalizeServices = (items: any[]): Option[] =>
  items
    .map((item) => ({
      id: Number(item.id ?? item.mast_service_id ?? item.service_id),
      name: item.name ?? item.title ?? item.service_name,
    }))
    .filter((item) => item.id && item.name);

const normalizeTypes = (items: any[]): Option[] =>
  items
    .map((item) => ({
      id: Number(item.id ?? item.mast_package_type_id ?? item.package_type_id),
      name: item.name ?? item.title ?? item.type_name,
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

export default function PackageGroupForm({
  mode = "add",
  defaultValues,
  onSave,
  onCancel,
}: PackageGroupFormProps) {
  const isEdit = mode === "edit";

  const [services, setServices] = useState<Option[]>([]);
  const [types, setTypes] = useState<Option[]>([]);
  const [colors, setColors] = useState<ColorOption[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(false);

  const initialValues = useMemo<FormInput>(
    () => ({
      mast_service_id: defaultValues?.mast_service_id ?? services[0]?.id ?? 0,
      mast_package_type_id:
        defaultValues?.mast_package_type_id ?? types[0]?.id ?? 0,
      group_name: defaultValues?.group_name ?? "",
      mast_color_id: defaultValues?.mast_color_id ?? colors[0]?.id ?? 0,
    }),
    [defaultValues, services, types, colors],
  );

  const {
    register,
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

  const fetchOptions = async (signal?: AbortSignal) => {
    setOptionsLoading(true);

    try {
      const [servicesRes, typesRes, colorsRes] = await Promise.all([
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
      ]);

      setServices(normalizeServices(getArrayData(servicesRes)));
      setTypes(normalizeTypes(getArrayData(typesRes)));
      setColors(normalizeColors(getArrayData(colorsRes)));
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error fetching form options", error);
      }
    } finally {
      setOptionsLoading(false);
    }
  };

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

  const onSubmit = async (data: FormData) => {
    try {
      await onSave(data);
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

  const selectedType = Number(watch("mast_package_type_id"));
  const selectedColorId = Number(watch("mast_color_id"));

  const selectedColorName =
    colors.find((item) => item.id === selectedColorId)?.name ?? "Color";

  const inp = (hasError: boolean) =>
    `${styles.input} ${hasError ? styles.inputError : ""}`;

  return (
    <>
      <h2 className={styles.title}>{isEdit ? "Edit Group" : "Add Group"}</h2>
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
            <Label required>TYPE (BASE / ADD-ON)</Label>
            <div className={styles.roleGroup}>
              {types.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  className={`${styles.roleBtn} flex-fill ${
                    selectedType === type.id ? styles.roleBtnActiveRed : ""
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
            <Label required>GROUP NAME</Label>
            <input
              className={inp(!!errors.group_name)}
              placeholder="e.g. Interior Packages"
              {...register("group_name")}
            />
            <FieldError message={errors.group_name?.message} />
          </div>

          <div>
            <Label required>HEADING COLOR</Label>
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
              {selectedColorName} — This Colors The Group Heading Text
            </p>

            <FieldError message={errors.mast_color_id?.message} />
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
    </>
  );
}
