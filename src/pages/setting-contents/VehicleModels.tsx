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
import { useRole } from "../../hooks/useRole";

type ModalInfoProps = {
  modelId: number;
  isOpen: boolean;
  message?: string;
  modalTitle?: string;
  modalMessage?: string;
} | null;

export default function VehicleModels() {
  const { isAdmin } = useRole();
  const [models, setModels] = useState<any[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    currentPage: 1,
    lastPage: 100,
    perPage: 15,
    total: 0,
    from: 1,
    to: 15,
    links: [],
  });
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState<any>({});
  const [makeOptions, setMakeOptions] = useState([]);
  const [formMode, setFormMode] = useState<"add" | "edit">("add");
  const [search, setSearch] = useState("");
  const [selectedMake, setSelectedMake] = useState<number | string>("");
  const [modalInfo, setModalInfo] = useState<ModalInfoProps>(null);
  const debouncedSearch = useDebounce(search, 500);

  const fetchVehicleModels = async (
    page = 1,
    makeId?: number | string,
    signal?: AbortSignal,
  ) => {
    setLoading(true);
    try {
      const res = await apiCallWithToken({
        url: `vehicle-models?per_page=15&page=${page}&make_id=${makeId}&search=${debouncedSearch}`,
        signal,
      });

      if (!res.success) {
        window.alert("Failed to fetch models");

        return;
      }

      setModels(res.data?.data || []);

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
        console.error("Error fetching models", error);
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

  const handleMakeChange = (value: any) => {
    // console.log("Value .....", value);
    setSelectedMake(value);
  };

  const handleEditClick = async (model: any) => {
    // const editValues = {
    //   mode_id: model.model_id,
    //   make: model.model_make_id,
    //   modelName: model.model_name,
    //   status: model.model_status == 1 ? "Y" : "N",
    // };
    // setFormMode("edit");
    // setFormData(editValues);

    try {
      const res = await apiCallWithToken({
        url: `vehicle-models/${model.model_id}`,
      });
      if (!res.success) {
        return;
      }
      // console.log("RESSSSSSSSSSS", res);
      setFormMode("edit");
      const { data } = res || {};
      setFormData({
        mode_id: data.model_id,
        make: data.model_make_id,
        modelName: data.model_name,
        status: data.model_status == 1 ? "Y" : "N",
      });
    } catch (error) {}
  };

  const handleDeleteClick = (row: any) => {
    // console.log(row);
    setModalInfo({
      modelId: row.model_id,
      isOpen: true,
      modalTitle: 'Delete Model?'
    });
  };

  const columns = [
    {
      key: "make",
      label: "Make",
      width: "100px",
      sortable: true,
      render: (row: any) => row.make?.make_name || "--",
      sortValue: (row: any) => row.make?.make_name,
    },

    {
      key: "model_name",
      label: "Model Name",
      sortable: true,
    },
    {
      key: "published",
      label: "Published",
      width: "200px",
      sortable: true,
      sortValue: (row: any) => row.model_status,
      render: (row: any) => {
        const isPublished = row.model_status == 1;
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
    // console.log("Values ^^^^", values, formMode);
    try {
      const config = {
        url:
          formMode == "edit"
            ? `/vehicle-models/${formData.mode_id}`
            : "/vehicle-models",
        method: formMode == "edit" ? "PUT" : "POST",
        data: {
          model_make_id: values?.make,
          model_name: values?.modelName,
          model_status: values?.status == "Y" ? 1 : 0,
        },
      };
      //   console.log("Config ^^^^", config);
      const res = await apiCallWithToken(config as any);

      if (!res.success) {
        toast.error("Error...");
        return;
      }

      setFormData({});
      setFormMode("add");
      toast.success(res.message || "Saved successfully!");
      fetchVehicleModels(pagination.currentPage, selectedMake);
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
        url: `/vehicle-models/${modalInfo?.modelId}`,
        method: "DELETE",
      });

      if (!res.success) {
        window.alert("Falied to delete employee");
        return;
      }
      setModalInfo(null);
      fetchVehicleModels(pagination.currentPage, selectedMake);
    } catch (error) {
      console.error("Falied to delete vehicle model", error);
    }
  };

  const toggleStatus = async (row: any) => {
    try {
      const res = await apiCallWithToken({
        url: `/vehicle-models/${row?.model_id}`,
        method: "PUT",
        data: {
          model_status: row.model_status == 0 ? 1 : 0,
        },
      });

      if (!res.success) {
        return;
      }
      toast.success(res.message)
      fetchVehicleModels(pagination.currentPage, selectedMake);
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        const firstError = Object.values(apiErrors)[0];

        toast.error(
          Array.isArray(firstError) ? firstError[0] : String(firstError),
        );
      }
      console.error("Falied to update status", error);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchVehicleModels(1, selectedMake, controller.signal);

    return () => {
      controller.abort();
    };
  }, [debouncedSearch, selectedMake]);

  return (
    <>
      <div className="row gx-2 gx-xl-3">
        {/* <PageLoader loading={loading} /> */}
        <div className="col-xl-9 col-lg-9 col-md-9 col-sm-6 col-12 package-col">
          <main className={styles.employeeContent}>
            <div className={styles.packageGroupHeaderOuter}>
              <div className={styles.employeeHeader}>
                <div className="d-flex gap-2 w-100 justify-content-between flex-column flex-xl-row">
                  <h3 className="align-self-xl-center">Vehicle Models</h3>
                  <div className="d-flex gap-2">
                    <label className={styles.employeeSearch}>
                      <span><Search size={16} /></span>
                      <input
                        type="search"
                        placeholder="Search vehicle models..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </label>
                    <select
                      className={styles.employeeSearch}
                      onChange={(e: any) => handleMakeChange(e.target.value)}
                    >
                      <option value={""}>All Makes</option>

                      {makeOptions?.map((make: { label: string; value: number }) => (
                        <option key={make.value} value={make.value}>
                          {make.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.employeeTableCard}>
              <CustomTable
                columns={columns}
                data={models}
                loading={loading}
                pagination={pagination}
                totalLabel="models"
                onPageChange={(page) => fetchVehicleModels(page, selectedMake)}
              />
            </div>
          </main>
        </div>
        <div className="col-xl-3 col-lg-3 col-md-3 col-sm-6 col-12 add-package-col">
          <aside className={styles.employeeFormCard}>
            <VehicleModelForm
              mode={formMode}
              defaultValues={formData}
              makeOptions={makeOptions}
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
