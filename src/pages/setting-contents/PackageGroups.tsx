import { useEffect, useState } from "react";
import { apiCallWithToken } from "../../axios/apiCall";
import styles from "./settings.module.css";
import { Edit2, Trash2, GripVertical } from "lucide-react";
import ConfirmModal from "../../components/modal/ConfirmationModal";
import PackageGroupForm from "./PackageGroupForm";
import PageLoader from "../../components/loader/PageLoader";
import { toast } from "sonner";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";

type ModalInfoProps = {
  groupId: number;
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

const skeletonRows = Array.from({ length: 8 });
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

const getGroupName = (group: any) => group.group_name ?? group.name ?? "";

const getGroupColorObject = (group: any) => {
  return (
    group.color ||
    group.mast_color ||
    group.master_color ||
    group.color_data ||
    null
  );
};

const getGroupColorCode = (group: any) => {
  const colorObj = getGroupColorObject(group);

  if (typeof colorObj === "object" && colorObj !== null) {
    return colorObj.color_code || colorObj.hex || "#1a2c5b";
  }

  return group.color_code || group.mast_color_code || group.hex || "#1a2c5b";
};

const getGroupColorName = (group: any) => {
  const colorObj = getGroupColorObject(group);

  if (typeof colorObj === "object" && colorObj !== null) {
    return colorObj.color_name || colorObj.name || "";
  }

  return group.color_name || group.mast_color_name || String(group.color || "");
};

const getGroupColorId = (group: any) => {
  const colorObj = getGroupColorObject(group);

  if (typeof colorObj === "object" && colorObj !== null) {
    return colorObj.id;
  }

  return group.mast_color_id || group.color_id;
};

export default function PackageGroups() {
  const [groups, setGroups] = useState<any[]>([]);
  const [serviceTabs, setServiceTabs] = useState<ServiceTab[]>([]);
  const [typeTabs, setTypeTabs] = useState<PackageTypeTab[]>([]);

  const [activeServiceId, setActiveServiceId] = useState<number | null>(null);
  const [activeTypeId, setActiveTypeId] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [tabsLoading, setTabsLoading] = useState(false);
  const [formData, setFormData] = useState<any>({});
  const [formMode, setFormMode] = useState<"add" | "edit">("add");
  const [modalInfo, setModalInfo] = useState<ModalInfoProps>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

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
      setTimeout(() => setTabsLoading(false), 600);
    }
  };

  const fetchPackageGroups = async (signal?: AbortSignal) => {
    if (activeServiceId === null || activeTypeId === null) return;

    setLoading(true);

    try {
      const res = await apiCallWithToken({
        url: `/package-groups?per_page=100&service_id=${activeServiceId}&package_type_id=${activeTypeId}`,
        signal,
      });

      if (!res.success) {
        window.alert("Failed to fetch package groups");
        return;
      }

      const sortedData = (res.data || []).sort(
        (a: any, b: any) =>
          Number(a.sort_order || 0) - Number(b.sort_order || 0),
      );

      setGroups(sortedData);
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error fetching package groups", error);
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
        url: "/package-groups/reorder",
        method: "POST",
        data: {
          items: newOrder.map((item, index) => ({
            id: item.id,
            sort_order: index + 1,
          })),
        },
      });

      if (!res.success) {
        window.alert("Failed to reorder package groups");
        fetchPackageGroups();
      }
    } catch (error) {
      console.error("Failed to reorder package groups", error);
      fetchPackageGroups();
    }
  };

  const handleDragStart = (index: number) => {
    setDragIndex(index);
  };

  const handleDrop = (dropIndex: number) => {
    if (dragIndex === null || dragIndex === dropIndex) {
      setDragIndex(null);
      return;
    }

    const newOrder = [...groups];
    const [draggedItem] = newOrder.splice(dragIndex, 1);

    newOrder.splice(dropIndex, 0, draggedItem);

    setGroups(newOrder);
    setDragIndex(null);
    syncOrder(newOrder);
  };

  const handleEditClick = (group: any) => {
    setFormMode("edit");

    setFormData({
      group_id: group.id,
      mast_service_id: group.mast_service_id ?? group.service_id,
      mast_package_type_id: group.mast_package_type_id ?? group.package_type_id,
      group_name: group.group_name ?? group.name,
      mast_color_id: getGroupColorId(group),
    });
  };

  const handleDeleteClick = (row: any) => {
    setModalInfo({
      groupId: row.id,
      isOpen: true,
    });
  };

  const handleSave = async (values: any) => {
    try {
      const res = await apiCallWithToken({
        url:
          formMode === "edit"
            ? `/package-groups/${formData.group_id}`
            : "/package-groups",
        method: formMode === "edit" ? "PUT" : "POST",
        data: {
          mast_service_id: String(values.mast_service_id),
          mast_package_type_id: String(values.mast_package_type_id),
          group_name: values.group_name,
          mast_color_id: String(values.mast_color_id),
        },
      });

      if (!res.success) {
        throw res;
      }

      setFormData({});
      setFormMode("add");
      toast.success(res.message);
      fetchPackageGroups();
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        const firstError = Object.values(apiErrors)[0];

        toast.error(
          Array.isArray(firstError) ? firstError[0] : String(firstError),
        );
      }
      throw error;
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
        url: `/package-groups/${modalInfo?.groupId}`,
        method: "DELETE",
      });

      if (!res.success) {
        return;
      }
      toast.success(res.message);
      fetchPackageGroups();
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        const firstError = Object.values(apiErrors)[0];

        toast.error(
          Array.isArray(firstError) ? firstError[0] : String(firstError),
        );
      }
      throw error;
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

    fetchPackageGroups(controller.signal);

    return () => {
      controller.abort();
    };
  }, [activeServiceId, activeTypeId]);

  return (
    <>
      <div className="row gx-2 gx-xl-3">
        {/* <PageLoader loading={loading} /> */}
        <div className="col-xl-9 col-lg-9 col-md-9 col-sm-6 col-12 package-col">
          <main className={styles.employeeContent}>
            <div className={styles.packageGroupHeaderOuter}>
              <div className={styles.packageGroupHeader}>
                <div className="d-flex flex-column flex-xl-row gap-2 gap-xl-3">
                  <h3 className="align-self-xl-center">Package <br />Groups</h3>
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
                  <div className="align-self-xl-end">
                  {tabsLoading ? (
                    <Skeleton width={90} height={18} />
                  ) : (
                    <span className={styles.dragHint}>Drag rows to <br />reorder</span>
                  )}
                </div>
                </div>
                
              </div>
              
            </div>

            <div className={styles.packageGroupListCard}>
              {loading || tabsLoading ? (
                skeletonRows.map((_, index) => (
                  <div
                    key={index}
                    className={styles.packageGroupRow}
                    style={{ pointerEvents: "none" }}
                  >
                    {/* Drag Handle */}
                    <div className={styles.dragHandle}>
                      <Skeleton circle width={16} height={16} />
                    </div>

                    {/* Color Dot */}
                    <Skeleton circle width={18} height={18} />

                    {/* Group Name */}
                    <div style={{ flex: 1, marginLeft: 12 }}>
                      <Skeleton width="60%" height={18} />
                    </div>

                    {/* Color Name */}
                    <div style={{ width: 120 }}>
                      <Skeleton width="80%" height={18} />
                    </div>

                    {/* Action Icons */}
                    <div
                      className={styles.actionIcons}
                      style={{ display: "flex", gap: 12 }}
                    >
                      <Skeleton circle width={18} height={18} />
                      <Skeleton circle width={18} height={18} />
                    </div>
                  </div>
                ))
              ) : groups.length === 0 ? (
                <div className={styles.emptyState}>No package groups found</div>
              ) : (
                groups.map((group, index) => (
                  <div
                    key={group.id}
                    className={`${styles.packageGroupRow} ${
                      dragIndex === index ? styles.packageGroupRowDragging : ""
                    }`}
                    draggable
                    onDragStart={() => handleDragStart(index)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => handleDrop(index)}
                    onDragEnd={() => setDragIndex(null)}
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
                      style={{ background: getGroupColorCode(group) }}
                    />

                    <strong className={styles.packageGroupName}>
                      {getGroupName(group)}
                    </strong>

                    <span className={styles.packageGroupColorName}>
                      {getGroupColorName(group)}
                    </span>

                    <div className={styles.actionIcons}>
                      <Edit2 size={15} onClick={() => handleEditClick(group)} />
                      <Trash2 size={15} onClick={() => handleDeleteClick(group)} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </main>
        </div>
        <div className="col-xl-3 col-lg-3 col-md-3 col-sm-6 col-12 add-package-col">
          <aside className={styles.employeeFormCard}>
            <PackageGroupForm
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
          title="Delete Package Group?"
          message="You will not be able to recover this package group data!"
          onConfirm={confirmDelete}
          onCancel={handleCancelModal}
        />
      )}
    </>
  );
}
