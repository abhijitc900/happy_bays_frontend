import { useEffect, useState } from "react";
import CustomTable, {
  type Pagination,
} from "../../components/table/CustomTable";
import { apiCallWithToken } from "../../axios/apiCall";
import styles from "./settings.module.css";
import { Edit2, Trash2, Search } from "lucide-react";
import ConfirmModal from "../../components/modal/ConfirmationModal";
import useDebounce from "../../hooks/useDebounce";
import VehicleModelForm from "./VehicleModelsForm";
import PageLoader from "../../components/loader/PageLoader";
import { toast } from "sonner";
import VehicleMakeForm from "./VehicleMakeForm";
import { useRole } from "../../hooks/useRole";

type ModalInfoProps = {
  makeId: number;
  isOpen: boolean;
  message?: string;
  modalTitle?: string;
  modalMessage?: string;
} | null;

export default function VehicleMakes() {
  const { isAdmin } = useRole();
  const [makes, setMakes] = useState<any[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    currentPage: 1,

    lastPage: 100,

    perPage: 15,

    total: 0,

    from: 1,

    to: 15,

    links: [],
  });
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState<any>({});
  const [makeOptions, setMakeOptions] = useState([]);
  const [formMode, setFormMode] = useState<"add" | "edit">("add");
  const [search, setSearch] = useState("");
  const [modalInfo, setModalInfo] = useState<ModalInfoProps>(null);
  const debouncedSearch = useDebounce(search, 500);

  const fetchVehicleModels = async (page = 1, signal?: AbortSignal) => {
    setLoading(true);

    try {
      const res = await apiCallWithToken({
        url: `vehicles?per_page=15&page=${page}&make_id=&search=${debouncedSearch}`,
        signal,
      });

      if (!res.success) {
        window.alert("Failed to fetch makes");

        return;
      }

      setMakes(res.data?.data || []);

      const { data, ...rest } = res.data || {};
      // console.log("REssssss", rest);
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
        console.error("Error fetching makes", error);
      }
    } finally {
      setTimeout(() => setLoading(false), 600);
    }
  };

  const populateMakeOptions = async (controller: AbortController) => {
    try {
      const res = await apiCallWithToken({
        url: "/vehicle-lists",
        signal: controller.signal,
      });

      if (!res.success) {
        return;
      }
      const data = res.data;
      const options = data?.map(
        (_dt: { make_id: number; make_name: string }) => ({
          label: _dt.make_name,
          value: _dt.make_id,
        }),
      );

      setMakeOptions(options);
    } catch (error) {
      console.error("Error fetching vehicles", error);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    setTimeout(() => {
      populateMakeOptions(controller);
    }, 1500);

    return () => controller.abort();
  }, []);

  const handleEditClick = async (make: any) => {
    // console.log("Edit", make);
    const editValues = {
      mode_id: make.make_id,
      make: make.make_name,
      status: make.make_status == 1 ? "Y" : "N",
    };
    setFormMode("edit");
    setFormData(editValues);

    // try {
    //   const res = await apiCallWithToken({
    //     url: `vehicle/${make.make_id}`,
    //   });
    //   if (!res.success) {
    //     return;
    //   }
    //   console.log("RESSSSSSSSSSS", res);
    //   setFormMode("edit");
    //   const { data } = res || {};
    //   setFormData({
    //     mode_id: data.model_id,
    //     make: data.make_id,
    //     status: data.model_status == 1 ? "Y" : "N",
    //   });
    // } catch (error) {}
  };

  const handleDeleteClick = (row: any) => {
    // console.log(row);
    setModalInfo({
      makeId: row.make_id,
      isOpen: true,
      modalTitle: 'Delete Make?'
    });
  };

  const columns = [
    {
      key: "make",
      label: "Make",
      width: "260px",
      sortable: true,
      render: (row: any) => row.make_name,
      sortValue: (row: any) => row.make_name,
    },
    {
      key: "published",
      label: "Published",
      width: "260px",
      sortable: true,
      sortValue: (row: any) => row.make_status,
      render: (row: any) => {
        const isPublished = row.make_status == 1;
        return (
          <span
            className={`${styles.badge} ${isPublished ? styles.badgePublished : styles.badgeDraft}`}
            onClick={() => toggleStatus(row)}
          >
            {isPublished ? "Published" : "Draft"}
          </span>
        );
      },
    },
    {
      key: "actions",
      label: "Options",
      render: (row: any) => {
        return (
          <div className={styles.actionIcons}>
            <Edit2 size={15} onClick={() => handleEditClick(row)} />
            {isAdmin && <Trash2 size={15} onClick={() => handleDeleteClick(row)} />}
          </div>
        );
      },
    },
  ];

  const handleSave = async (values: any) => {
    // console.log("Values ^^^^", values, formData, formMode);

    setLoading(true);
    try {
      const config = {
        url: formMode == "edit" ? `/vehicles/${formData.mode_id}` : "/vehicles",
        method: formMode == "edit" ? "PUT" : "POST",
        data: {
          make_name: values?.make,
          make_status: values?.status == "Y" ? 1 : 0,
        },
      };
      //   console.log("Config ^^^^", config);
      const res = await apiCallWithToken(config as any);

      if (!res.success) {
        toast.error(res.message);
        return;
      }

      setFormData({});
      setFormMode("add");
      toast.success(res.message);
      fetchVehicleModels(pagination.currentPage);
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
      setLoading(false);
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
        url: `/vehicles/${modalInfo?.makeId}`,
        method: "DELETE",
      });

      if (!res.success) {
        window.alert("Falied to delete employee");
        return;
      }
      setModalInfo(null);
      fetchVehicleModels(pagination.currentPage);
    } catch (error) {
      console.error("Falied to delete employee", error);
    }
  };

  const toggleStatus = async (row: any) => {
    // console.log('row', row)

    try {
      const res = await apiCallWithToken({
        url: `/vehicles/${row?.make_id}`,
        method: "PUT",
        data: {
          make_name: row.make_name,
          make_status: row.make_status == 0 ? 1 : 0,
        },
      });

      if (!res.success) {
        return;
      }
      toast.success(res.message);
      fetchVehicleModels(pagination.currentPage);
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        const firstError = Object.values(apiErrors)[0];

        toast.error(
          Array.isArray(firstError) ? firstError[0] : String(firstError),
        );
      }
      console.error("Falied to delete employee", error);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchVehicleModels(1, controller.signal);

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
                <h3>Vehicle Makes</h3>
                <label className={styles.employeeSearch}>
                  <span><Search size={16} /></span>
                  <input
                    type="search"
                    placeholder="Search vehicle makes..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className={styles.employeeTableCard}>
              <CustomTable
                columns={columns}
                data={makes}
                loading={loading}
                pagination={pagination}
                totalLabel="makes"
                onPageChange={(page) => fetchVehicleModels(page)}
              />
            </div>
          </main>
        </div>
        <div className="col-xl-3 col-lg-3 col-md-3 col-sm-6 col-12 add-package-col">
          <aside className={styles.employeeFormCard}>
            <VehicleMakeForm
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
          title={modalInfo.modalTitle}
          message={modalInfo.modalMessage}
          onConfirm={confirmDelete}
          onCancel={handleCancelModal}
        />
      )}
    </>
  );
}
