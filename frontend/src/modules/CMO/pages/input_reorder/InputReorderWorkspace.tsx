import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Pencil, Receipt, Trash2 } from 'lucide-react';
import type {
  Company,
  DefaultPackage,
  ExpeditionDeliveryQuote,
  Ingredient,
  Item,
  Mitra,
  PaymentPacket,
  PaymentPacketInvoice,
  PaymentPacketPayload,
  SyncPaymentPacketItemInput,
} from "@/api/client";
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  ModalPresentationContext,
  SummaryBanner,
  TextInput,
  TextareaInput,
  type DataTableColumn,
} from "@/components/ui";
import { Combobox } from "@/components/ui/shadcn/combobox";
import { getApiErrorMessage } from "@/lib/apiErrors";
import {
  useExpeditionDeliveryQuotesQuery,
  useInfiniteMitraOptionsQuery,
  usePaymentPacketWizardResource,
} from "@/lib/cmoResources";
import { useDebouncedSearch } from "@/lib/useDebouncedValue";
import { cn } from "@/lib/utils";
import { formatCapitalIdr } from "@/modules/CFO/CapitalCompanyCrudModal";
import { copyTextToClipboard } from "@/modules/CMO/copyTextToClipboard";
import {
  PaymentPacketDetailModal,
  resolveLatestPacketInvoice,
} from "@/modules/CMO/PaymentPacketDetailModal";
import {
  PaymentPacketInvoiceModal,
  formatInvoiceTimestamp,
  formatVaNumberDisplay,
  getInvoiceStatusBadgeProps,
  parseMandiriVaDisplay,
} from "@/modules/CMO/PaymentPacketInvoiceModal";
import "@/modules/CMO/pages/paket_usaha/paymentPacketWorkspace.css";

export interface CmoInputReorderWorkspaceProps {
  company: Company | null;
}

interface ReorderItemDraft {
  rowId: number;
  item_id: number;
  item_name: string;
  item_code: string;
  unit_weight: number;
  quantity: string;
  price: string;
}

interface CustomerSnapshot {
  default_package_id: number;
  nik: string;
  name: string;
  jenis_kelamin: string;
  email: string | null;
  phone_number: string;
  wa_number: string | null;
  send_address: string;
  provinsi_id: number;
  kabupaten_kota_id: number;
  kecamatan_id: number;
  kelurahan_id: number;
  latitude_longitude: string | null;
  brand_name: string | null;
  package_name: string | null;
  provinsi_name: string | null;
  kabupaten_name: string | null;
  kecamatan_name: string | null;
  kelurahan_name: string | null;
}

function buildSnapshotFromMitra(mitra: Mitra): CustomerSnapshot {
  return {
    default_package_id: Number(mitra.default_package_id),
    nik: mitra.nik,
    name: mitra.name,
    jenis_kelamin: mitra.jenis_kelamin,
    email: mitra.email ?? null,
    phone_number: mitra.phone_number,
    wa_number: mitra.wa_number ?? null,
    send_address: mitra.send_address,
    provinsi_id: Number(mitra.provinsi_id),
    kabupaten_kota_id: Number(mitra.kabupaten_kota_id),
    kecamatan_id: Number(mitra.kecamatan_id),
    kelurahan_id: Number(mitra.kelurahan_id),
    latitude_longitude: mitra.latitude_longitude ?? null,
    brand_name: mitra.default_package?.brand_name ?? null,
    package_name: mitra.default_package?.packet?.name ?? null,
    provinsi_name: mitra.provinsi?.name ?? null,
    kabupaten_name: mitra.kabupaten_kota?.name ?? null,
    kecamatan_name: mitra.kecamatan?.name ?? null,
    kelurahan_name: mitra.kelurahan?.name ?? null,
  };
}

function buildSnapshotFromPacket(packet: PaymentPacket): CustomerSnapshot {
  return {
    default_package_id: Number(packet.default_package_id),
    nik: packet.nik,
    name: packet.name,
    jenis_kelamin: packet.jenis_kelamin,
    email: packet.email ?? null,
    phone_number: packet.phone_number,
    wa_number: packet.wa_number ?? null,
    send_address: packet.send_address,
    provinsi_id: Number(packet.provinsi_id),
    kabupaten_kota_id: Number(packet.kabupaten_kota_id),
    kecamatan_id: Number(packet.kecamatan_id),
    kelurahan_id: Number(packet.kelurahan_id),
    latitude_longitude: packet.latitude_longitude ?? null,
    brand_name: packet.default_package?.brand_name ?? null,
    package_name: packet.default_package?.packet?.name ?? null,
    provinsi_name: packet.provinsi?.name ?? null,
    kabupaten_name: packet.kabupaten_kota?.name ?? null,
    kecamatan_name: packet.kecamatan?.name ?? null,
    kelurahan_name: packet.kelurahan?.name ?? null,
  };
}

interface MitraBrandGroup {
  key: string;
  label: string;
  packageIds: Set<number>;
  mitraCount: number;
}

