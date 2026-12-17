import { useEffect, useRef, useState } from "react";
import CustomTable, {
  type Pagination,
} from "../../components/table/CustomTable";
import { apiCallWithToken } from "../../axios/apiCall";
import styles from "./settings.module.css";
import { Edit2, Trash2, ArrowUp, ArrowDown, Search } from "lucide-react";
import ConfirmModal from "../../components/modal/ConfirmationModal";
import useDebounce from "../../hooks/useDebounce";
import PricingTierForm from "./PricingTierForm";
import PageLoader from "../../components/loader/PageLoader";
import { toast } from "sonner";

type ModalInfoProps = {
  tierId: number;
  isOpen: boolean;
  message?: string;
  modalTitle?: string;
  modalMessage?: string;
} | null;

export default function PricingTiers() {
  const [tiers, setTiers] = useState<any[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    currentPage: 1,
    lastPage: 100,
    perPage: 10,
    total: 0,
    from: 1,
    to: 10,
    links: [],
  });
  const [loading, setLoading] = useState(true);
  const [initialLoading, setInitialLoading] = useState<boolean>(false);
  const intialLoading = useRef(true);
  const [formData, setFormData] = useState<any>({});
  const [formMode, setFormMode] = useState<"add" | "edit">("add");
  const [search, setSearch] = useState("");
  const [modalInfo, setModalInfo] = useState<ModalInfoProps>(null);
  const debouncedSearch = useDebounce(search, 500);

  const fetchPricingTiers = async (page = 1, signal?: AbortSignal) => {
    setLoading(true);
    setInitialLoading(true);
    try {
      const res = await apiCallWithToken({
        url: `pricing-tiers?per_page=10&search=${debouncedSearch}&page=${page}`,
        signal,
      });

      if (!res.success) {
        window.alert("Failed to fetch pricing tiers");
        return;
      }

      // sort by sort_order so reorder buttons reflect correct position
      const sortedData = (res.data?.data || []).sort(
        (a: any, b: any) => a.sort_order - b.sort_order,
      );
      setTiers(sortedData);

      const { data, ...rest } = res.data || {};
      const modRest = {
        // critical dont change
        currentPage: rest.current_page,
        lastPage: rest.last_page,
        perPage: rest.per_page,
        total: rest.total,
        from: rest.from,
        to: rest.to,
        links: rest.links?.filter(
          (link: any) =>
            typeof link.page === "number" && link.label.match(/^\d+$/),
        ),
      };
      setPagination(modRest);
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error fetching pricing tiers", error);
      }
    } finally {
      setTimeout(() => setLoading(false), 600);
      if (intialLoading.current) {
        setInitialLoading(false);
        intialLoading.current = false;
      }
    }
  };

  const handleEditClick = (tier: any) => {
    const editValues = {
      tier_id: tier.id,
      tierName: tier.tier_name,
      status: tier.status == 1 ? "Y" : "N",
    };
    setFormMode("edit");
    setFormData(editValues);
  };

  const handleDeleteClick = (row: any) => {
    setModalInfo({
      tierId: row.id,
      isOpen: true,
      modalTitle: "Delete pricing tier",
    });
  };

  // Move tier up or down by one position, then sync new sort_order to API
  const moveTier = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= tiers.length) return;

    const newOrder = [...tiers];
    [newOrder[index], newOrder[targetIndex]] = [
      newOrder[targetIndex],
      newOrder[index],
    ];

    setTiers(newOrder); // optimistic update
    syncOrder(newOrder);
  };

  const syncOrder = async (newOrder: any[]) => {
    try {
      const res = await apiCallWithToken({
        url: "/pricing-tiers/reorder",
        method: "POST",
        data: {
          items: newOrder.map((item, index) => ({
            id: item.id,
            sort_order: index + 1,
          })),
        },
      });

      if (!res.success) {
        window.alert("Failed to reorder pricing tiers");
        fetchPricingTiers(pagination.currentPage); // revert on failure
      }
    } catch (error) {
      console.error("Failed to reorder pricing tiers", error);
      fetchPricingTiers(pagination.currentPage);
    }
  };

  const columns = [
    {
      key: "sort",
      label: "Order",
      width: "80px",
      render: (row: any, index: any) => (
        <div className={styles.sortBtns}>
          <button
            type="button"
            disabled={index === 0}
            onClick={() => moveTier(index, "up")}
            className={styles.sortBtn}
          >
            <ArrowUp size={12} />
          </button>
          <button
            type="button"
            disabled={index === tiers.length - 1}
            onClick={() => moveTier(index, "down")}
            className={styles.sortBtn}
          >
            <ArrowDown size={12} />
          </button>
        </div>
      ),
    },
    {
      key: "tier_name",
      label: "Tier Name",
      sortable: true,
    },
    // {
    //   key: "published",
    //   label: "Published",
    //   width: "200px",
    //   render: (row: any) => {
    //     const isPublished = row.status == 1;
    //     return (
    //       <span
    //         className={`${styles.badge} ${isPublished ? styles.badgePublished : styles.badgeDraft}`}
    //         onClick={() => toggleStatus(row)}
    //       >
    //         {isPublished ? "Published" : "Draft"}
    //       </span>
    //     );
    //   },
    // },
    {
      key: "baseline_price",
      label: "Baseline Price",
      width: "200px",
      render: (row: any) => {
        const isBase = row.is_baseline == 1;
        // console.log("Base line", isBase, row.is_baseline);
        const basePrice = row?.baseline_price || "$0";
        return isBase ? (
          <span className={`${styles.badge} ${styles.badgeBaseline}`}>
            {"Baseline - " + basePrice}
          </span>
        ) : null;
      },
    },
    {
      key: "actions",
      label: "Options",
      render: (row: any) => {
        const isBase = row.is_baseline == 1;
        return !isBase ? (
          <div className={styles.actionIcons}>
            <Edit2 size={15} onClick={() => handleEditClick(row)} />
            <Trash2 size={15} onClick={() => handleDeleteClick(row)} />
          </div>
        ) : null;
      },
    },
  ];

  const handleSave = async (values: any) => {
    try {
      const config = {
        url:
          formMode == "edit"
            ? `/pricing-tiers/${formData.tier_id}`
            : "/pricing-tiers",
        method: formMode == "edit" ? "PUT" : "POST",
        data: {
          tier_name: values?.tierName,
          status: values?.status == "Y" ? 1 : 0,
        },
      };
      const res = await apiCallWithToken(config as any);

      if (!res.success) {
        window.alert("Error...");
        return;
      }
      setFormData({});
      setFormMode("add");
      setFormData({});
      toast.success(res.message);
      fetchPricingTiers(pagination.currentPage);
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
        url: `/pricing-tiers/${modalInfo?.tierId}`,
        method: "DELETE",
      });

      if (!res.success) {
        window.alert("Failed to delete pricing tier");
        return;
      }
      toast.success(res.message);
      fetchPricingTiers(pagination.currentPage);
    } catch (error) {
      console.error("Failed to delete pricing tier", error);
    } finally {
      setModalInfo(null);
    }
  };

  const toggleStatus = async (row: any) => {
    try {
      const res = await apiCallWithToken({
        url: `/pricing-tiers/${row?.id}`,
        method: "PUT",
        data: {
          status: row.status == 0 ? 1 : 0,
        },
      });

      if (!res.success) {
        window.alert("Failed to update status");
        return;
      }
      fetchPricingTiers(pagination.currentPage);
    } catch (error) {
      console.error("Failed to update status", error);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchPricingTiers(1, controller.signal);

    return () => {
      controller.abort();
    };
  }, [debouncedSearch]);

  return (
    <>
      <div className="row gx-2 gx-xl-3">
        {/* <PageLoader loading={loading} /> */}
        <div className="col-xl-9 col-lg-9 col-md-9 col-sm-6 col-12 package-col">
          <main className={styles.employeeContent}>
            <div className={styles.packageGroupHeaderOuter}>
              <div className={styles.employeeHeader}>
                <h3>Pricing Tiers</h3>
                <label className={styles.employeeSearch}>
                  <span>
                    <Search size={16} />
                  </span>
                  <input
                    type="search"
                    placeholder="Search pricing tiers..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className={styles.employeeTableCard}>
              <CustomTable
                columns={columns}
                data={tiers}
                loading={loading}
                pagination={pagination}
                onPageChange={(page) => fetchPricingTiers(page)}
              />
            </div>
          </main>
        </div>
        <div className="col-xl-3 col-lg-3 col-md-3 col-sm-6 col-12 add-package-col">
          <aside className={styles.employeeFormCard}>
            <PricingTierForm
              mode={formMode}
              defaultValues={formData}
              onSave={handleSave}
              onCancel={handleCancel}
            />
          </aside>
        </div>
      </div>
      {modalInfo && modalInfo?.isOpen && (
        <ConfirmModal
          open={modalInfo.isOpen}
          onConfirm={confirmDelete}
          onCancel={handleCancelModal}
          title={modalInfo.modalTitle}
          message={modalInfo.modalMessage}
        />
      )}
    </>
  );
}
