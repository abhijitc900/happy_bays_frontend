import { useEffect, useState } from "react";
import { apiCallWithToken } from "../axios/apiCall";

export type VehicleMake = { id: number; make_name: string };
export type ServiceType = {
  service_id: number;
  service_name: string;
  default_brand?: { id: number; brand_name?: string } | null;
};
export type VehicleModel = { id: number; model_name: string };
export type PricingTier = { id: number; tier_name: string };
export type InvoiceBrand = { id: number; brand_name: string };

export type PackageGroup = {
  group: string;
  items: {
    id: number;
    name: string;
    color: string;
    price: number;
  }[];
};

const COLORS = [
  "#1A2C5B",
  "#C8102E",
  "#E8621F",
  "#1F8A70",
  "#6B46C1",
  "#D97706",
];

const mapPackages = (packages: any[]): PackageGroup[] => {
  const groups: Record<string, any[]> = {};

  packages.forEach((pkg) => {
    const group = pkg.group_name || "OTHER";

    if (!groups[group]) {
      groups[group] = [];
    }

    groups[group].push({
      id: pkg.id,
      name: pkg.package_name,
      price: Number(pkg.package_price ?? 0),
      color: COLORS[Object.keys(groups).length % COLORS.length],
    });
  });

  return Object.entries(groups).map(([group, items]) => ({
    group,
    items,
  }));
};

export function useAppointmentOptions(
  makeId: number | null,
  serviceId: number,
) {
  const [serviceTypes, setSrviceTypes] = useState<ServiceType[]>([]);
  const [makes, setMakes] = useState<VehicleMake[]>([]);
  const [models, setModels] = useState<VehicleModel[]>([]);
  const [tiers, setTiers] = useState<PricingTier[]>([]);
  const [brands, setBrands] = useState<InvoiceBrand[]>([]);
  const [basePackages, setBasePackages] = useState<PackageGroup[]>([]);
  const [addonPackages, setAddonPackages] = useState<PackageGroup[]>([]);
  const [packageGroups, setPackageGroups] = useState<any[]>([]);
  const [loadingMakes, setLoadingMakes] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);

  // Fetch makes, tiers, brands, packages once
  useEffect(() => {
    const fetchStatic = async () => {
      setLoadingMakes(true);
      try {
        const [serviceTypeRes, makesRes, tiersRes, brandsRes, pkgsRes] =
          await Promise.all([
            apiCallWithToken({ url: "master-services" }),
            apiCallWithToken({ url: "vehicle-lists" }),
            apiCallWithToken({ url: "pricing-tiers?per_page=100" }),
            apiCallWithToken({ url: "invoice-brands" }),
            apiCallWithToken({ url: "packages?per_page=100" }),
          ]);

        if (serviceTypeRes.success)
          setSrviceTypes(
            serviceTypeRes.data?.data || serviceTypeRes.data || [],
          );

        if (makesRes.success)
          setMakes(makesRes.data?.data ?? makesRes.data ?? []);
        if (tiersRes.success)
          setTiers(tiersRes.data?.data ?? tiersRes.data ?? []);
        if (brandsRes.success) setBrands(brandsRes.data ?? []);
        if (pkgsRes.success) {
          const groups = pkgsRes.data ?? [];
          setPackageGroups(groups);
        }
      } catch (e) {
        console.error("Failed to fetch appointment options", e);
      } finally {
        setLoadingMakes(false);
      }
    };
    fetchStatic();
  }, []);

  useEffect(() => {
    const serviceGroups = packageGroups.filter(
      (g: any) => g.mast_service_id === serviceId,
    );

    setBasePackages(
      serviceGroups
        .filter((g: any) => g.mast_package_type_id === 1)
        .map((g: any) => ({
          group: g.group_name,
          items: g.packages.map((p: any) => ({
            id: p.id,
            name: p.package_name,
            price: Number(p.package_price),
            color: p.color?.color_code ?? g.color?.color_code ?? "#c8102e",
          })),
        })),
    );

    setAddonPackages(
      serviceGroups
        .filter((g: any) => g.mast_package_type_id === 2)
        .map((g: any) => ({
          group: g.group_name,
          items: g.packages.map((p: any) => ({
            id: p.id,
            name: p.package_name,
            price: Number(p.package_price),
            color: p.color?.color_code ?? g.color?.color_code ?? "#1a2c5b",
          })),
        })),
    );
  }, [packageGroups, serviceId]);

  // Fetch models when make changes
  useEffect(() => {
    if (!makeId) {
      setModels([]);
      return;
    }
    const fetchModels = async () => {
      setLoadingModels(true);
      try {
        const res = await apiCallWithToken({
          url: `vehicle-model-list/${makeId}`,
        });
        setModels(res.data?.data ?? res.data ?? []);
      } catch (e) {
        console.error("Failed to fetch models", e);
      } finally {
        setLoadingModels(false);
      }
    };
    fetchModels();
  }, [makeId]);

  return {
    serviceTypes,
    makes,
    models,
    tiers,
    brands,
    basePackages,
    addonPackages,
    loadingMakes,
    loadingModels,
  };
}