function toBrandSlug(brandName: string): string {
  return brandName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function collectPackageItemInfo(
  packageId: number | null | undefined,
  defaultPackagesById: Map<number, DefaultPackage>,
  ingredients: Ingredient[],
  extraPackage?: DefaultPackage | null,
): { itemIds: Set<number>; fallbackItemsById: Map<number, Item> } {
  const itemIds = new Set<number>();
  const fallbackItemsById = new Map<number, Item>();

  if (packageId == null || !Number.isFinite(Number(packageId))) {
    return { itemIds, fallbackItemsById };
  }

  const targetPkgId = Number(packageId);
  const candidatePackages: DefaultPackage[] = [];
  const fromCatalog = defaultPackagesById.get(targetPkgId);
  if (fromCatalog) {
    candidatePackages.push(fromCatalog);
  }
  if (extraPackage && Number(extraPackage.id) === targetPkgId) {
    candidatePackages.push(extraPackage);
  }

  for (const pkg of candidatePackages) {
    for (const ing of pkg.ingredients ?? []) {
      const itemId = Number(ing.item_id);
      if (Number.isFinite(itemId) && itemId > 0) {
        itemIds.add(itemId);
        if (ing.item) {
          fallbackItemsById.set(itemId, ing.item);
        }
      }
    }
    if (pkg.item_packet?.item_id != null) {
      const itemId = Number(pkg.item_packet.item_id);
      if (Number.isFinite(itemId) && itemId > 0) {
        itemIds.add(itemId);
      }
    }
  }

  for (const ing of ingredients) {
    if (Number(ing.default_package_id) === targetPkgId) {
      const itemId = Number(ing.item_id);
      if (Number.isFinite(itemId) && itemId > 0) {
        itemIds.add(itemId);
        if (ing.item) {
          fallbackItemsById.set(itemId, ing.item);
        }
      }
    }
  }

  return { itemIds, fallbackItemsById };
}

export function computePacketItemsWeight(
  packet: PaymentPacket,
  itemsById?: Map<number, Item>,
): number {
  const total = (packet.items ?? []).reduce((sum, line) => {
    const qty = Number(line.quantity ?? 0);
    const weight = Number(
      line.item?.weight ?? itemsById?.get(Number(line.item_id))?.weight ?? 0,
    );
    if (!Number.isFinite(qty) || !Number.isFinite(weight)) {
      return sum;
    }
    return sum + qty * weight;
  }, 0);
  return Math.round(total * 100) / 100;
}

export function CmoInputReorderWorkspace({
  company,
}: CmoInputReorderWorkspaceProps) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, submitSearch] = useDebouncedSearch(search);
  const [sort, setSort] = useState<{
    key: "name" | "created_at";
    direction: "asc" | "desc";
  } | null>(null);

  const sortParam = sort
    ? `${sort.direction === "desc" ? "-" : ""}${sort.key},-id`
    : "-created_at,-id";

  const {
    paymentPackets,
    pageQuery,
    defaultPackages,
    expeditions,
    items,
    ingredients,
    loading,
    mutating,
    error,
    clearError,
    createPaymentPacket,
    updatePaymentPacket,
    removePaymentPacket,
    syncPaymentPacketItems,
    generatePaymentPacketInvoice,
    updatePaymentPacketInvoice,
    syncPaymentPacketInvoice,
  } = usePaymentPacketWizardResource(
    true,
    company?.id ?? null,
    null,
    null,
    debouncedSearch,
    sortParam,
    true,
  );

  const mitrasQuery = useInfiniteMitraOptionsQuery(
    company?.id ?? null,
    "",
    Boolean(company),
  );
  const {
    hasNextPage: hasMoreMitras,
    isFetchingNextPage: fetchingMoreMitras,
    fetchNextPage: fetchMoreMitras,
  } = mitrasQuery;

  useEffect(() => {
    if (hasMoreMitras && !fetchingMoreMitras) {
      void fetchMoreMitras();
    }
  }, [fetchMoreMitras, fetchingMoreMitras, hasMoreMitras]);

  const mitras = useMemo(
    () => mitrasQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [mitrasQuery.data],
  );

  // Single-screen form state
  const [editingPacket, setEditingPacket] = useState<PaymentPacket | null>(
    null,
  );
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [wizardCompleted, setWizardCompleted] = useState(false);
  const [selectedBrandKey, setSelectedBrandKey] = useState<string | null>(null);
  const [selectedMitraId, setSelectedMitraId] = useState<string>("");
  const [fallbackSnapshot, setFallbackSnapshot] =
    useState<CustomerSnapshot | null>(null);
  const [sendAddress, setSendAddress] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [waNumber, setWaNumber] = useState("");
  const [itemRows, setItemRows] = useState<ReorderItemDraft[]>([]);
  const [nextRowId, setNextRowId] = useState(1);
  const [itemSearch, setItemSearch] = useState("");
  const [itemDropdownOpen, setItemDropdownOpen] = useState(false);
  const itemSearchContainerRef = useRef<HTMLDivElement | null>(null);
  const [selectedExpeditionId, setSelectedExpeditionId] = useState<
    number | null
  >(null);
  const [generatedInvoice, setGeneratedInvoice] =
    useState<PaymentPacketInvoice | null>(null);
  const [savedPacket, setSavedPacket] = useState<PaymentPacket | null>(null);
  const [statusSyncMessage, setStatusSyncMessage] = useState<string | null>(
    null,
  );
  const [countdownLabel, setCountdownLabel] = useState<string | null>(null);
  const [copiedInvoiceField, setCopiedInvoiceField] = useState<
    "bank" | "va" | null
  >(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  // Table action modals
  const [detailPacket, setDetailPacket] = useState<PaymentPacket | null>(null);
  const [invoicePacket, setInvoicePacket] = useState<PaymentPacket | null>(
    null,
  );
  const [pendingDelete, setPendingDelete] = useState<PaymentPacket | null>(
    null,
  );

  const resetForm = useCallback(() => {
    setEditingPacket(null);
    setWizardStep(1);
    setWizardCompleted(false);
    setSelectedBrandKey(null);
    setSelectedMitraId("");
    setFallbackSnapshot(null);
    setSendAddress("");
    setPhoneNumber("");
    setWaNumber("");
    setItemRows([]);
    setNextRowId(1);
    setItemSearch("");
    setItemDropdownOpen(false);
    setSelectedExpeditionId(null);
    setGeneratedInvoice(null);
    setSavedPacket(null);
    setStatusSyncMessage(null);
    setCountdownLabel(null);
    setCopiedInvoiceField(null);
    setLocalError(null);
    setConfirmSaveOpen(false);
  }, []);

  useEffect(() => {
    resetForm();
    setDetailPacket(null);
    setInvoicePacket(null);
    setPendingDelete(null);
    clearError();
  }, [clearError, company?.id, resetForm]);

  useEffect(() => {
    if (!itemDropdownOpen) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (
        itemSearchContainerRef.current &&
        !itemSearchContainerRef.current.contains(event.target as Node)
      ) {
        setItemDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [itemDropdownOpen]);

  const defaultPackagesById = useMemo(() => {
    const map = new Map<number, DefaultPackage>();
    for (const pkg of defaultPackages) {
      map.set(Number(pkg.id), pkg);
    }
    return map;
  }, [defaultPackages]);

  const brandGroups = useMemo<MitraBrandGroup[]>(() => {
    const grouped = new Map<string, MitraBrandGroup>();
    for (const mitra of mitras) {
      const rawBrand =
        mitra.default_package?.brand_name ??
        defaultPackagesById.get(Number(mitra.default_package_id))?.brand_name ??
        "";
      const label = rawBrand.trim();
      if (!label) {
        continue;
      }
      const key = label.toLocaleLowerCase();
      const existing = grouped.get(key);
      if (existing) {
        existing.packageIds.add(Number(mitra.default_package_id));
        existing.mitraCount += 1;
      } else {
        grouped.set(key, {
          key,
          label,
          packageIds: new Set([Number(mitra.default_package_id)]),
          mitraCount: 1,
        });
      }
    }
    return Array.from(grouped.values()).sort((a, b) =>
      a.label.localeCompare(b.label, "id-ID"),
    );
  }, [defaultPackagesById, mitras]);

  const selectedBrandGroup = useMemo(
    () => brandGroups.find((group) => group.key === selectedBrandKey) ?? null,
    [brandGroups, selectedBrandKey],
  );

  const filteredMitras = useMemo(() => {
    if (!selectedBrandGroup) {
      return mitras;
    }
    return mitras.filter((mitra) =>
      selectedBrandGroup.packageIds.has(Number(mitra.default_package_id)),
    );
  }, [mitras, selectedBrandGroup]);

  const selectedMitra = useMemo(
    () => mitras.find((m) => String(m.id) === selectedMitraId) ?? null,
    [mitras, selectedMitraId],
  );

  const activeCustomer = useMemo<CustomerSnapshot | null>(() => {
    if (selectedMitra) {
      return buildSnapshotFromMitra(selectedMitra);
    }
    return fallbackSnapshot;
  }, [fallbackSnapshot, selectedMitra]);

  const ownerItems = useMemo(() => {
    if (!company) {
      return items;
    }
    return items.filter(
      (item) =>
        item.company_owner_id == null ||
        Number(item.company_owner_id) === Number(company.id),
    );
  }, [company, items]);

  const activePackageItemInfo = useMemo(
    () =>
      collectPackageItemInfo(
        activeCustomer?.default_package_id ?? null,
        defaultPackagesById,
        ingredients,
        selectedMitra?.default_package ??
          editingPacket?.default_package ??
          null,
      ),
    [
      activeCustomer?.default_package_id,
      defaultPackagesById,
      editingPacket?.default_package,
      ingredients,
      selectedMitra?.default_package,
    ],
  );

  const reorderBaseItems = useMemo(() => {
    if (!activeCustomer) {
      return [];
    }
    const mergedById = new Map<number, Item>();
    for (const item of ownerItems) {
      if (item.type === "Bahan") {
        mergedById.set(Number(item.id), item);
      }
    }
    for (const [itemId, item] of activePackageItemInfo.fallbackItemsById) {
      if (!mergedById.has(itemId) && item.type === "Bahan") {
        mergedById.set(itemId, item);
      }
    }
    return Array.from(mergedById.values()).filter((item) =>
      activePackageItemInfo.itemIds.has(Number(item.id)),
    );
  }, [activeCustomer, activePackageItemInfo, ownerItems]);

  const itemsById = useMemo(() => {
    const map = new Map<number, Item>();
    for (const item of ownerItems) {
      map.set(Number(item.id), item);
    }
    for (const [itemId, item] of activePackageItemInfo.fallbackItemsById) {
      if (!map.has(itemId)) {
        map.set(itemId, item);
      }
    }
    return map;
  }, [activePackageItemInfo.fallbackItemsById, ownerItems]);

  const resolveDefaultItemPrice = useCallback(
    (itemId: number, packageId: number | null): number => {
      if (packageId != null) {
        const pkgIng =
          selectedMitra?.default_package?.ingredients?.find(
            (ing) => Number(ing.item_id) === Number(itemId),
          ) ??
          defaultPackagesById
            .get(Number(packageId))
            ?.ingredients?.find(
              (ing) => Number(ing.item_id) === Number(itemId),
            );
        if (pkgIng && Number.isFinite(Number(pkgIng.price))) {
          return Number(pkgIng.price);
        }
        const matchedByPkg = ingredients.find(
          (ing: Ingredient) =>
            Number(ing.default_package_id) === Number(packageId) &&
            Number(ing.item_id) === Number(itemId),
        );
        if (matchedByPkg && Number.isFinite(Number(matchedByPkg.price))) {
          return Number(matchedByPkg.price);
        }
      }
      const anyIng = ingredients.find(
        (ing: Ingredient) => Number(ing.item_id) === Number(itemId),
      );
      if (anyIng && Number.isFinite(Number(anyIng.price))) {
        return Number(anyIng.price);
      }
      return 0;
    },
    [defaultPackagesById, ingredients, selectedMitra],
  );

  const addedItemIds = useMemo(
    () => new Set(itemRows.map((row) => row.item_id)),
    [itemRows],
  );

  const selectableItems = useMemo(() => {
    const term = itemSearch.trim().toLowerCase();
    return reorderBaseItems.filter((item) => {
      if (addedItemIds.has(Number(item.id))) {
        return false;
      }
      if (!term) {
        return true;
      }
      return (
        item.name.toLowerCase().includes(term) ||
        (item.code ?? "").toLowerCase().includes(term)
      );
    });
  }, [addedItemIds, itemSearch, reorderBaseItems]);

  const handleSelectBrand = (group: MitraBrandGroup) => {
    setLocalError(null);
    clearError();
    if (selectedBrandKey === group.key) {
      setSelectedBrandKey(null);
      return;
    }
    setSelectedBrandKey(group.key);
    const currentPkgId =
      selectedMitra?.default_package_id ??
      activeCustomer?.default_package_id ??
      null;
    if (currentPkgId == null || !group.packageIds.has(Number(currentPkgId))) {
      setSelectedMitraId("");
      setFallbackSnapshot(null);
      setSendAddress("");
      setPhoneNumber("");
      setWaNumber("");
      setItemRows([]);
      setItemSearch("");
      setItemDropdownOpen(false);
    }
  };

  const handleSelectMitra = (mitraIdValue: string) => {
    setLocalError(null);
    clearError();
    setSelectedMitraId(mitraIdValue);
    const matched = mitras.find((m) => String(m.id) === mitraIdValue) ?? null;
    if (matched) {
      const prevPackageId = activeCustomer?.default_package_id ?? null;
      const nextPackageId = Number(matched.default_package_id);
      setFallbackSnapshot(buildSnapshotFromMitra(matched));
      setSendAddress(matched.send_address ?? "");
      setPhoneNumber(matched.phone_number ?? "");
      setWaNumber(matched.wa_number ?? "");

      const matchedBrand = (
        matched.default_package?.brand_name ??
        defaultPackagesById.get(nextPackageId)?.brand_name ??
        ""
      ).trim();
      if (matchedBrand && !selectedBrandKey) {
        setSelectedBrandKey(matchedBrand.toLocaleLowerCase());
      }

      if (prevPackageId !== null && Number(prevPackageId) !== nextPackageId) {
        const nextAllowed = collectPackageItemInfo(
          nextPackageId,
          defaultPackagesById,
          ingredients,
          matched.default_package ?? null,
        );
        setItemRows((prev) =>
          prev.filter((row) => nextAllowed.itemIds.has(Number(row.item_id))),
        );
        setItemSearch("");
        setItemDropdownOpen(false);
      }
    }
  };

  const handleAddItem = (item: Item) => {
    setLocalError(null);
    clearError();
    const itemId = Number(item.id);
    if (addedItemIds.has(itemId)) {
      return;
    }
    const defaultPrice = resolveDefaultItemPrice(
      itemId,
      activeCustomer?.default_package_id ?? null,
    );
    setItemRows((prev) => [
      ...prev,
      {
        rowId: nextRowId,
        item_id: itemId,
        item_name: item.name,
        item_code: item.code ?? "-",
        unit_weight: Number(item.weight ?? 0),
        quantity: "1",
        price: String(defaultPrice),
      },
    ]);
    setNextRowId((prev) => prev + 1);
    setItemSearch("");
    setItemDropdownOpen(false);
  };

  const handleUpdateItemRow = (
    rowId: number,
    patch: Partial<Pick<ReorderItemDraft, "quantity" | "price">>,
  ) => {
    setLocalError(null);
    setItemRows((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row)),
    );
  };

  const handleRemoveItemRow = (rowId: number) => {
    setLocalError(null);
    setItemRows((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const totalItemsWeight = useMemo(() => {
    const sum = itemRows.reduce((acc, row) => {
      const qty = parseInt(row.quantity, 10);
      if (!Number.isFinite(qty) || qty < 0) {
        return acc;
      }
      return acc + qty * row.unit_weight;
    }, 0);
    return Math.round(sum * 100) / 100;
  }, [itemRows]);

  const itemsSubtotal = useMemo(() => {
    const sum = itemRows.reduce((acc, row) => {
      const qty = parseInt(row.quantity, 10);
      const price = parseFloat(row.price);
      if (
        !Number.isFinite(qty) ||
        qty < 0 ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        return acc;
      }
      return acc + qty * price;
    }, 0);
    return Math.round(sum * 100) / 100;
  }, [itemRows]);

  const deliveryQuotesQuery = useExpeditionDeliveryQuotesQuery(
    activeCustomer?.provinsi_id ?? null,
    activeCustomer?.kabupaten_kota_id ?? null,
    totalItemsWeight,
    company?.id ?? null,
    Boolean(activeCustomer?.provinsi_id),
  );

  const quotesByExpeditionId = useMemo(() => {
    const map = new Map<number, ExpeditionDeliveryQuote>();
    for (const quote of deliveryQuotesQuery.data ?? []) {
      map.set(Number(quote.expedition_id), quote);
    }
    return map;
  }, [deliveryQuotesQuery.data]);

  const selectedExpedition = useMemo(
    () =>
      expeditions.find((e) => Number(e.id) === Number(selectedExpeditionId)) ??
      null,
    [expeditions, selectedExpeditionId],
  );

  const selectedDeliveryFee = useMemo(() => {
    if (!selectedExpeditionId) {
      return 0;
    }
    const quote = quotesByExpeditionId.get(Number(selectedExpeditionId));
    if (quote) {
      return Number(quote.delivery_fee);
    }
    return Number(selectedExpedition?.delivery_fee ?? 0);
  }, [quotesByExpeditionId, selectedExpedition, selectedExpeditionId]);

  const estimatedGrandTotal = useMemo(
    () => Math.round((itemsSubtotal + selectedDeliveryFee) * 100) / 100,
    [itemsSubtotal, selectedDeliveryFee],
  );

  const handleStartEdit = useCallback(
    (packet: PaymentPacket) => {
      clearError();
      setLocalError(null);
      setStatusSyncMessage(null);
      setEditingPacket(packet);
      setWizardStep(1);
      setWizardCompleted(false);
      setSavedPacket(packet);
      setGeneratedInvoice(resolveLatestPacketInvoice(packet));
      setFallbackSnapshot(buildSnapshotFromPacket(packet));
      setSendAddress(packet.send_address ?? "");
      setPhoneNumber(packet.phone_number ?? "");
      setWaNumber(packet.wa_number ?? "");

      const matchedMitra =
        mitras.find((m) => m.nik === packet.nik) ??
        mitras.find(
          (m) =>
            m.name === packet.name &&
            Number(m.default_package_id) === Number(packet.default_package_id),
        ) ??
        null;
      setSelectedMitraId(matchedMitra ? String(matchedMitra.id) : "");
      const resolvedBrand = (
        packet.default_package?.brand_name ??
        defaultPackagesById.get(Number(packet.default_package_id))
          ?.brand_name ??
        matchedMitra?.default_package?.brand_name ??
        ""
      ).trim();
      setSelectedBrandKey(
        resolvedBrand ? resolvedBrand.toLocaleLowerCase() : null,
      );
      setSelectedExpeditionId(packet.expedition_id ?? null);

      let counter = 1;
      const hydratedRows: ReorderItemDraft[] = (packet.items ?? []).map(
        (line) => {
          const catalogItem = itemsById.get(Number(line.item_id));
          return {
            rowId: counter++,
            item_id: Number(line.item_id),
            item_name:
              line.item?.name ?? catalogItem?.name ?? `Item #${line.item_id}`,
            item_code: line.item?.code ?? catalogItem?.code ?? "-",
            unit_weight: Number(line.item?.weight ?? catalogItem?.weight ?? 0),
            quantity: String(line.quantity ?? 1),
            price: String(line.price ?? 0),
          };
        },
      );
      setItemRows(hydratedRows);
      setNextRowId(counter);
    },
    [clearError, defaultPackagesById, itemsById, mitras],
  );

  const handleRequestSubmit = () => {
    setLocalError(null);
    clearError();

    if (!company) {
      setLocalError("Pilih perusahaan terlebih dahulu.");
      return;
    }
    if (!activeCustomer) {
      setWizardStep(1);
      setLocalError("Silakan pilih Mitra terlebih dahulu.");
      return;
    }
    if (!sendAddress.trim()) {
      setWizardStep(1);
      setLocalError("Alamat kirim wajib diisi.");
      return;
    }
    if (!phoneNumber.trim()) {
      setWizardStep(1);
      setLocalError("Nomor HP wajib diisi.");
      return;
    }
    for (const row of itemRows) {
      const qty = parseInt(row.quantity, 10);
      if (!Number.isFinite(qty) || qty < 1) {
        setWizardStep(2);
        setLocalError(`Quantity item "${row.item_name}" minimal 1.`);
        return;
      }
      const price = parseFloat(row.price);
      if (!Number.isFinite(price) || price < 0) {
        setWizardStep(2);
        setLocalError(`Harga item "${row.item_name}" tidak valid.`);
        return;
      }
    }

    if (!selectedExpeditionId) {
      setWizardStep(3);
      setLocalError("Silakan pilih ekspedisi terlebih dahulu.");
      return;
    }

    setConfirmSaveOpen(true);
  };

  const handleAdvanceWizard = () => {
    setLocalError(null);
    clearError();
    setItemDropdownOpen(false);

    if (wizardStep === 1) {
      if (!activeCustomer) {
        setLocalError("Pilih nama brand dan Mitra terlebih dahulu.");
        return;
      }
      if (!sendAddress.trim()) {
        setLocalError("Alamat kirim wajib diisi.");
        return;
      }
      if (!phoneNumber.trim()) {
        setLocalError("Nomor HP wajib diisi.");
        return;
      }
    }

    if (wizardStep === 2) {
      for (const row of itemRows) {
        const qty = parseInt(row.quantity, 10);
        if (!Number.isFinite(qty) || qty < 1) {
          setLocalError(`Quantity item "${row.item_name}" minimal 1.`);
          return;
        }
        const price = parseFloat(row.price);
        if (!Number.isFinite(price) || price < 0) {
          setLocalError(`Harga item "${row.item_name}" tidak valid.`);
          return;
        }
      }
    }

    setWizardStep((step) => (step === 1 ? 2 : 3));
  };

  const handleReturnWizard = () => {
    setLocalError(null);
    clearError();
    setItemDropdownOpen(false);
    setWizardStep((step) => (step === 3 ? 2 : 1));
  };

  const handleConfirmSubmit = async () => {
    setConfirmSaveOpen(false);
    if (!company || !activeCustomer || !selectedExpeditionId) {
      return;
    }

    const packetPayload: PaymentPacketPayload = {
      company_owner_id: company.id,
      default_package_id: activeCustomer.default_package_id,
      expedition_id: selectedExpeditionId,
      payment_type: "Langsung Lunas",
      is_reorder: true,
      nik: activeCustomer.nik,
      name: activeCustomer.name,
      jenis_kelamin: activeCustomer.jenis_kelamin,
      email: activeCustomer.email,
      phone_number: phoneNumber.trim(),
      wa_number: waNumber.trim() || null,
      send_address: sendAddress.trim(),
      provinsi_id: activeCustomer.provinsi_id,
      kabupaten_kota_id: activeCustomer.kabupaten_kota_id,
      kecamatan_id: activeCustomer.kecamatan_id,
      kelurahan_id: activeCustomer.kelurahan_id,
      latitude_longitude: activeCustomer.latitude_longitude,
    };

    const persisted = editingPacket
      ? await updatePaymentPacket(editingPacket.id, packetPayload)
      : await createPaymentPacket(packetPayload);

    if (!persisted) {
      return;
    }

    const payloadItems: SyncPaymentPacketItemInput[] = itemRows.map((row) => ({
      item_id: row.item_id,
      is_addition: true,
      quantity: Math.max(1, parseInt(row.quantity, 10) || 1),
      price: Math.round(Math.max(0, parseFloat(row.price) || 0) * 100) / 100,
    }));

    const syncedPacket = await syncPaymentPacketItems(
      persisted.id,
      payloadItems,
    );
    if (!syncedPacket) {
      return;
    }

    const invoice = await generatePaymentPacketInvoice(syncedPacket.id, {
      bank: "mandiri",
      use_midtrans: true,
    });
    if (!invoice) {
      return;
    }

    setEditingPacket(syncedPacket);
    setSavedPacket(syncedPacket);
    setGeneratedInvoice(invoice);
    setStatusSyncMessage(null);
    setWizardCompleted(true);
  };

  useEffect(() => {
    if (
      !generatedInvoice?.expires_at ||
      generatedInvoice.payment_status !== "pending"
    ) {
      setCountdownLabel(null);
      return;
    }

    const expiryMs = new Date(generatedInvoice.expires_at).getTime();
    if (Number.isNaN(expiryMs)) {
      setCountdownLabel(null);
      return;
    }

    const updateCountdown = () => {
      const diffSeconds = Math.max(
        0,
        Math.floor((expiryMs - Date.now()) / 1000),
      );
      if (diffSeconds <= 0) {
        setCountdownLabel(
          "Waktu habis — silakan cek status atau buat ulang VA",
        );
        return;
      }
      const mins = Math.floor(diffSeconds / 60);
      const secs = diffSeconds % 60;
      setCountdownLabel(
        `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`,
      );
    };

    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [generatedInvoice?.expires_at, generatedInvoice?.payment_status]);

  const handleCheckPaymentStatus = async () => {
    if (!generatedInvoice) {
      return;
    }
    setLocalError(null);
    setStatusSyncMessage(null);
    const updated = await syncPaymentPacketInvoice(generatedInvoice.id);
    if (!updated) {
      return;
    }
    setGeneratedInvoice(updated);
    const badge = getInvoiceStatusBadgeProps(updated.payment_status);
    setStatusSyncMessage(`Status terbaru dari Midtrans: ${badge.label}.`);
  };

  const handleCopyInvoiceField = async (field: "bank" | "va", text: string) => {
    const copied = await copyTextToClipboard(text);
    if (copied) {
      setCopiedInvoiceField(field);
      window.setTimeout(() => setCopiedInvoiceField(null), 2000);
    } else {
      setLocalError(`Gagal menyalin ${field === "bank" ? "bank" : "VA"}.`);
    }
  };

  const handleSort = (key: string) => {
    if (key !== "name" && key !== "created_at") {
      return;
    }
    setSort((current) =>
      current?.key === key
        ? {
            key,
            direction: current.direction === "asc" ? "desc" : "asc",
          }
        : { key, direction: "asc" },
    );
  };

  const columns = useMemo<DataTableColumn<PaymentPacket>[]>(
    () => [
      {
        key: "no",
        header: "No",
        render: (_row, index) => <code>{index + 1}</code>,
      },
      {
        key: "name",
        header: "Name - Brand",
        sortable: true,
        render: (row) => (
          <div className="min-w-0">
            <div className="font-semibold text-foreground">
              {row.name}
              {row.default_package?.brand_name && (
                <span> - {row.default_package.brand_name}</span>
              )}
            </div>
          </div>
        ),
      },
      {
        key: "items",
        header: "Item",
        render: (row) => {
          const count = row.items?.length ?? 0;
          const weight = computePacketItemsWeight(row, itemsById);
          return (
            <span className="text-xs">
              {count} item (
              {weight.toLocaleString("id-ID", { maximumFractionDigits: 2 })} kg)
            </span>
          );
        },
      },
      {
        key: "expedition",
        header: "Ekspedisi",
        render: (row) => {
          return row.expedition ? (
            <span className="text-xs font-medium">{row.expedition.name}</span>
          ) : (
            <span className="text-xs text-muted-foreground">Belum dipilih</span>
          );
        },
      },
      {
        key: "invoice",
        header: "Invoice",
        render: (row) => {
          const invoice = resolveLatestPacketInvoice(row);
          return invoice ? (
            <div className="text-xs">
              <div className="font-medium">
                {formatCapitalIdr(Number(invoice.gross_amount ?? 0))}
              </div>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">-</span>
          );
        },
      },
      {
        key: "status",
        header: "Status",
        render: (row) => {
          const invoice = resolveLatestPacketInvoice(row);
          if (!invoice) {
            return (
              <span className="text-xs text-muted-foreground">
                Belum dibuat
              </span>
            );
          }
          const statusBadge = getInvoiceStatusBadgeProps(
            invoice.payment_status,
          );
          return (
            <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
          );
        },
      },
      {
        key: "actions",
        header: "Aksi",
        render: (row) => (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="secondary"
              className="h-8 w-8 p-0"
              aria-label={`Detail ${row.name}`}
              title={`Detail ${row.name}`}
              data-testid={`reorder-detail-row-${row.id}`}
              onClick={() => setDetailPacket(row)}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-8 w-8 p-0"
              aria-label={`Invoice ${row.name}`}
              title={`Invoice ${row.name}`}
              data-testid={`reorder-invoice-row-${row.id}`}
              onClick={() => setInvoicePacket(row)}
            >
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-8 w-8 p-0"
              aria-label={`Ubah ${row.name}`}
              title={`Ubah ${row.name}`}
              data-testid={`reorder-edit-row-${row.id}`}
              onClick={() => handleStartEdit(row)}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="h-8 w-8 p-0"
              aria-label={`Hapus ${row.name}`}
              title={`Hapus ${row.name}`}
              data-testid={`reorder-delete-row-${row.id}`}
              onClick={() => setPendingDelete(row)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        ),
      },
    ],
    [handleStartEdit, itemsById],
  );

  const resolvedDetailPacket = useMemo(
    () =>
      detailPacket
        ? (paymentPackets.find((packet) => packet.id === detailPacket.id) ??
          detailPacket)
        : null,
    [detailPacket, paymentPackets],
  );
  const resolvedInvoicePacket = useMemo(
    () =>
      invoicePacket
        ? (paymentPackets.find((packet) => packet.id === invoicePacket.id) ??
          invoicePacket)
        : null,
    [invoicePacket, paymentPackets],
  );

  const displayedError =
    localError ??
    error ??
    (mitrasQuery.error
      ? getApiErrorMessage(mitrasQuery.error, "Gagal memuat data mitra.")
      : null);

  const activeStepTitle =
    wizardStep === 1
      ? "Pilih Brand & Mitra"
      : wizardStep === 2
        ? "Pilih Item & Quantity"
        : "Pilih Ekspedisi";

  const mitraOptions = useMemo(
    () =>
      filteredMitras.map((mitra) => ({
        value: String(mitra.id),
        label: `${mitra.name} (${mitra.mitra_code}) — ${mitra.default_package?.brand_name ?? ""}`,
      })),
    [filteredMitras],
  );

  return (
    <>
      <div
        data-testid="input-reorder-crud-workspace"
        className="min-w-0 lg:h-full lg:min-h-0"
      >
        <div
          data-testid="input-reorder-split-layout"
          className="grid min-h-0 grid-cols-1 gap-6 lg:h-full lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:overflow-hidden"
        >
          <section
            data-testid="input-reorder-form-panel"
            className="min-w-0 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pr-1"
          >
            <div
              data-testid="input-reorder-form-card"
              className="flex flex-col gap-4"
            >
              <div
                hidden={wizardCompleted}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3"
              >
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    {editingPacket ? "Edit Reorder" : "Input Reorder"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Langkah {wizardStep} dari 3 — {activeStepTitle}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {editingPacket && (
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-7 px-2.5 text-xs"
                      data-testid="reorder-cancel-edit-btn"
                      onClick={resetForm}
                    >
                      Batal Ubah
                    </Button>
                  )}
                  <Badge
                    variant="neutral"
                    data-testid="reorder-wizard-step-badge"
                  >
                    Screen {wizardStep}/3
                  </Badge>
                </div>
              </div>

              {displayedError && (
                <p
                  role="alert"
                  data-testid="input-reorder-error"
                  hidden={wizardCompleted}
                  className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                >
                  {displayedError}
                </p>
              )}

              <div
                data-testid="reorder-form-sections"
                hidden={wizardCompleted}
                className="grid min-w-0 grid-cols-1 gap-4"
              >
                <div className="min-w-0 space-y-4" hidden={wizardStep !== 1}>
                  <div
                    className="grid min-w-0 grid-cols-1 items-start gap-1.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-3"
                    data-testid="reorder-brand-section"
                  >
                    <span className="text-sm font-medium leading-snug text-foreground">
                      Pilih nama brand
                    </span>
                    <div className="min-w-0 space-y-2">
                      {mitrasQuery.isLoading ? (
                        <p className="text-xs text-muted-foreground">
                          Memuat nama brand...
                        </p>
                      ) : brandGroups.length === 0 ? (
                        <p className="rounded-xl border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                          Belum ada nama brand dari mitra tersedia.
                        </p>
                      ) : (
                        <div
                          role="group"
                          aria-label="Nama Brand Mitra"
                          className="flex flex-wrap gap-2"
                        >
                          {brandGroups.map((group) => {
                            const isSelected = selectedBrandKey === group.key;
                            return (
                              <button
                                key={group.key}
                                type="button"
                                aria-pressed={isSelected}
                                data-testid={`reorder-brand-option-${toBrandSlug(group.label)}`}
                                onClick={() => handleSelectBrand(group)}
                                className={cn(
                                  "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all",
                                  isSelected
                                    ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/25"
                                    : "border-border bg-background text-foreground hover:border-primary/50 hover:bg-muted/40",
                                )}
                              >
                                <span>{group.label}</span>
                                <span
                                  className={cn(
                                    "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                                    isSelected
                                      ? "bg-primary/15 text-primary"
                                      : "bg-muted text-muted-foreground",
                                  )}
                                >
                                  {group.mitraCount}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    className="space-y-2"
                    data-testid="reorder-mitra-section"
                  >
                    <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-3">
                      <label
                        htmlFor="reorder-mitra-combobox"
                        className="text-sm font-medium leading-snug text-foreground"
                      >
                        Pilih Mitra
                      </label>
                      <Combobox
                        options={mitraOptions}
                        value={selectedMitraId}
                        onValueChange={handleSelectMitra}
                        disabled={!company || mitrasQuery.isLoading}
                        className="h-9 w-full justify-between rounded-lg border border-input bg-background px-3 py-1.5 text-sm font-normal text-foreground shadow-xs"
                        placeholder={
                          mitrasQuery.isLoading
                            ? "Memuat data mitra..."
                            : activeCustomer && !selectedMitraId
                              ? `${activeCustomer.name} (${activeCustomer.nik})`
                              : selectedBrandGroup
                                ? `Pilih Mitra (${selectedBrandGroup.label})...`
                                : "Pilih Mitra..."
                        }
                        searchPlaceholder="Cari nama, kode mitra, atau NIK..."
                        emptyMessage="Mitra tidak ditemukan."
                      />
                    </div>

                    {activeCustomer && (
                      <div
                        data-testid="reorder-selected-mitra-summary"
                        className="space-y-2.5 rounded-xl border border-border bg-muted/20 p-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong className="text-foreground">
                              {activeCustomer.name}
                            </strong>
                            {activeCustomer.brand_name && (
                              <Badge variant="neutral">
                                {activeCustomer.brand_name}
                                {activeCustomer.package_name
                                  ? ` — ${activeCustomer.package_name}`
                                  : ""}
                              </Badge>
                            )}
                          </div>
                          <div className="text-muted-foreground">
                            NIK: {activeCustomer.nik}
                          </div>
                          {(activeCustomer.kelurahan_name ||
                            activeCustomer.kecamatan_name ||
                            activeCustomer.kabupaten_name ||
                            activeCustomer.provinsi_name) && (
                            <div className="text-muted-foreground">
                              {[
                                activeCustomer.kelurahan_name,
                                activeCustomer.kecamatan_name,
                                activeCustomer.kabupaten_name,
                                activeCustomer.provinsi_name,
                              ]
                                .filter(Boolean)
                                .join(", ")}
                            </div>
                          )}
                        </div>

                        <div className="space-y-2 border-t border-border/60 pt-2">
                          <TextareaInput
                            id="reorder-send-address-input"
                            data-testid="reorder-send-address-input"
                            label="Alamat Kirim"
                            labelPlacement="left"
                            placeholder="Masukkan alamat pengiriman..."
                            rows={2}
                            value={sendAddress}
                            onChange={(e) => {
                              setLocalError(null);
                              setSendAddress(e.target.value);
                            }}
                          />
                          <TextInput
                            id="reorder-phone-number-input"
                            data-testid="reorder-phone-number-input"
                            label="Nomor HP"
                            labelPlacement="left"
                            maxLength={30}
                            placeholder="08xxxxxxxxxx"
                            value={phoneNumber}
                            onChange={(e) => {
                              setLocalError(null);
                              setPhoneNumber(e.target.value);
                            }}
                          />
                          <TextInput
                            id="reorder-wa-number-input"
                            data-testid="reorder-wa-number-input"
                            label="Nomor WA"
                            labelPlacement="left"
                            maxLength={30}
                            placeholder="08xxxxxxxxxx (opsional)"
                            value={waNumber}
                            onChange={(e) => {
                              setLocalError(null);
                              setWaNumber(e.target.value);
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <div className="min-w-0 space-y-4">
                  {/* 3. Item Picker & Quantity */}
                  <div
                    className="space-y-2.5"
                    data-testid="reorder-items-section"
                    hidden={wizardCompleted || wizardStep !== 2}
                  >
                    <div className="text-sm font-medium leading-snug text-foreground">
                      Pilih Item &amp; Quantity
                    </div>

                    <div ref={itemSearchContainerRef} className="relative">
                      <TextInput
                        id="reorder-item-search"
                        data-testid="reorder-item-search"
                        label="Tambah Item"
                        labelPlacement="left"
                        autoComplete="off"
                        placeholder={
                          !activeCustomer
                            ? "Pilih Mitra terlebih dahulu..."
                            : reorderBaseItems.length === 0
                              ? "Tidak ada item bahan pada paket ini"
                              : "Cari nama atau kode item bahan..."
                        }
                        disabled={
                          !activeCustomer || reorderBaseItems.length === 0
                        }
                        value={itemSearch}
                        onFocus={() => setItemDropdownOpen(true)}
                        onChange={(e) => {
                          setItemSearch(e.target.value);
                          setItemDropdownOpen(true);
                        }}
                      />

                      {itemDropdownOpen && reorderBaseItems.length > 0 && (
                        <div
                          role="listbox"
                          data-testid="reorder-item-dropdown"
                          className="absolute right-0 z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-border bg-card shadow-lg sm:w-[calc(100%-152px)]"
                        >
                          {selectableItems.length === 0 ? (
                            <div className="px-3 py-2 text-xs text-muted-foreground">
                              {addedItemIds.size >= reorderBaseItems.length
                                ? "Semua item bahan sudah ditambahkan."
                                : "Item bahan tidak ditemukan."}
                            </div>
                          ) : (
                            selectableItems.map((item) => {
                              const suggestedPrice = resolveDefaultItemPrice(
                                Number(item.id),
                                activeCustomer?.default_package_id ?? null,
                              );
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  role="option"
                                  aria-selected={false}
                                  data-testid={`reorder-item-option-${item.id}`}
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => handleAddItem(item)}
                                  className="flex w-full cursor-pointer items-center justify-between border-b border-border/50 px-3 py-2 text-left text-xs transition-colors last:border-b-0 hover:bg-muted/70"
                                >
                                  <div>
                                    <span className="font-medium text-foreground">
                                      {item.name}
                                    </span>
                                    <span className="ml-1.5 text-[11px] text-muted-foreground">
                                      (
                                      {Number(item.weight ?? 0).toLocaleString(
                                        "id-ID",
                                        {
                                          maximumFractionDigits: 2,
                                        },
                                      )}{" "}
                                      kg)
                                    </span>
                                  </div>
                                  <span className="ml-2 shrink-0 text-[11px] text-muted-foreground">
                                    {item.code ? `${item.code} • ` : ""}
                                    {formatCapitalIdr(suggestedPrice)}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-border">
                      <table
                        data-testid="reorder-items-table"
                        className="w-full text-left text-xs"
                      >
                        <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                          <tr>
                            <th className="px-2.5 py-2">Item</th>
                            <th className="w-20 px-2 py-2">Qty</th>
                            <th className="w-20 px-2 py-2">Berat</th>
                            <th className="w-28 px-2 py-2">Harga</th>
                            <th className="px-2.5 py-2 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {itemRows.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                data-testid="reorder-items-empty"
                                className="px-3 py-4 text-center text-muted-foreground"
                              >
                                Belum ada item dipilih.
                              </td>
                            </tr>
                          ) : (
                            itemRows.map((row, idx) => {
                              const qty = Math.max(
                                0,
                                parseInt(row.quantity, 10) || 0,
                              );
                              const price = Math.max(
                                0,
                                parseFloat(row.price) || 0,
                              );
                              const rowWeight =
                                Math.round(qty * row.unit_weight * 100) / 100;
                              const rowTotal =
                                Math.round(qty * price * 100) / 100;
                              return (
                                <tr
                                  key={row.rowId}
                                  data-testid={`reorder-item-row-${idx}`}
                                >
                                  <td className="px-2.5 py-2">
                                    <div className="font-medium text-foreground">
                                      {row.item_name}
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">
                                      {row.unit_weight.toLocaleString("id-ID", {
                                        maximumFractionDigits: 2,
                                      })}{" "}
                                      kg/pcs
                                    </div>
                                    <button
                                      type="button"
                                      data-testid={`reorder-item-remove-${idx}`}
                                      onClick={() =>
                                        handleRemoveItemRow(row.rowId)
                                      }
                                      className="text-[11px] text-destructive hover:underline"
                                    >
                                      Hapus
                                    </button>
                                  </td>
                                  <td className="px-2 py-2">
                                    <TextInput
                                      id={`reorder-item-qty-${idx}`}
                                      data-testid={`reorder-item-qty-${idx}`}
                                      type="number"
                                      min={1}
                                      step={1}
                                      value={row.quantity}
                                      onChange={(e) =>
                                        handleUpdateItemRow(row.rowId, {
                                          quantity: e.target.value,
                                        })
                                      }
                                    />
                                  </td>
                                  <td
                                    data-testid={`reorder-item-weight-${idx}`}
                                    className="px-2 py-2 whitespace-nowrap text-muted-foreground"
                                  >
                                    {rowWeight.toLocaleString("id-ID", {
                                      maximumFractionDigits: 2,
                                    })}{" "}
                                    kg
                                  </td>
                                  <td className="px-2 py-2">
                                    <TextInput
                                      id={`reorder-item-price-${idx}`}
                                      data-testid={`reorder-item-price-${idx}`}
                                      type="number"
                                      min={0}
                                      step="0.01"
                                      disabled
                                      value={row.price}
                                    />
                                  </td>
                                  <td
                                    data-testid={`reorder-item-total-${idx}`}
                                    className="px-2.5 py-2 text-right font-semibold whitespace-nowrap"
                                  >
                                    {formatCapitalIdr(rowTotal)}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <SummaryBanner
                        label="Total Berat"
                        value={`${totalItemsWeight.toLocaleString("id-ID", {
                          maximumFractionDigits: 2,
                        })} kg`}
                        testId="reorder-total-weight-banner"
                      />
                      <SummaryBanner
                        label="Subtotal Item"
                        value={formatCapitalIdr(itemsSubtotal)}
                        testId="reorder-items-subtotal-banner"
                      />
                    </div>
                  </div>

                  {/* 4. Expedition Picker (auto-calculated from total items weight) */}
                  <div
                    className="space-y-2.5"
                    data-testid="reorder-expedition-section"
                    hidden={wizardCompleted || wizardStep !== 3}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium leading-snug text-foreground">
                        Pilih Ekspedisi
                      </span>
                      <Badge
                        variant="neutral"
                        data-testid="reorder-expedition-weight-badge"
                      >
                        Berat Kiriman:{" "}
                        {totalItemsWeight.toLocaleString("id-ID", {
                          maximumFractionDigits: 2,
                        })}{" "}
                        kg
                      </Badge>
                    </div>

                    {!activeCustomer ? (
                      <p className="rounded-xl border border-border bg-muted/20 px-3 py-3 text-xs text-muted-foreground">
                        Pilih Mitra terlebih dahulu untuk menghitung tarif
                        ekspedisi sesuai wilayah tujuan.
                      </p>
                    ) : (
                      <div className="overflow-hidden rounded-xl border border-border">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                            <tr>
                              <th className="px-3 py-2 font-medium">
                                Nama Ekspedisi
                              </th>
                              <th className="px-3 py-2 font-medium">
                                Biaya Pengiriman
                              </th>
                              <th className="px-3 py-2 text-right font-medium">
                                Pilih
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/60">
                            {expeditions.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={3}
                                  className="px-3 py-4 text-center text-muted-foreground"
                                >
                                  Belum ada data ekspedisi untuk perusahaan ini.
                                </td>
                              </tr>
                            ) : (
                              expeditions.map((exp) => {
                                const isSelected =
                                  Number(selectedExpeditionId) ===
                                  Number(exp.id);
                                const quote = quotesByExpeditionId.get(
                                  Number(exp.id),
                                );
                                const resolvedFee = quote
                                  ? Number(quote.delivery_fee)
                                  : Number(exp.delivery_fee ?? 0);
                                return (
                                  <tr
                                    key={exp.id}
                                    data-testid={`reorder-expedition-row-${exp.id}`}
                                    className={cn(
                                      "transition-colors",
                                      isSelected
                                        ? "bg-primary/10"
                                        : "hover:bg-muted/30",
                                    )}
                                  >
                                    <td className="px-3 py-2 font-medium text-foreground">
                                      <div>{exp.name}</div>
                                      {quote?.estimasi && (
                                        <div className="text-[11px] font-normal text-muted-foreground">
                                          Estimasi: {quote.estimasi} hari
                                        </div>
                                      )}
                                    </td>
                                    <td
                                      data-testid={`reorder-expedition-fee-${exp.id}`}
                                      className="px-3 py-2"
                                    >
                                      {deliveryQuotesQuery.isLoading
                                        ? "Menghitung tarif..."
                                        : formatCapitalIdr(resolvedFee)}
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                      <Button
                                        type="button"
                                        variant={
                                          isSelected ? "primary" : "secondary"
                                        }
                                        className="h-7 px-2.5 text-xs"
                                        data-testid={`reorder-select-expedition-${exp.id}`}
                                        onClick={() => {
                                          setLocalError(null);
                                          setSelectedExpeditionId(exp.id);
                                        }}
                                      >
                                        {isSelected ? "Dipilih" : "Pilih"}
                                      </Button>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div hidden={wizardCompleted}>
                      <SummaryBanner
                        label="Estimasi Total Tagihan"
                        value={formatCapitalIdr(estimatedGrandTotal)}
                        testId="reorder-estimated-total-banner"
                      />
                    </div>
                  </div>

                  <div
                    hidden={wizardCompleted}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3"
                  >
                    {wizardStep > 1 ? (
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={mutating}
                        data-testid={`reorder-wizard-back-${wizardStep}`}
                        onClick={handleReturnWizard}
                      >
                        Kembali
                      </Button>
                    ) : (
                      <span />
                    )}
                    {wizardStep < 3 ? (
                      <Button
                        type="button"
                        disabled={mutating}
                        data-testid={`reorder-wizard-next-${wizardStep}`}
                        onClick={handleAdvanceWizard}
                      >
                        Lanjut
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        disabled={mutating || expeditions.length === 0}
                        data-testid="reorder-submit-btn"
                        onClick={handleRequestSubmit}
                      >
                        {mutating
                          ? "Memproses..."
                          : editingPacket
                            ? "Perbarui & Buat Invoice"
                            : "Simpan & Buat Invoice"}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              {wizardCompleted &&
                generatedInvoice &&
                savedPacket &&
                (() => {
                  const statusBadge = getInvoiceStatusBadgeProps(
                    generatedInvoice.payment_status,
                  );
                  const { billerCode, billKey } = parseMandiriVaDisplay(
                    generatedInvoice.va_number,
                  );
                  const displayVaNumber = formatVaNumberDisplay(
                    generatedInvoice.va_number,
                  );
                  const formattedExpiry = formatInvoiceTimestamp(
                    generatedInvoice.expires_at,
                  );
                  const formattedPaidAt = formatInvoiceTimestamp(
                    generatedInvoice.paid_at,
                  );

                  return (
                    <div
                      data-testid="reorder-invoice-result"
                      className="flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs">
                        <div>
                          <span className="text-muted-foreground">
                            Order ID:
                          </span>{" "}
                          <strong data-testid="reorder-invoice-order-id">
                            {generatedInvoice.order_id}
                          </strong>
                        </div>
                        <Badge
                          variant={statusBadge.variant}
                          data-testid="reorder-invoice-status-badge"
                        >
                          {statusBadge.label}
                        </Badge>
                      </div>

                      {statusSyncMessage && (
                        <div
                          data-testid="reorder-invoice-status-sync-banner"
                          className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-foreground"
                        >
                          {statusSyncMessage}
                        </div>
                      )}

                      <div className="divide-y divide-border rounded-xl border border-border bg-background text-xs">
                        <div className="flex items-center justify-between px-3.5 py-2">
                          <span className="text-muted-foreground">
                            Harga Paket
                          </span>
                          <span data-testid="reorder-invoice-package-price">
                            {formatCapitalIdr(
                              Number(
                                generatedInvoice.default_package_price ?? 0,
                              ),
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-3.5 py-2">
                          <span className="text-muted-foreground">
                            Total Item Reorder
                          </span>
                          <span data-testid="reorder-invoice-items-total">
                            {formatCapitalIdr(
                              Number(
                                generatedInvoice.additional_items_total ?? 0,
                              ),
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-3.5 py-2">
                          <span className="text-muted-foreground">
                            Ongkos Kirim (
                            {selectedExpedition?.name ??
                              savedPacket.expedition?.name ??
                              "-"}
                            )
                          </span>
                          <span data-testid="reorder-invoice-delivery-fee">
                            {formatCapitalIdr(
                              Number(
                                generatedInvoice.expedition_delivery_fee ?? 0,
                              ),
                            )}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-3.5 py-2">
                          <span className="text-muted-foreground">
                            Metode Pembayaran
                          </span>
                          <strong data-testid="reorder-invoice-bank">
                            {generatedInvoice.bank
                              ? `${generatedInvoice.bank} Virtual Account`
                              : "Mandiri Virtual Account"}
                          </strong>
                        </div>
                        <div className="flex flex-col gap-1 px-3.5 py-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground">
                              Nomor VA Mandiri
                            </span>
                            <code
                              data-testid="reorder-invoice-va-number"
                              className="font-semibold text-foreground"
                            >
                              {displayVaNumber || "Menunggu VA Midtrans"}
                            </code>
                          </div>
                          {billerCode && billKey && (
                            <div className="text-right text-[11px] text-muted-foreground">
                              Kode Perusahaan: <strong>{billerCode}</strong> •
                              Kode Bayar: <strong>{billKey}</strong>
                            </div>
                          )}
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <Button
                              type="button"
                              variant="secondary"
                              className="h-7 px-2.5 text-[11px]"
                              data-testid="reorder-invoice-bank-copy-btn"
                              onClick={() => {
                                const bank = generatedInvoice.bank || "Mandiri";
                                void handleCopyInvoiceField("bank", bank);
                              }}
                            >
                              {copiedInvoiceField === "bank"
                                ? "Bank Tersalin"
                                : "Salin Bank"}
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              className="h-7 px-2.5 text-[11px]"
                              data-testid="reorder-invoice-va-copy-btn"
                              disabled={!displayVaNumber}
                              onClick={() => {
                                if (!displayVaNumber) return;
                                void handleCopyInvoiceField(
                                  "va",
                                  displayVaNumber,
                                );
                              }}
                            >
                              {copiedInvoiceField === "va"
                                ? "VA Tersalin"
                                : "Salin VA"}
                            </Button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 px-3.5 py-2">
                          <span className="text-muted-foreground">
                            Batas Waktu (10 Menit)
                          </span>
                          <div className="text-right">
                            <div data-testid="reorder-invoice-expires-at">
                              {formattedExpiry ?? "10 menit setelah dibuat"}
                            </div>
                            {countdownLabel && (
                              <div
                                data-testid="reorder-invoice-countdown"
                                className="text-[11px] font-medium text-amber-600"
                              >
                                Sisa waktu: {countdownLabel}
                              </div>
                            )}
                          </div>
                        </div>
                        {formattedPaidAt && (
                          <div className="flex items-center justify-between px-3.5 py-2">
                            <span className="text-muted-foreground">
                              Waktu Lunas
                            </span>
                            <span
                              data-testid="reorder-invoice-paid-at"
                              className="font-medium text-emerald-600"
                            >
                              {formattedPaidAt}
                            </span>
                          </div>
                        )}
                      </div>

                      <SummaryBanner
                        label="Total Tagihan"
                        value={formatCapitalIdr(
                          Number(generatedInvoice.gross_amount ?? 0),
                        )}
                        testId="reorder-invoice-gross-total"
                      />

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={mutating}
                          data-testid="reorder-invoice-check-status-btn"
                          onClick={handleCheckPaymentStatus}
                        >
                          {mutating ? "Memeriksa..." : "Cek Status Pembayaran"}
                        </Button>
                        <Button
                          type="button"
                          data-testid="reorder-reset-btn"
                          onClick={resetForm}
                        >
                          Buat Reorder Baru
                        </Button>
                      </div>
                    </div>
                  );
                })()}
            </div>
          </section>

          <section
            data-testid="input-reorder-table-panel"
            className="flex min-h-0 min-w-0 flex-col gap-3 lg:overflow-hidden"
          >
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <DataTable
                columns={columns}
                data={paymentPackets}
                rowKey={(row) => row.id}
                emptyMessage="Belum ada data transaksi reorder."
                isLoading={loading && paymentPackets.length === 0}
                loadingMessage="Memuat transaksi reorder..."
                searchValue={search}
                onSearchChange={setSearch}
                onSearchSubmit={submitSearch}
                searchPlaceholder="Cari nama, NIK, email, atau nomor HP..."
                searchTestId="input-reorder-table-search"
                sortKey={sort?.key ?? null}
                sortDirection={sort?.direction}
                onSort={handleSort}
                stickyHeader
                scrollTestId="input-reorder-table-scroll"
                scrollContainerClassName="max-h-[calc(100dvh-16rem)] lg:max-h-full"
                hasMore={Boolean(pageQuery.hasNextPage)}
                onLoadMore={() => {
                  if (pageQuery.hasNextPage && !pageQuery.isFetchingNextPage) {
                    void pageQuery.fetchNextPage();
                  }
                }}
                isLoadingMore={pageQuery.isFetchingNextPage}
                loadMoreError={
                  pageQuery.isFetchNextPageError
                    ? "Gagal memuat transaksi reorder berikutnya."
                    : null
                }
                onRetryLoadMore={() => {
                  void (pageQuery.isFetchNextPageError
                    ? pageQuery.fetchNextPage()
                    : pageQuery.refetch());
                }}
              />
            </div>
          </section>
        </div>
      </div>

      <ModalPresentationContext.Provider
        value={{ cardlessContent: true, iconOnlyClose: true }}
      >
        <PaymentPacketDetailModal
          packet={resolvedDetailPacket}
          loading={mutating}
          onClose={() => setDetailPacket(null)}
          onOpenInvoice={(packet) => setInvoicePacket(packet)}
        />
        <PaymentPacketInvoiceModal
          packet={resolvedInvoicePacket}
          loading={mutating}
          onClose={() => setInvoicePacket(null)}
          onGenerateInvoice={generatePaymentPacketInvoice}
          onUpdateInvoice={updatePaymentPacketInvoice}
          onSyncInvoice={syncPaymentPacketInvoice}
        />
      </ModalPresentationContext.Provider>

      <ConfirmDialog
        isOpen={confirmSaveOpen}
        nested
        title={
          editingPacket
            ? "Konfirmasi Perbarui Reorder"
            : "Konfirmasi Simpan Reorder"
        }
        message={`${
          editingPacket ? "Perbarui" : "Simpan"
        } transaksi reorder untuk mitra "${activeCustomer?.name ?? ""}" dengan ${
          itemRows.length
        } item (${totalItemsWeight.toLocaleString("id-ID", {
          maximumFractionDigits: 2,
        })} kg) dan estimasi total ${formatCapitalIdr(estimatedGrandTotal)}?`}
        confirmLabel={editingPacket ? "Ya, Perbarui" : "Ya, Simpan"}
        cancelLabel="Batal"
        loading={mutating}
        onConfirm={handleConfirmSubmit}
        onCancel={() => setConfirmSaveOpen(false)}
      />

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        nested
        title="Konfirmasi Hapus Data"
        message={`Apakah Anda yakin ingin menghapus transaksi reorder "${pendingDelete?.name ?? ""}"?`}
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        loading={mutating}
        onConfirm={async () => {
          if (pendingDelete) {
            const deletedId = pendingDelete.id;
            const deleted = await removePaymentPacket(deletedId);
            if (deleted && editingPacket?.id === deletedId) {
              resetForm();
            }
            setPendingDelete(null);
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
