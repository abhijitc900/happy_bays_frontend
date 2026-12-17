import { useEffect, useState } from "react";
import { Edit2, Trash2, GripVertical, CheckIcon, Search } from "lucide-react";
import { apiCallWithToken } from "../../axios/apiCall";
import styles from "./settings.module.css";
import ConfirmModal from "../../components/modal/ConfirmationModal";
import PackagesForm from "./PackagesForm";
import PageLoader from "../../components/loader/PageLoader";
import useDebounce from "../../hooks/useDebounce";
import { toast } from "sonner";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import { useRole } from "../../hooks/useRole";

type ModalInfoProps = {
  packageId: number;
  isOpen: boolean;
} | null;

type ServiceTab = {
  key: string;
  service_id: number;
};

type PackageTypeTab = {
  key: string;
  package_type_id: number;
};

const skeletonRows = Array.from({ length: 6 });
const serviceSkeletons = Array.from({ length: 4 });
const typeSkeletons = Array.from({ length: 3 });

const getArrayData = (res: any) => {
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

const normalizeServices = (items: any[]): ServiceTab[] =>
  items
    .map((item) => ({
      service_id: Number(item.id ?? item.service_id ?? item.mast_service_id),
      key: item.name ?? item.title ?? item.service_name,
    }))
    .filter((item) => item.service_id && item.key);

const normalizePackageTypes = (items: any[]): PackageTypeTab[] =>
  items
    .map((item) => ({
      package_type_id: Number(
        item.id ?? item.package_type_id ?? item.mast_package_type_id,
      ),
      key: item.name ?? item.title ?? item.type_name ?? item.package_type_name,
    }))
    .filter((item) => item.package_type_id && item.key);

const getPackageName = (item: any) => item.package_name ?? "";

const getPackagePrice = (item: any) => {
  const { package_price } = item || {};
  if (package_price == 0 || package_price == "0" || package_price == "0.00")
    return "Free";

  return package_price ? `$${Number(package_price)?.toFixed(2)}` : "Free";
};

const getPackageColorCode = (item: any) => {
  const color = item.color;

  if (typeof color === "object" && color !== null) {
    return color.color_code ?? "#1a2c5b";
  }

  return item.color_code ?? "#1a2c5b";
};

const getGroupColorCode = (group: any) => {
  const color = group.color;

  if (typeof color === "object" && color !== null) {
    return color.color_code ?? "#1a2c5b";
  }

  return group.color_code ?? "#1a2c5b";
};

export default function Packages() {
  const { isAdmin } = useRole();
  const [packageGroups, setPackageGroups] = useState<any[]>([]);
  const [serviceTabs, setServiceTabs] = useState<ServiceTab[]>([]);
  const [typeTabs, setTypeTabs] = useState<PackageTypeTab[]>([]);

  const [activeServiceId, setActiveServiceId] = useState<number | null>(null);
  const [activeTypeId, setActiveTypeId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [tabsLoading, setTabsLoading] = useState(false);
  const [formMode, setFormMode] = useState<"add" | "edit">("add");
  const [formData, setFormData] = useState<any>({});
  const [modalInfo, setModalInfo] = useState<ModalInfoProps>(null);
  const debouncedSearch = useDebounce(search);

  const [dragInfo, setDragInfo] = useState<{
    groupId: number;
    index: number;
  } | null>(null);

  const fetchTabs = async (signal?: AbortSignal) => {
    setTabsLoading(true);

    try {
      const [servicesRes, typesRes] = await Promise.all([
        apiCallWithToken({
          url: "/master-services",
          signal,
        }),
        apiCallWithToken({
          url: "/package-types",
          signal,
        }),
      ]);

      const services = normalizeServices(getArrayData(servicesRes));
      const types = normalizePackageTypes(getArrayData(typesRes));

      setServiceTabs(services);
      setTypeTabs(types);

      setActiveServiceId(services[0]?.service_id ?? null);
      setActiveTypeId(types[0]?.package_type_id ?? null);
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error fetching tabs", error);
      }
    } finally {
      if (!signal?.aborted) {
        setTabsLoading(false);
      }
    }
  };

  const fetchPackages = async (search: string, signal?: AbortSignal) => {
    setLoading(true);

    try {
      const query = new URLSearchParams({
        per_page: "100",
        search,
      });

      if (activeServiceId !== null) {
        query.set("service_id", String(activeServiceId));
      }

      if (activeTypeId !== null) {
        query.set("package_type_id", String(activeTypeId));
      }

      const res = await apiCallWithToken({
        url: `/packages?${query.toString()}`,
        signal,
      });

      if (!res.success) {
        window.alert("Failed to fetch packages");
        return;
      }

      const groups = res.data || [];

      const sortedGroups = groups
        .map((group: any) => ({
          ...group,
          packages: [...(group.packages || [])].sort(
            (a: any, b: any) =>
              Number(a.sort_order || 0) - Number(b.sort_order || 0),
          ),
        }))
        .sort(
          (a: any, b: any) =>
            Number(a.sort_order || 0) - Number(b.sort_order || 0),
        );

      setPackageGroups(sortedGroups);
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error fetching packages", error);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  };

  const syncOrder = async (newOrder: any[]) => {
    try {
      const res = await apiCallWithToken({
        url: "/packages/reorder",
        method: "POST",
        data: {
          items: newOrder.map((item, index) => ({
            id: item.id,
            sort_order: index + 1,
          })),
        },
      });

      if (!res.success) {
        window.alert("Failed to reorder packages");
        fetchPackages(debouncedSearch);
      }
    } catch (error) {
      console.error("Failed to reorder packages", error);
      fetchPackages(debouncedSearch);
    }
  };

  const handleDrop = (groupId: number, dropIndex: number) => {
    if (!dragInfo || dragInfo.groupId !== groupId) {
      setDragInfo(null);
      return;
    }

    const updatedGroups = packageGroups.map((group) => {
      if (group.id !== groupId) return group;

      const newPackages = [...(group.packages || [])];
      const [draggedItem] = newPackages.splice(dragInfo.index, 1);

      newPackages.splice(dropIndex, 0, draggedItem);

      return {
        ...group,
        packages: newPackages,
      };
    });

    setPackageGroups(updatedGroups);
    setDragInfo(null);

    const targetGroup = updatedGroups.find((group) => group.id === groupId);

    syncOrder(targetGroup?.packages || []);
  };

  const handleEditClick = (item: any) => {
    // console.log("Edit ^^^^^", item);
    setFormMode("edit");

    setFormData({
      package_id: item.id,
      mast_service_id: item.mast_service_id,
      mast_package_type_id: item.mast_package_type_id,
      mast_package_group_id: item.mast_package_group_id ?? "",
      mast_color_id: item.mast_color_id,
      package_name: item.package_name,
      package_price: item.package_price,
      price_tier_status: Number(item.price_tier_status ?? 0),
      package_pricing_tiers: item.package_pricing_tiers ?? [],
      status: Number(item.status ?? 1),
    });
  };

  const handleDeleteClick = (item: any) => {
    setModalInfo({
      packageId: item.id,
      isOpen: true,
    });
  };

  const handleSave = async (values: any) => {
    try {
      const res = await apiCallWithToken({
        url:
          formMode === "edit"
            ? `/packages/${formData.package_id}`
            : "/packages",
        method: formMode === "edit" ? "PUT" : "POST",
        data: {
          mast_service_id: String(values.mast_service_id),
          mast_package_type_id: String(values.mast_package_type_id),
          mast_package_group_id: String(values.mast_package_group_id),
          mast_color_id: String(values.mast_color_id),
          package_name: values.package_name,
          package_price: String(values.package_price),
          price_tier_status: Number(values.price_tier_status),
          package_pricing_tiers: values.package_pricing_tiers || [],
          status: Number(values.status),
        },
      });

      if (!res.success) {
        throw res;
      }
      toast.success(res.message || "Saved successfully!");
      setFormData({});
      setFormMode("add");
      fetchPackages(debouncedSearch);
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        const firstError = Object.values(apiErrors)[0];

        toast.error(
          Array.isArray(firstError) ? firstError[0] : String(firstError),
        );
      }
      throw error
    }
  };

  const handleCancel = () => {
    setFormData({});
    setFormMode("add");
  };

  const handleCancelModal = () => {
    setModalInfo(null);
  };

  const confirmDelete = async () => {
    try {
      const res = await apiCallWithToken({
        url: `/packages/${modalInfo?.packageId}`,
        method: "DELETE",
      });

      if (!res.success) {
        window.alert("Failed to delete package");
        return;
      }
      toast.success(res.message);
      fetchPackages(debouncedSearch);
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        const firstError = Object.values(apiErrors)[0];

        toast.error(
          Array.isArray(firstError) ? firstError[0] : String(firstError),
        );
      }
    } finally {
      setModalInfo(null);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchTabs(controller.signal);

    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    fetchPackages(debouncedSearch, controller.signal);

    return () => {
      controller.abort();
    };
  }, [activeServiceId, activeTypeId, debouncedSearch]);

  return (
      <>
      {/* <PageLoader loading={loading || tabsLoading} /> */}
      <div className="row gx-2 gx-xl-3">
        <div className="col-xl-9 col-lg-9 col-md-9 col-sm-6 col-12 package-col">
          <main className={styles.employeecontent}>
            <div className={styles.packageGroupHeaderOuter}>
              <div className={styles.packageGroupHeader}>
                <div className="d-flex flex-column flex-xl-row gap-2 gap-xl-3">
                  <h3 className="align-self-lg-center">Packages</h3>
                  <div className={styles.tabGroup}>
                    {tabsLoading
                      ? serviceSkeletons.map((_, index) => (
                          <Skeleton
                            key={index}
                            width={50}
                            height={20}
                            borderRadius={20}
                            style={{ marginRight: 10 }}
                          />
                        ))
                      : serviceTabs.map((tab) => (
                          <button
                            key={tab.service_id}
                            className={
                              activeServiceId === tab.service_id
                                ? styles.tabActive
                                : styles.tab
                            }
                            onClick={() => setActiveServiceId(tab.service_id)}
                            type="button"
                          >
                            {tab.key}
                          </button>
                        ))}
                  </div>
                  <div className="d-flex gap-2 gap-md-3">
                    <div className={styles.tabGroup}>
                      {tabsLoading
                        ? typeSkeletons.map((_, index) => (
                            <Skeleton
                              key={index}
                              width={50}
                              height={20}
                              borderRadius={20}
                              style={{ marginRight: 10 }}
                            />
                          ))
                        : typeTabs.map((tab) => (
                            <button
                              key={tab.package_type_id}
                              className={
                                activeTypeId === tab.package_type_id
                                  ? styles.tabActive
                                  : styles.tab
                              }
                              onClick={() => setActiveTypeId(tab.package_type_id)}
                              type="button"
                            >
                              {tab.key}
                            </button>
                          ))}
                    </div>
                  </div>
                </div>
                <div className="d-inline-flex gap-2 align-self-end align-items-center">
                  {tabsLoading ? (
                      <Skeleton width={90} height={18} borderRadius={8} />
                    ) : (
                      <label className={styles.employeeSearch}>
                        <span><Search size={18} /></span>
                        <input
                          type="search"
                          placeholder="Search..."
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                        />
                      </label>
                    )}
                  {tabsLoading ? (
                    <Skeleton width={90} height={18} />
                  ) : (
                    <span className={styles.dragHint}>Drag rows to reorder</span>
                  )}{" "}
                </div>
              </div>
            </div>

            {loading || tabsLoading ? (
              <div className={styles.packageListScroll}>
                {Array.from({ length: 3 }).map((_, groupIndex) => (
                  <section key={groupIndex} className={styles.packageListGroup}>
                    {/* Group Header */}
                    <div className={styles.packageListGroupHead}>
                      <Skeleton width={180} height={22} />
                      <Skeleton width={80} height={18} />
                    </div>

                    {/* Package Rows */}
                    {skeletonRows.map((_, index) => (
                      <div
                        key={index}
                        className={styles.packageGroupRow}
                        style={{ pointerEvents: "none" }}
                      >
                        <div className={styles.dragHandle}>
                          <Skeleton circle width={16} height={16} />
                        </div>

                        <Skeleton circle width={18} height={18} />

                        <div style={{ flex: 1, marginLeft: 12 }}>
                          <Skeleton width="70%" height={18} />
                        </div>

                        <div style={{ width: 90 }}>
                          <Skeleton width="80%" height={18} />
                        </div>

                        <div
                          className={styles.actionIcons}
                          style={{ display: "flex", gap: 12 }}
                        >
                          <Skeleton circle width={16} height={16} />
                          <Skeleton circle width={16} height={16} />
                          <Skeleton circle width={16} height={16} />
                        </div>
                      </div>
                    ))}
                  </section>
                ))}
              </div>
            ) : packageGroups.length === 0 ? (
              <div className={styles.packageGroupListCard}>
                <div className={styles.emptyState}>No packages found</div>
              </div>
            ) : (
              <div className={styles.packageListScroll}>
                {packageGroups.map((group) => (
                  <section key={group.id} className={styles.packageListGroup}>
                    <div className={styles.packageListGroupHead}>
                      <h4 style={{ color: getGroupColorCode(group) }}>
                        {group.group_name}
                      </h4>
                      <span>
                        {group.packages_count ?? group.packages?.length ?? 0}{" "}
                        packages
                      </span>
                    </div>

                    {group.packages && group.packages.length > 0 ? (
                      group.packages.map((item: any, index: number) => (
                        <div
                          key={item.id}
                          className={`${styles.packageGroupRow} ${
                            dragInfo?.groupId === group.id &&
                            dragInfo?.index === index
                              ? styles.packageGroupRowDragging
                              : ""
                          }`}
                          draggable
                          onDragStart={() =>
                            setDragInfo({
                              groupId: group.id,
                              index,
                            })
                          }
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={() => handleDrop(group.id, index)}
                          onDragEnd={() => setDragInfo(null)}
                        >
                          <button
                            type="button"
                            className={styles.dragHandle}
                            aria-label="Drag row"
                          >
                            <GripVertical size={16} />
                          </button>

                          <span
                            className={styles.colorDot}
                            style={{ background: getPackageColorCode(item) }}
                          />

                          <strong className={styles.packageGroupName}>
                            {getPackageName(item)}
                          </strong>

                          <span className={styles.packageGroupColorName}>
                            {getPackagePrice(item)}
                          </span>

                          <div className={styles.actionIcons}>
                            <CheckIcon size={12} color="#10B981" />
                            <Edit2
                              size={12}
                              className={styles.editIcon}
                              onClick={() => handleEditClick(item)}
                            />
                            {isAdmin && <Trash2
                              size={12}
                              className={styles.deleteIcon}
                              onClick={() => handleDeleteClick(item)}
                            />}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className={styles.emptyState}>
                        No packages in this group yet
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </main>
        </div>
        <div className="col-xl-3 col-lg-3 col-md-3 col-sm-6 col-12 add-package-col">
          <aside className={styles.employeeFormCard}>
            <PackagesForm
              mode={formMode}
              defaultValues={formData}
              onSave={handleSave}
              onCancel={handleCancel}
            />
          </aside>
        </div>
      </div>

      {modalInfo && modalInfo.isOpen && (
        <ConfirmModal
          open={modalInfo.isOpen}
          title="Delete Package?"
          message="You will not be able to recover this package data!"
          confirmText="Yes, Delete"
          cancelText="Cancel"
          onConfirm={confirmDelete}
          onCancel={handleCancelModal}
        />
      )}
    </>
  );
}
