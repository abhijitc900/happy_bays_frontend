import { useEffect, useState } from "react";
import Employees from "./setting-contents/Employees";
import Packages from "./setting-contents/Packages";
import VehicleModels from "./setting-contents/VehicleModels";
import VehicleMakes from "./setting-contents/VehicleMakes";
import { apiCallWithToken } from "../axios/apiCall";
import PricingTiers from "./setting-contents/PricingTiers";
import PackageGroups from "./setting-contents/PackageGroups";
import EventManager from "./setting-contents/EventManager";
import {
  Package,
  Tag,
  CreditCard,
  Car,
  Layers,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { useRole } from "../hooks/useRole";

type MenuType =
  | "Packages"
  | "Package Groups"
  | "Pricing Tiers"
  | "Vehicle Makes"
  | "Vehicle Models"
  | "Event Manager"
  | "Employees";

const packages = [
  ["red", "Economy Detail", "$199.00"],
  ["red", "Executive Detail", "$279.00"],
  ["red", "Presidential Restore", "$379.00"],
  ["navy", "Bronze Detailing", "$179.00"],
  ["navy", "Silver Detailing", "$199.00"],
  ["navy", "Gold Detailing", "$279.00"],
  ["navy", "Platinum Detailing", "$379.00"],
];

export default function Settings() {
    const { isEmployee } = useRole();
   console.log("isEmployee", isEmployee);
  const [activeMenu, setActiveMenu] = useState<MenuType>("Packages");
  const [type, setType] = useState("Base");
  const [masterServices, setMasterServices] = useState([]);

  const renderContent = () => {
    switch (activeMenu) {
      case "Packages":
        return <Packages />;

      case "Package Groups":
        return <PackageGroups />;

      case "Employees":
         return isEmployee ? null : <Employees />;

      case "Pricing Tiers":
        return <PricingTiers />;

      case "Vehicle Makes":
        return <VehicleMakes />;

      case "Vehicle Models":
        return <VehicleModels />;

      case "Event Manager":
        return <EventManager />;

      default:
        return null;
    }
  };
  

  const settingMenus: { icon: React.ReactNode; name: MenuType }[] = [
    { icon: <Package size={16} />, name: "Packages" },
    { icon: <Tag size={16} />, name: "Package Groups" },
    { icon: <CreditCard size={16} />, name: "Pricing Tiers" },
    { icon: <Car size={16} />, name: "Vehicle Makes" },
    { icon: <Layers size={16} />, name: "Vehicle Models" },
    { icon: <SlidersHorizontal size={16} />, name: "Event Manager" },
    { icon: <Users size={16} />, name: "Employees" },
  ];
  const visibleMenus = settingMenus.filter(
    ({ name }) => !(isEmployee && name === "Employees"),
  );

  const fetchMasterServices = async () => {
    try {
      let masterData = null;
      const raw_master = localStorage.getItem("master-services");
      if (raw_master) {
        const parsed = JSON.parse(raw_master);
        masterData = parsed;
      } else {
        const res = await apiCallWithToken({ url: "/master-services" });

        if (!res.success) {
          return;
        }
        masterData = res.data;
        localStorage.setItem("master-services", JSON.stringify(res.data));
      }

      setMasterServices(masterData);
    } catch (error) {
      console.error("Error fetching vehicles", error);
    }
  };

  useEffect(() => {
    fetchMasterServices();
  }, []);

  return (
    <section className="page active">
      <div className="row gx-2 gx-xl-3">
        <div className="col-xl-2 col-lg-2 col-md-3 col-sm-6 col-12 setting-nav-col mb-3 mb-md-0">
          <aside className="settings-menu card">
            <strong>SETTINGS</strong>
            <div className="d-flex gap-1 gap-sm-0 flex-wrap">
              {visibleMenus.map(({ icon, name }) => (
                <button
                  key={name}
                  className={activeMenu === name ? "active" : ""}
                  onClick={() => setActiveMenu(name)}
                  type="button"
                >
                  <span className="aside-icon">{icon}</span>
                  <span className="aside-label">{name}</span>
                </button>
              ))}
            </div>
          </aside>
        </div>
        <div className="col-xl-10 col-lg-10 col-md-10 col-sm-6 col-12 setting-content-col">
          {renderContent()}
        </div>
      </div>
    </section>
  );
}
