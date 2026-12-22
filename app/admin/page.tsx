'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import GoogleMap from '@/components/GoogleMap';
import { useConfirmModal } from '@/components/ConfirmModal';
import ReceiptModal, { ReceiptData } from '@/components/ReceiptModal';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { compressAndUploadImage } from '@/lib/upload-image';
import { generateInstallmentApplicationPdf } from '@/lib/installment-form-pdf';

interface InventoryItem {
  id: string;
  sku: string;
  brand: string;
  model: string;
  category: string;
  horsepower?: string | null;
  description?: string | null;
  stock: number;
  price: number;
  image?: string | null;
  images?: string[];
  status?: string;
  createdAt?: string;
}

interface Product {
  id: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  originalPrice?: number | null;
  rating: number;
  sold: number;
  image: string;
  images?: string[];
  badge?: string;
  horsepower?: string | null;
  description?: string | null;
}

interface Order {
  id: string;
  orderNo: string;
  userId: string;
  name: string;
  location: string;
  item: string;
  payment: string;
  status: string;
  date: string;
  hp?: string | null;
  itemType?: string | null;
  price?: number | null;
  hasDownpayment?: boolean;
  downpaymentProof?: string | null;
  notice3Days?: boolean;
  notice3DaysAt?: string | null;
  assignedTech?: string | null;
  scheduledDate?: string | null;
}

interface Installment {
  id: string;
  appId: string;
  userId?: string;
  name: string;
  item: string;
  date: string;
  status: string;
  issue: string;
  term: number;
  employer: string;
  income: string;
  idType: string;
  location?: string;
  assignedTech?: string | null;
  scheduledDate?: string | null;
  user?: {
    id?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string | null;
  };
}

interface DispatchItem {
  id: string;
  dispatchNo: string;
  type: string;
  customerId: string;
  name: string;
  location: string;
  item: string;
  notes: string;
  status: string;
  horsepower?: string | null;
  assignedTechName?: string | null;
  scheduledDate?: string | null;
  technicians?: { id: string; firstName: string; lastName: string }[];
}

interface RegisteredACItem {
  id: string;
  location: string;
  brandModel: string;
  acType: string;
  horsepower: string;
  paymentType: string;
  totalPrice?: number | null;
  months?: number | null;
  pricePerMonth?: number | null;
  lat?: number | null;
  lng?: number | null;
  fullAddress?: string | null;
  purchasedFromStore?: boolean;
  isPaused?: boolean;
  isEnrolledMaintenance?: boolean;
  enrolledAt?: string | null;
  createdAt?: string;
}

interface MaintenanceItem {
  id: string;
  scheduleNo: string;
  customerId: string;
  name: string;
  phone: string;
  address: string;
  item: string;
  serviceType: string;
  scheduledDate: string;
  technicianName: string;
  status: string;
  notes: string;
  lastMaintenance?: string | null;
  technicianId?: string;
  technician?: { id: string; firstName: string; lastName: string; phone?: string; techRank?: string | null };
  customer?: {
    id?: string;
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    registeredACs?: RegisteredACItem[];
  };
  createdAt?: string;
}

interface AppUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  role: 'CUSTOMER' | 'TECHNICIAN' | 'CLERK' | 'ADMIN';
  techRank?: string | null;
  permissions?: string;
  registeredACs?: RegisteredACItem[];
  createdAt: string;
}

const FEATURE_PERMISSIONS = [
  { key: 'inventory', label: 'Unified Inventory', icon: 'fa-boxes-stacked' },
  { key: 'pos', label: 'POS & Checkout', icon: 'fa-cash-register' },
  { key: 'orders', label: 'Orders & Services', icon: 'fa-clipboard-list' },
  { key: 'installments', label: 'Installment Approvals', icon: 'fa-file-invoice-dollar' },
  { key: 'dispatch', label: 'Dispatch & Schedule', icon: 'fa-truck-fast' },
  { key: 'maintenance', label: 'Maintenance Monitoring', icon: 'fa-screwdriver-wrench' },
  { key: 'users', label: 'User Directory', icon: 'fa-users-gear' },
  { key: 'invoices', label: 'Invoices & Billing', icon: 'fa-file-invoice' },
  { key: 'ci', label: 'Credit Investigation (CI Officer)', icon: 'fa-id-card-clip' },
];

const TECH_RANKS = ['Junior Tech', 'Senior Tech', 'Master Tech', 'Lead HVAC Specialist', 'Credit Investigator (CI)', 'CI Officer & Field Tech'];

export default function AdminDashboard() {
  const router = useRouter();
  const { confirm, showAlert, prompt, ModalComponent } = useConfirmModal();

  // Active navigation tab
  const [activeTab, setActiveTab] = useState('tab-inventory');
  const [isAdminSidebarCollapsed, setIsAdminSidebarCollapsed] = useState(false);
  const [adminMobileOpen, setAdminMobileOpen] = useState(false);
  const [kebabOpen, setKebabOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Data states
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [installments, setInstallments] = useState<Installment[]>([]);
  const [dispatch, setDispatch] = useState<DispatchItem[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceItem[]>([]);
  const [technicians, setTechnicians] = useState<{ id: string; firstName: string; lastName: string; techRank?: string | null }[]>([]);
  const [allUsers, setAllUsers] = useState<AppUser[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditEntityFilter, setAuditEntityFilter] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [reportsSubTab, setReportsSubTab] = useState<'reports' | 'invoices'>('reports');
  const [customerReportName, setCustomerReportName] = useState<string>('');
  const [customerReportMonth, setCustomerReportMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [adminComplaints, setAdminComplaints] = useState<any[]>([]);
  const [adminComplaintsLoading, setAdminComplaintsLoading] = useState(false);
  const [complaintReplyDrafts, setComplaintReplyDrafts] = useState<Record<string, string>>({});
  const [complaintTechDrafts, setComplaintTechDrafts] = useState<Record<string, string>>({});
  const [complaintDateDrafts, setComplaintDateDrafts] = useState<Record<string, string>>({});
  const [complaintEditingReply, setComplaintEditingReply] = useState<Record<string, boolean>>({});
  const [complaintEditingAssign, setComplaintEditingAssign] = useState<Record<string, boolean>>({});
  const [complaintSavingId, setComplaintSavingId] = useState<string | null>(null);

  // Inventory Filters
  const [invFilterType, setInvFilterType] = useState<'All' | 'AC' | 'Parts'>('All');
  const [invModelFilter, setInvModelFilter] = useState('All');
  const [invCategoryFilter, setInvCategoryFilter] = useState('All');
  const [invStatusFilter, setInvStatusFilter] = useState('All');

  // Add Product Modal & Multi-image state
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [addItemType, setAddItemType] = useState<'AC' | 'SparePart'>('AC');
  const [addAcCondition, setAddAcCondition] = useState<'Brand New' | 'Second Hand'>('Brand New');
  const [newProductSku, setNewProductSku] = useState('');
  const [newProductImages, setNewProductImages] = useState<string[]>([]);
  const [isUploadingImages, setIsUploadingImages] = useState(false);

  // Dynamic Brands State
  const [brands, setBrands] = useState<{ id: string; name: string; displayName: string; logo?: string | null }[]>([]);
  const [isBrandsModalOpen, setIsBrandsModalOpen] = useState(false);
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandLogo, setNewBrandLogo] = useState('');
  const [isUploadingBrandLogo, setIsUploadingBrandLogo] = useState(false);
  const [isSavingBrand, setIsSavingBrand] = useState(false);

  // Dynamic Service Prices State
  const [servicePrices, setServicePrices] = useState<{ id: string; name: string; price: number; category: string }[]>([]);
  const [isServicePricesModalOpen, setIsServicePricesModalOpen] = useState(false);
  const [servicePriceDrafts, setServicePriceDrafts] = useState<Record<string, string>>({});
  const [newServiceName, setNewServiceName] = useState('');
  const [newServicePrice, setNewServicePrice] = useState('');
  const [newServiceCategory, setNewServiceCategory] = useState<'BOTH' | 'CUSTOMER' | 'TECH'>('BOTH');
  const [isSavingServicePrice, setIsSavingServicePrice] = useState(false);

  // View Item Description Modal & Discount
  const [viewingItem, setViewingItem] = useState<InventoryItem | null>(null);
  const [viewingImageIndex, setViewingImageIndex] = useState(0);
  const [discountPercentInput, setDiscountPercentInput] = useState('');
  const [isApplyingDiscount, setIsApplyingDiscount] = useState(false);

  // POS State (Merged Storefront + Inventory + Discount)
  const [posCart, setPosCart] = useState<(InventoryItem & { cartQty: number })[]>([]);
  const [posFilter, setPosFilter] = useState<'All' | 'AC' | 'Parts'>('All');
  const [posSearch, setPosSearch] = useState('');
  const [posDiscountType, setPosDiscountType] = useState<'none' | 'percent' | 'fixed'>('none');
  const [posDiscountValue, setPosDiscountValue] = useState<number>(0);
  const [showPosCustomerModal, setShowPosCustomerModal] = useState(false);
  const [showPosCashModal, setShowPosCashModal] = useState(false);

  // User Directory State
  const [userRoleFilter, setUserRoleFilter] = useState('ALL');
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [newFirstName, setNewFirstName] = useState('');
  const [newLastName, setNewLastName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'CUSTOMER' | 'TECHNICIAN' | 'ADMIN' | 'CLERK'>('CUSTOMER');
  const [newTechRank, setNewTechRank] = useState('Senior Tech');
  const [isCustomRole, setIsCustomRole] = useState(false);
  const [newCustomRoleTitle, setNewCustomRoleTitle] = useState('');
  const [newPermissions, setNewPermissions] = useState<string[]>([]);

  // Edit User Modal State
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [editRole, setEditRole] = useState<'CUSTOMER' | 'TECHNICIAN' | 'ADMIN' | 'CLERK'>('CUSTOMER');
  const [editTechRank, setEditTechRank] = useState('Senior Tech');
  const [isEditCustomRole, setIsEditCustomRole] = useState(false);
  const [editCustomRoleTitle, setEditCustomRoleTitle] = useState('');
  const [editPermissions, setEditPermissions] = useState<string[]>([]);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Order Details Modal
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<Order | null>(null);

  // Installment Monitoring & Ledger State (Tab 4 & Tab 4B)
  const [selectedInstallment, setSelectedInstallment] = useState<Installment | null>(null);
  const [installmentStatusFilter, setInstallmentStatusFilter] = useState<'ALL' | 'PENDING' | 'CI_ACCEPTED' | 'COMPLETED' | 'REJECTED'>('ALL');
  const [installmentTermFilter, setInstallmentTermFilter] = useState<'ALL' | '6' | '12' | '24'>('ALL');
  const [installmentMonitoringTab, setInstallmentMonitoringTab] = useState<'DOSSIER' | 'SCHEDULE' | 'COMMUNICATION'>('SCHEDULE');
  const [installmentSearch, setInstallmentSearch] = useState('');
  const [ciNotesInput, setCiNotesInput] = useState('');
  const [isSavingCiNotes, setIsSavingCiNotes] = useState(false);
  const [installmentSmsMessage, setInstallmentSmsMessage] = useState('');
  const [isSendingInstallmentSms, setIsSendingInstallmentSms] = useState(false);
  const [recordingPaymentMethod, setRecordingPaymentMethod] = useState<'Cash' | 'GCash' | 'Bank Transfer'>('GCash');
  const [recordingPaymentRef, setRecordingPaymentRef] = useState<string>('');
  const [uploadingProofSlot, setUploadingProofSlot] = useState<1 | 2 | null>(null);
  const [isGcashSettingsOpen, setIsGcashSettingsOpen] = useState(false);
  const [gcashSettingsDraft, setGcashSettingsDraft] = useState({
    gcashQrUrl: '/gcash-qr.svg',
    gcashAccountName: 'FrostTech Cooling Solutions Co.',
    gcashMobile: '0917-888-3767',
  });
  const [uploadingGcashQr, setUploadingGcashQr] = useState(false);
  const [savingGcashSettings, setSavingGcashSettings] = useState(false);
  const [installmentMonitoringPage, setInstallmentMonitoringPage] = useState(1);
  const [installmentMonitoringTermFilter, setInstallmentMonitoringTermFilter] = useState<'ALL' | '6' | '12' | '24'>('ALL');
  const [installmentMonitoringBalanceFilter, setInstallmentMonitoringBalanceFilter] = useState<'ALL' | 'ACTIVE' | 'PAID'>('ALL');

  // Installment Proofs Showcase State
  const [installmentProofs, setInstallmentProofs] = useState<any[]>([]);
  const [showPostProofModal, setShowPostProofModal] = useState(false);
  const [isPostingProof, setIsPostingProof] = useState(false);
  const [proofCustomerName, setProofCustomerName] = useState('');
  const [proofCustomerLocation, setProofCustomerLocation] = useState('');
  const [proofUnitModel, setProofUnitModel] = useState('');
  const [proofUnitType, setProofUnitType] = useState<'Split' | 'Window'>('Split');
  const [proofHorsepower, setProofHorsepower] = useState('1.5 HP');
  const [proofTechnicianName, setProofTechnicianName] = useState('');
  const [proofJobOrderNo, setProofJobOrderNo] = useState('');
  const [proofInstallDate, setProofInstallDate] = useState('');
  const [proofInstallType, setProofInstallType] = useState('Standard Back-to-Back Installation');
  const [proofRating, setProofRating] = useState(5);
  const [proofReview, setProofReview] = useState('');
  const [proofPhotoUrl, setProofPhotoUrl] = useState('/installed-ac/midea1.jpg');
  const [proofPhotoUrl2, setProofPhotoUrl2] = useState('/installed-ac/midea2.jpg');
  const [proofSearchQuery, setProofSearchQuery] = useState('');
  const [proofFilterType, setProofFilterType] = useState<'ALL' | 'Split' | 'Window'>('ALL');

  // Dispatch Filters & Pagination State (10 items per page)
  const [dispatchStatusFilter, setDispatchStatusFilter] = useState<'All' | 'Assigned' | 'Pending' | 'Completed' | 'Flagged'>('All');
  const [dispatchCategoryFilter, setDispatchCategoryFilter] = useState<'ALL' | 'INSTALLATION' | 'CLEANING' | 'REPAIR'>('INSTALLATION');
  const [dispatchInstallationSubFilter, setDispatchInstallationSubFilter] = useState<'ALL' | 'NEW' | 'REINSTALL'>('ALL');
  const [dispatchCleaningSubFilter, setDispatchCleaningSubFilter] = useState<'ALL' | 'STANDARD' | 'DEEP'>('ALL');
  const [dispatchCurrentPage, setDispatchCurrentPage] = useState(1);
  const DISPATCH_PER_PAGE = 10;

  // Service Modification Review State
  const [reviewingModJob, setReviewingModJob] = useState<DispatchItem | null>(null);
  const [isProcessingModReview, setIsProcessingModReview] = useState(false);

  // Flagged AC Tampering Report Modal State
  const [selectedFlaggedJob, setSelectedFlaggedJob] = useState<DispatchItem | null>(null);

  // Dispatch Sidebar Submenu & Flyout State
  const [isDispatchSubmenuOpen, setIsDispatchSubmenuOpen] = useState(true);
  const [isDispatchFlyoutOpen, setIsDispatchFlyoutOpen] = useState(false);

  const handleSelectDispatchCategory = (categoryKey: 'ALL' | 'INSTALLATION' | 'CLEANING' | 'REPAIR', e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    setActiveTab('tab-dispatch');
    setDispatchCategoryFilter(categoryKey);
    setDispatchCurrentPage(1);
    setIsDispatchFlyoutOpen(false);
  };

  // Order & Services Filter State (Separated: Customer Order vs Customer Services, No All button)
  const [orderServiceFilter, setOrderServiceFilter] = useState<'ORDERS' | 'SERVICES'>('ORDERS');
  const [adminCartItems, setAdminCartItems] = useState<any[]>([]);
  const [customerOrderSubTab, setCustomerOrderSubTab] = useState<'PICKUP_ORDERS' | 'CART_HOLDS'>('PICKUP_ORDERS');

  // Sales & Service Reports State
  const [reportsData, setReportsData] = useState<any>(null);
  const [reportsPeriod, setReportsPeriod] = useState<'all' | 'month' | 'week' | 'today'>('all');
  const [reportsStartDate, setReportsStartDate] = useState<string>('');
  const [reportsEndDate, setReportsEndDate] = useState<string>('');
  const [isReportCalOpen, setIsReportCalOpen] = useState<boolean>(false);
  const [reportCalMonth, setReportCalMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportBreakdownTab, setReportBreakdownTab] = useState<'all' | 'unitsSold' | 'unitsCleaned' | 'unitsRepaired' | 'spareParts' | 'transactions'>('all');
  const [reportSearchQuery, setReportSearchQuery] = useState('');

  // Admin Receipt Modal State
  const [adminReceiptData, setAdminReceiptData] = useState<ReceiptData | null>(null);
  const [isAdminReceiptOpen, setIsAdminReceiptOpen] = useState(false);

  const fetchReports = (period: string = reportsPeriod, startDate: string = reportsStartDate, endDate: string = reportsEndDate) => {
    setReportsLoading(true);
    fetch(`/api/reports?period=${period}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        period,
        startDate,
        endDate,
        orders,
        dispatch,
        maintenance,
        invoices,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        setReportsData(data);
        setReportsLoading(false);
      })
      .catch(() => {
        fetch(`/api/reports?period=${period}`)
          .then((r) => r.json())
          .then((data) => {
            setReportsData(data);
            setReportsLoading(false);
          })
          .catch((err) => {
            console.error('Failed to load reports:', err);
            setReportsLoading(false);
          });
      });
  };

  useEffect(() => {
    if (activeTab === 'tab-reports') {
      fetchReports(reportsPeriod, reportsStartDate, reportsEndDate);
    }
  }, [activeTab, reportsPeriod, reportsStartDate, reportsEndDate, orders, dispatch, maintenance]);

  const fetchAuditLogs = async () => {
    setAuditLoading(true);
    try {
      const params = new URLSearchParams({ limit: '100' });
      if (auditEntityFilter) params.set('entity', auditEntityFilter);
      if (auditActionFilter) params.set('action', auditActionFilter);
      if (auditSearch.trim()) params.set('search', auditSearch.trim());
      const res = await fetch(`/api/audit-logs?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data.logs || []);
        setAuditTotal(data.total || 0);
      }
    } catch (err) {
      console.error('Failed to fetch audit logs:', err);
    } finally {
      setAuditLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'tab-audit-logs') {
      fetchAuditLogs();
    }
    if (activeTab === 'tab-complaints') {
      setAdminComplaintsLoading(true);
      fetch('/api/complaints')
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => {
          if (Array.isArray(data)) setAdminComplaints(data);
        })
        .catch(console.error)
        .finally(() => setAdminComplaintsLoading(false));
    }
  }, [activeTab, auditEntityFilter, auditActionFilter]);

  const openAdminReceipt = (item: any) => {
    const isSpare = item.typeBadge === 'Spare Part' || /refrigerant|capacitor|copper|bracket|part|filter|freon/i.test(item.item || '');
    const isClean = item.typeBadge === 'Unit Cleaned' || /clean|wash|flushing/i.test(item.category || item.serviceType || item.item || '');
    const isRepair = item.typeBadge === 'Unit Repaired' || /repair|recharge|leak|troubleshoot/i.test(item.category || item.serviceType || item.item || '');
    const cat = isClean ? 'Cleaning Service' : isRepair ? 'Repair / Service' : isSpare ? 'Spare Part' : 'AC Unit';
    const amount = Number(item.amount || item.price || item.cost || (isClean ? 950 : isRepair ? 1850 : isSpare ? 2500 : 32000));

    const rData: ReceiptData = {
      receiptNo: item.referenceNo ? `FT-REC-${item.referenceNo.replace(/[^0-9]/g, '') || Math.floor(1000 + Math.random() * 9000)}` : `FT-REC-${Math.floor(1000 + Math.random() * 9000)}`,
      orderNo: item.referenceNo || item.orderNo || item.dispatchNo || undefined,
      date: item.date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      customerName: item.customerName || item.name || 'Valued Customer',
      customerPhone: item.customerPhone || item.phone || undefined,
      location: item.customerLocation || item.location || 'Metro Manila, Philippines',
      paymentMethod: item.paymentMethod || item.payment || 'Cash on Delivery',
      status: item.status === 'Completed' || item.status === 'Paid' ? 'Paid' : (item.status || 'Completed'),
      items: [
        {
          name: item.item || 'AC Unit / Service',
          category: cat,
          quantity: item.quantity || 1,
          price: amount,
          horsepower: item.horsepower || undefined,
        },
      ],
      subtotal: amount,
      deliveryFee: 0,
      installationFee: 0,
      totalAmount: amount,
      notes: `FrostTech Official Sales & Service Receipt (${cat}).`,
      technicianName: item.technician || item.assignedTech || undefined,
    };

    setAdminReceiptData(rData);
    setIsAdminReceiptOpen(true);
  };

  // Order Acceptance & Scheduling Modal State (Tab 3)
  const [selectedOrderToSchedule, setSelectedOrderToSchedule] = useState<Order | null>(null);
  const [orderScheduleTechId, setOrderScheduleTechId] = useState<string>('');
  const [orderScheduleDate, setOrderScheduleDate] = useState<string>('');
  const [orderScheduleTimeSlot, setOrderScheduleTimeSlot] = useState<string>('Morning (08:00 AM - 12:00 PM)');
  const [orderScheduleNotes, setOrderScheduleNotes] = useState<string>('');
  const [overrideDownpayment, setOverrideDownpayment] = useState<boolean>(false);
  const [isSubmittingOrderSchedule, setIsSubmittingOrderSchedule] = useState<boolean>(false);

  // Installment Acceptance & Scheduling Modal State (Tab 4)
  const [selectedInstallmentToSchedule, setSelectedInstallmentToSchedule] = useState<Installment | null>(null);
  const [installmentScheduleTechId, setInstallmentScheduleTechId] = useState<string>('');
  const [installmentScheduleDate, setInstallmentScheduleDate] = useState<string>('');
  const [installmentScheduleTimeSlot, setInstallmentScheduleTimeSlot] = useState<string>('Morning (08:00 AM - 12:00 PM)');
  const [installmentScheduleNotes, setInstallmentScheduleNotes] = useState<string>('');
  const [isSubmittingInstallmentSchedule, setIsSubmittingInstallmentSchedule] = useState<boolean>(false);

  // Credit Investigation (CI) Acceptance & Dispatch Modal State
  const [selectedInstallmentForCi, setSelectedInstallmentForCi] = useState<Installment | null>(null);
  const [ciAssignTechId, setCiAssignTechId] = useState<string>('');
  const [ciInspectionNotes, setCiInspectionNotes] = useState<string>('');
  const [isSubmittingCiAccept, setIsSubmittingCiAccept] = useState<boolean>(false);

  // Service Assignment & Scheduling Modal State
  const [selectedServiceToSchedule, setSelectedServiceToSchedule] = useState<MaintenanceItem | null>(null);
  const [scheduleTechId, setScheduleTechId] = useState<string>('');
  const [scheduleDate, setScheduleDate] = useState<string>('');
  const [scheduleTimeSlot, setScheduleTimeSlot] = useState<string>('Morning (08:00 AM - 12:00 PM)');
  const [scheduleNotes, setScheduleNotes] = useState<string>('');

  // Maintenance Details & AC Assignment Modal State (Tab 6)
  const [selectedMaintenanceModal, setSelectedMaintenanceModal] = useState<MaintenanceItem | null>(null);
  const [maintScheduleTechId, setMaintScheduleTechId] = useState<string>('');
  const [maintScheduleDate, setMaintScheduleDate] = useState<string>('');
  const [maintLastDate, setMaintLastDate] = useState<string>('');
  const [maintScheduleTimeSlot, setMaintScheduleTimeSlot] = useState<string>('Morning (08:00 AM - 12:00 PM)');
  const [maintStatus, setMaintStatus] = useState<string>('SCHEDULED');
  const [maintNotes, setMaintNotes] = useState<string>('');
  const [isSavingMaintenance, setIsSavingMaintenance] = useState<boolean>(false);

  // Customer Services sub-filter (All, Cleaning, Repair, Re-installation)
  const [serviceTypeFilter, setServiceTypeFilter] = useState<'ALL' | 'CLEANING' | 'REPAIR' | 'REINSTALLATION'>('ALL');

  // 8-items-per-page pagination states
  const ITEMS_PER_PAGE_8 = 8;
  const [ordersPage, setOrdersPage] = useState(1);
  const [cartHoldsPage, setCartHoldsPage] = useState(1);
  const [servicesPage, setServicesPage] = useState(1);
  const [installmentsPage, setInstallmentsPage] = useState(1);
  const [maintenancePage, setMaintenancePage] = useState(1);
  const [invoicesPage, setInvoicesPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : { authenticated: false, user: null }))
      .then((data) => {
        if (cancelled) return;
        if (!data?.authenticated || !data?.user) {
          sessionStorage.clear();
          router.replace('/login');
          return;
        }
        if (data.user.role !== 'ADMIN') {
          if (data.user.role === 'TECHNICIAN') {
            router.replace('/technician');
          } else {
            router.replace('/profile');
          }
          return;
        }

        sessionStorage.setItem('isLoggedIn', 'true');
        sessionStorage.setItem('isAdmin', 'true');
        sessionStorage.setItem('userId', data.user.id);
        sessionStorage.setItem('userEmail', data.user.email);
        sessionStorage.setItem('userName', `${data.user.firstName} ${data.user.lastName}`);
        sessionStorage.setItem('userRole', data.user.role);
        setIsLoggedIn(true);
        setAuthChecked(true);

        // Fetch initial datasets
        fetch('/api/inventory').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setInventory(data); }).catch(console.error);
        fetch('/api/brands').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setBrands(data); }).catch(console.error);
        fetch('/api/service-prices')
          .then((r) => r.json())
          .then((data) => {
            if (Array.isArray(data)) {
              setServicePrices(data);
              const drafts: Record<string, string> = {};
              data.forEach((s: any) => { drafts[s.id] = String(s.price); });
              setServicePriceDrafts(drafts);
            }
          })
          .catch(console.error);
        fetch('/api/orders').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setOrders(data); }).catch(console.error);
        fetch('/api/payment-settings', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((data) => { if (data?.gcashQrUrl) setGcashSettingsDraft({ gcashQrUrl: data.gcashQrUrl, gcashAccountName: data.gcashAccountName || 'FrostTech Cooling Solutions Co.', gcashMobile: data.gcashMobile || '0917-888-3767' }); }).catch(console.error);
        fetch('/api/installments').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setInstallments(data); }).catch(console.error);
        fetch('/api/installment-proofs').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setInstallmentProofs(data); }).catch(console.error);
        fetch('/api/dispatch').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setDispatch(data); }).catch(console.error);
        fetch('/api/maintenance').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setMaintenance(data); }).catch(console.error);
        fetch('/api/users/technicians').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setTechnicians(data); }).catch(console.error);
        fetch('/api/users').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setAllUsers(data); }).catch(console.error);
        fetch('/api/invoices').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setInvoices(data); }).catch(console.error);
        fetch('/api/cart?admin=true').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setAdminCartItems(data); }).catch(console.error);
      })
      .catch(() => {
        if (!cancelled) router.replace('/login');
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleLogout = async (e: React.MouseEvent) => {
    e.preventDefault();
    await fetch('/api/logout', { method: 'POST' }).catch(() => {});
    sessionStorage.clear();
    router.push('/login');
  };

  // ==========================================
  // INVENTORY ACTIONS
  // ==========================================
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingImages(true);
    const filesToProcess = Array.from(files).slice(0, 4 - newProductImages.length);

    try {
      const uploadedUrls = await Promise.all(
        filesToProcess.map((file) => compressAndUploadImage(file, 'products', 800))
      );
      const validImages = uploadedUrls.filter(Boolean);
      setNewProductImages((prev) => [...prev, ...validImages].slice(0, 4));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to upload product image.';
      showAlert({ title: 'Upload Failed', message: msg, type: 'error' });
    } finally {
      setIsUploadingImages(false);
    }

    // Reset input value to allow re-selection of same files if needed
    e.target.value = '';
  };

  const handleRemoveImage = (index: number) => {
    setNewProductImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddProductSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const sku = formData.get('sku') as string;
    const brand = formData.get('brand') as string;
    const model = formData.get('model') as string;
    const category = formData.get('category') as string;
    const horsepower = formData.get('horsepower') as string;
    const description = formData.get('description') as string;
    const stock = parseInt(formData.get('stock') as string, 10);
    const price = parseFloat(formData.get('price') as string);

    if (!sku || !brand || !model || !category || isNaN(price)) {
      showAlert({ title: 'Validation', message: 'Please fill out all required product fields.', type: 'warning' });
      return;
    }

    const cleanSku = (sku || '').trim();
    const existingSku = inventory.find((item) => item.sku?.toLowerCase() === cleanSku.toLowerCase());
    if (existingSku) {
      showAlert({
        title: 'Duplicate SKU Code',
        message: `The SKU code "${cleanSku}" is already used by "${existingSku.brand} ${existingSku.model}". Please choose a different unique SKU code.`,
        type: 'warning',
      });
      return;
    }

    const conditionLabel = addItemType === 'AC' ? addAcCondition : 'Brand New';
    const isConfirmed = await confirm({
      title: 'Add Product',
      message: `Add ${brand} ${model} to inventory? It will automatically be marked ${conditionLabel} and published to the storefront.`,
      confirmText: 'Add Product',
    });
    if (!isConfirmed) return;

    try {
      const res = await fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku,
          brand,
          model,
          category,
          horsepower: horsepower || 'N/A',
          description: description || 'High quality cooling solution unit.',
          stock: stock || 0,
          price,
          condition: conditionLabel,
          images: newProductImages.length > 0 ? newProductImages : ['https://via.placeholder.com/300'],
        }),
      });

      if (res.ok) {
        setNewProductImages([]);
        setNewProductSku('');
        fetch('/api/inventory').then((r) => r.json()).then(setInventory).catch(console.error);
        await showAlert({ title: 'Success', message: 'Product added to inventory & storefront successfully!' });
        setIsAddProductModalOpen(false);
      } else {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to add product');
      }
    } catch (err: any) {
      console.error(err);
      showAlert({ title: 'Error', message: err.message || 'Failed to add product', type: 'error' });
    }
  };

  const handleRestock = async (item: InventoryItem) => {
    const qtyStr = await prompt({
      title: 'Restock Inventory',
      message: `Enter quantity to add to stock for ${item.brand} ${item.model}:`,
      placeholder: 'Quantity',
      numericOnly: true,
    });
    if (!qtyStr) return;
    const qty = parseInt(qtyStr, 10);
    if (isNaN(qty) || qty <= 0) {
      showAlert({ title: 'Invalid Quantity', message: 'Please enter a valid whole number greater than 0.', type: 'warning' });
      return;
    }

    try {
      const res = await fetch('/api/inventory', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, stock: item.stock + qty }),
      });
      if (res.ok) {
        setInventory(inventory.map((i) => (i.id === item.id ? { ...i, stock: i.stock + qty } : i)));
        setViewingItem((prev) => (prev && prev.id === item.id ? { ...prev, stock: prev.stock + qty } : prev));
        showAlert({ title: 'Restocked', message: `Added ${qty} units to ${item.brand} ${item.model}.` });
      }
    } catch (err) {
      console.error(err);
      alert('Error updating stock');
    }
  };

  // Filtered inventory items
  const filteredInventory = inventory.filter((item) => {
    const cat = (item.category || '').toLowerCase();
    const isSpare = cat.includes('part') || cat.includes('accessories');
    if (invFilterType === 'AC' && isSpare) return false;
    if (invFilterType === 'Parts' && !isSpare) return false;
    if (invModelFilter !== 'All' && !(item.model || '').toLowerCase().includes(invModelFilter.toLowerCase())) return false;
    if (invCategoryFilter !== 'All' && item.category !== invCategoryFilter) return false;
    if (invStatusFilter !== 'All') {
      const status = item.stock > 5 ? 'In Stock' : item.stock > 0 ? 'Low Stock' : 'Out of Stock';
      if (status !== invStatusFilter) return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        (item.brand || '').toLowerCase().includes(q) ||
        (item.model || '').toLowerCase().includes(q) ||
        (item.sku || '').toLowerCase().includes(q) ||
        (item.category || '').toLowerCase().includes(q) ||
        (item.horsepower || '').toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Unique models for dropdown filter
  const uniqueModels = Array.from(new Set(inventory.map((i) => i.model))).filter(Boolean).slice(0, 20);

  // ==========================================
  // INVENTORY & SALES PDF DOWNLOAD HANDLERS
  // ==========================================
  const handleDownloadInventoryPdf = () => {
    try {
      const itemsToPrint = filteredInventory.length > 0 ? filteredInventory : inventory;
      const totalUnits = itemsToPrint.reduce((sum, i) => sum + (Number(i.stock) || 0), 0);
      const totalAssetVal = itemsToPrint.reduce((sum, i) => sum + ((Number(i.price) || 0) * (Number(i.stock) || 0)), 0);

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();

      // Top branding banner
      doc.setFillColor(5, 46, 128); // #052e80
      doc.rect(0, 0, pageWidth, 60, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('FROSTTECH AIR CONDITIONING SERVICES', 40, 28);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text('OFFICIAL INVENTORY VALUATION & AUDIT REPORT', 40, 44);

      // Metadata details
      const todayStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      doc.setTextColor(71, 85, 105);
      doc.setFontSize(9);
      doc.text(`Generated: ${todayStr}`, 40, 78);
      doc.text(`Category Filter: ${invCategoryFilter}`, 220, 78);
      doc.text(`Total SKU Items: ${itemsToPrint.length}`, 400, 78);

      // Highlight boxes
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(40, 90, 220, 42, 6, 6, 'F');
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(100, 116, 139);
      doc.text('TOTAL UNITS IN WAREHOUSE', 50, 106);
      doc.setFontSize(14);
      doc.setTextColor(5, 46, 128);
      doc.text(`${totalUnits.toLocaleString()} Units`, 50, 124);

      doc.setFillColor(240, 253, 244);
      doc.roundedRect(280, 90, 280, 42, 6, 6, 'F');
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(22, 101, 52);
      doc.text('TOTAL ASSET VALUATION (PHP)', 290, 106);
      doc.setFontSize(14);
      doc.setTextColor(21, 128, 61);
      doc.text(`PHP ${totalAssetVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 290, 124);

      // Table data
      const tableData = itemsToPrint.map((item, idx) => {
        const stockVal = (Number(item.price) || 0) * (Number(item.stock) || 0);
        const status = item.stock > 5 ? 'In Stock' : item.stock > 0 ? 'Low Stock' : 'Out of Stock';
        return [
          String(idx + 1),
          item.sku || 'N/A',
          `${item.brand || ''} ${item.model || ''}`.trim(),
          item.category || 'N/A',
          item.horsepower || 'N/A',
          `PHP ${Number(item.price || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
          String(item.stock),
          `PHP ${stockVal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
          status,
        ];
      });

      autoTable(doc, {
        startY: 144,
        head: [['#', 'SKU', 'Brand & Model', 'Category', 'HP', 'Unit Price', 'Stock', 'Asset Value', 'Status']],
        body: tableData,
        theme: 'striped',
        headStyles: {
          fillColor: [5, 46, 128],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'left',
        },
        styles: {
          fontSize: 7.5,
          cellPadding: 4,
          textColor: [30, 41, 59],
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 25 },
          1: { fontStyle: 'bold', cellWidth: 65 },
          2: { cellWidth: 160 },
          3: { cellWidth: 85 },
          4: { halign: 'center', cellWidth: 40 },
          5: { halign: 'right', cellWidth: 80 },
          6: { halign: 'center', fontStyle: 'bold', cellWidth: 40 },
          7: { halign: 'right', fontStyle: 'bold', textColor: [2, 132, 199], cellWidth: 85 },
          8: { halign: 'center', cellWidth: 65 },
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        margin: { left: 40, right: 40 },
        didDrawPage: (data) => {
          const pageCount = doc.getNumberOfPages();
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          doc.text(
            `Page ${data.pageNumber} of ${pageCount} | FrostTech Inventory System`,
            pageWidth / 2,
            doc.internal.pageSize.getHeight() - 15,
            { align: 'center' }
          );
        },
      });

      doc.save(`FrostTech_Inventory_Report_${new Date().toISOString().split('T')[0]}.pdf`);
      showAlert({ title: 'Download Complete', message: 'Inventory report PDF has been downloaded successfully to your device.', type: 'info' });
    } catch (err) {
      console.error('Failed to generate inventory PDF:', err);
      showAlert({ title: 'PDF Error', message: 'Error generating inventory PDF.', type: 'warning' });
    }
  };

  const handleDownloadInvoicesPdf = () => {
    try {
      const invoicesToPrint = filteredInvoices;
      if (invoicesToPrint.length === 0) {
        showAlert({ title: 'No Invoices', message: 'There are no service invoices to export.', type: 'warning' });
        return;
      }
      const totalRevenue = invoicesToPrint.reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0);

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();

      // Top branding banner
      doc.setFillColor(5, 46, 128);
      doc.rect(0, 0, pageWidth, 60, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('FROSTTECH AIR CONDITIONING SERVICES', 40, 28);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text('OFFICIAL SERVICE INVOICES REPORT', 40, 44);

      const todayStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      doc.setTextColor(71, 85, 105);
      doc.setFontSize(9);
      doc.text(`Generated: ${todayStr}`, 40, 78);
      doc.text(`Total Invoices: ${invoicesToPrint.length}`, 260, 78);

      // Summary boxes
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(40, 90, 220, 42, 6, 6, 'F');
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(100, 116, 139);
      doc.text('TOTAL SERVICE INVOICES', 50, 106);
      doc.setFontSize(14);
      doc.setTextColor(5, 46, 128);
      doc.text(`${invoicesToPrint.length.toLocaleString()} Invoices`, 50, 124);

      doc.setFillColor(240, 253, 244);
      doc.roundedRect(280, 90, 280, 42, 6, 6, 'F');
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(22, 101, 52);
      doc.text('TOTAL INVOICE REVENUE (PHP)', 290, 106);
      doc.setFontSize(14);
      doc.setTextColor(21, 128, 61);
      doc.text(`PHP ${totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 290, 124);

      const tableData = invoicesToPrint.map((inv, idx) => [
        String(idx + 1),
        inv.invoiceNo || 'N/A',
        inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A',
        inv.customerName || 'N/A',
        inv.serviceType || 'N/A',
        inv.acUnit || 'N/A',
        inv.technicianName || 'Unassigned',
        inv.paymentMethod || 'Cash',
        `PHP ${Number(inv.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
        inv.status || 'Paid',
      ]);

      autoTable(doc, {
        startY: 144,
        head: [['#', 'Invoice #', 'Date', 'Customer', 'Service Type', 'AC Unit', 'Technician', 'Payment', 'Amount', 'Status']],
        body: tableData,
        theme: 'striped',
        headStyles: {
          fillColor: [5, 46, 128],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'left',
        },
        styles: {
          fontSize: 7.5,
          cellPadding: 4,
          textColor: [30, 41, 59],
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 24 },
          1: { fontStyle: 'bold', cellWidth: 72 },
          2: { cellWidth: 65 },
          3: { cellWidth: 100 },
          4: { cellWidth: 85 },
          5: { cellWidth: 110 },
          6: { cellWidth: 90 },
          7: { cellWidth: 60 },
          8: { halign: 'right', fontStyle: 'bold', textColor: [2, 132, 199], cellWidth: 75 },
          9: { halign: 'center', cellWidth: 55 },
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        margin: { left: 40, right: 40 },
        didDrawPage: (data) => {
          const pageCount = doc.getNumberOfPages();
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          doc.text(
            `Page ${data.pageNumber} of ${pageCount} | FrostTech Service Invoices`,
            pageWidth / 2,
            doc.internal.pageSize.getHeight() - 15,
            { align: 'center' }
          );
        },
      });

      doc.save(`FrostTech_Service_Invoices_Report_${new Date().toISOString().split('T')[0]}.pdf`);
      showAlert({ title: 'Download Complete', message: 'Service invoices report PDF has been downloaded successfully to your device.', type: 'info' });
    } catch (err) {
      console.error('Failed to generate invoices PDF:', err);
      showAlert({ title: 'PDF Error', message: 'Error generating service invoices PDF.', type: 'warning' });
    }
  };

  const handlePrintInventoryReport = () => {
    handleDownloadInventoryPdf();
  };

  const handlePrintInventoryHtml_deprecated = () => {
    const itemsToPrint = filteredInventory.length > 0 ? filteredInventory : inventory;
    const totalUnits = itemsToPrint.reduce((sum, i) => sum + (Number(i.stock) || 0), 0);
    const totalAssetVal = itemsToPrint.reduce((sum, i) => sum + ((Number(i.price) || 0) * (Number(i.stock) || 0)), 0);

    const rowsHtml = itemsToPrint.map((item, idx) => {
      const stockVal = (Number(item.price) || 0) * (Number(item.stock) || 0);
      return `
        <tr>
          <td style="padding: 7px 8px; border: 1px solid #e2e8f0; text-align: center;">${idx + 1}</td>
          <td style="padding: 7px 8px; border: 1px solid #e2e8f0; font-weight: bold; font-family: monospace;">${item.sku}</td>
          <td style="padding: 7px 8px; border: 1px solid #e2e8f0;"><strong>${item.brand}</strong> ${item.model}</td>
          <td style="padding: 7px 8px; border: 1px solid #e2e8f0;">${item.category}</td>
          <td style="padding: 7px 8px; border: 1px solid #e2e8f0; text-align: center;">${item.horsepower || 'N/A'}</td>
          <td style="padding: 7px 8px; border: 1px solid #e2e8f0; text-align: right;">₱${Number(item.price).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
          <td style="padding: 7px 8px; border: 1px solid #e2e8f0; text-align: center; font-weight: bold;">${item.stock}</td>
          <td style="padding: 7px 8px; border: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: #0284c7;">₱${stockVal.toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
          <td style="padding: 7px 8px; border: 1px solid #e2e8f0; text-align: center;">
            <span style="display: inline-block; padding: 2px 7px; border-radius: 4px; font-size: 11px; font-weight: bold; background: ${item.stock > 5 ? '#dcfce7' : item.stock > 0 ? '#fef3c7' : '#fee2e2'}; color: ${item.stock > 5 ? '#15803d' : item.stock > 0 ? '#b45309' : '#b91c1c'};">
              ${item.stock > 5 ? 'In Stock' : item.stock > 0 ? 'Low Stock' : 'Out of Stock'}
            </span>
          </td>
        </tr>
      `;
    }).join('');

    const htmlContent = `<!DOCTYPE html>
<html>
<head>
  <title>FrostTech Inventory &amp; Valuation Report - ${new Date().toLocaleDateString()}</title>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; padding: 0; margin: 0; color: #1e293b; background: #f8fafc; }
    .page-wrap { max-width: 960px; margin: 0 auto; padding: 2rem; background: #ffffff; min-height: 100vh; box-sizing: border-box; }
    h1 { color: #052e80; margin: 0 0 4px; font-size: 24px; font-weight: 800; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 1rem; }
    th { background: #052e80; color: #ffffff; padding: 8px 10px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid #052e80; text-align: left; }
    .no-print { background: #052e80; color: white; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; position: sticky; top: 0; z-index: 100; box-shadow: 0 2px 8px rgba(0,0,0,0.15); }
    @media print {
      .no-print { display: none !important; }
      body { background: #ffffff !important; }
      .page-wrap { padding: 0 !important; max-width: 100% !important; }
      @page { margin: 1.5cm; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <div style="font-weight: 700; font-size: 14px;">🖨️ FrostTech Inventory Report — Print Preview</div>
    <div>
      <button onclick="window.print()" style="background: #0284c7; color: white; border: none; padding: 7px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; margin-right: 8px;">Print Report</button>
      <button onclick="window.close()" style="background: rgba(255,255,255,0.2); color: white; border: none; padding: 7px 12px; border-radius: 6px; cursor: pointer; color: #fff;">Close Window</button>
    </div>
  </div>

  <div class="page-wrap">
    <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #052e80; padding-bottom: 1rem;">
      <div>
        <h1>FrostTech Cooling Solutions Co.</h1>
        <div style="font-size: 13px; color: #475569; font-weight: 600;">Official Inventory &amp; Stock Valuation Audit</div>
        <div style="font-size: 12px; color: #64748b; margin-top: 2px;">Filtered Category: <strong>${invFilterType === 'All' ? 'All Products &amp; Parts' : invFilterType === 'AC' ? 'Air Conditioners Only' : 'Spare Parts Only'}</strong></div>
      </div>
      <div style="text-align: right; font-size: 12px; color: #64748b;">
        <div>Date: <strong>${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</strong></div>
        <div>Unique SKUs: <strong>${itemsToPrint.length} items</strong></div>
        <div style="margin-top: 4px; font-size: 14px; font-weight: 800; color: #0284c7;">Asset Value: ₱${totalAssetVal.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th style="width: 35px; text-align: center;">#</th>
          <th>SKU</th>
          <th>Item / Model</th>
          <th>Category</th>
          <th style="text-align: center;">HP</th>
          <th style="text-align: right;">Unit Price</th>
          <th style="text-align: center;">Stock</th>
          <th style="text-align: right;">Total Valuation</th>
          <th style="text-align: center;">Status</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div style="margin-top: 1.5rem; display: flex; justify-content: space-between; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 18px; font-size: 13px;">
      <div>Total Stock Units On Hand: <strong style="color: #0f172a; font-size: 15px;">${totalUnits}</strong> units</div>
      <div>Total Stock Asset Valuation: <strong style="color: #059669; font-size: 15px;">₱${totalAssetVal.toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong></div>
    </div>

    <div style="margin-top: 3rem; display: flex; justify-content: space-between; font-size: 12px; color: #475569; border-top: 1px dashed #cbd5e1; padding-top: 1.5rem;">
      <div>
        <div style="border-top: 1px solid #94a3b8; width: 200px; padding-top: 4px; text-align: center; margin-top: 40px;">
          <strong>Inventory Officer</strong><br/>FrostTech Warehouse
        </div>
      </div>
      <div>
        <div style="border-top: 1px solid #94a3b8; width: 200px; padding-top: 4px; text-align: center; margin-top: 40px;">
          <strong>Warehouse Manager</strong><br/>Audit &amp; Operations
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

    printHtml(htmlContent);
  };

  // Helper to reliably print HTML reports without being blocked by browser popup blockers on Vercel/HTTPS
  const printHtml = (htmlContent: string) => {
    // 1. Try window.open popup first
    let printWindow: Window | null = null;
    try {
      printWindow = window.open('', '_blank');
    } catch {
      printWindow = null;
    }

    if (printWindow && !printWindow.closed) {
      try {
        printWindow.document.open();
        printWindow.document.write(htmlContent);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          try { printWindow?.print(); } catch {}
        }, 500);
        return;
      } catch (err) {
        console.warn('Direct popup write failed, falling back to hidden iframe:', err);
      }
    }

    // 2. Hidden iframe print fallback (completely bypasses popup blockers on Vercel/production)
    try {
      const oldFrame = document.getElementById('frosttech-print-frame');
      if (oldFrame) {
        try { document.body.removeChild(oldFrame); } catch {}
      }

      const printFrame = document.createElement('iframe');
      printFrame.id = 'frosttech-print-frame';
      printFrame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
      document.body.appendChild(printFrame);

      const frameDoc = printFrame.contentWindow?.document || printFrame.contentDocument;
      if (frameDoc && printFrame.contentWindow) {
        frameDoc.open();
        frameDoc.write(htmlContent);
        frameDoc.close();

        setTimeout(() => {
          try {
            printFrame.contentWindow?.focus();
            printFrame.contentWindow?.print();
          } catch (e) {
            console.error('Iframe print error:', e);
            showAlert({ title: 'Print Notice', message: 'If the print dialog did not open, please allow popups in your browser settings.', type: 'info' });
          }
          setTimeout(() => {
            try {
              if (document.body.contains(printFrame)) {
                document.body.removeChild(printFrame);
              }
            } catch {}
          }, 3000);
        }, 400);
        return;
      }
    } catch (err) {
      console.error('Hidden iframe print error:', err);
    }

    // 3. Blob URL fallback if both direct popup and iframe fail
    try {
      const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const tempLink = document.createElement('a');
      tempLink.href = blobUrl;
      tempLink.target = '_blank';
      tempLink.rel = 'noopener noreferrer';
      document.body.appendChild(tempLink);
      tempLink.click();
      document.body.removeChild(tempLink);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch (e) {
      showAlert({ title: 'Print Blocked', message: 'Please allow popups or enable printing in your browser.', type: 'warning' });
    }
  };

  const handleDownloadSalesPdf = async (period: string = reportsPeriod) => {
    try {
      let data = reportsData;

      // If reportsData is not loaded yet (e.g. clicked from Inventory tab), fetch it first
      if (!data) {
        try {
          const res = await fetch(`/api/reports?period=${period}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              period,
              orders,
              dispatch,
              maintenance,
              invoices,
            }),
          });
          if (res.ok) {
            data = await res.json();
            setReportsData(data);
          } else {
            const fallbackRes = await fetch(`/api/reports?period=${period}`);
            if (fallbackRes.ok) {
              data = await fallbackRes.json();
              setReportsData(data);
            }
          }
        } catch (err) {
          console.error('Failed to load reports for PDF:', err);
        }
      }

      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();

      // Top branding banner
      doc.setFillColor(5, 46, 128); // #052e80
      doc.rect(0, 0, pageWidth, 60, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('FROSTTECH AIR CONDITIONING SERVICES', 40, 28);

      const periodLabel = period === 'today' ? 'Today' : period === 'week' ? 'This Week' : period === 'month' ? 'This Month' : 'All Time';
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text(`OFFICIAL SALES & REVENUE REPORT (${periodLabel.toUpperCase()})`, 40, 44);

      // Metadata
      const todayStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
      doc.setTextColor(71, 85, 105);
      doc.setFontSize(9);
      doc.text(`Report Period: ${periodLabel}`, 40, 78);
      doc.text(`Generated Date: ${todayStr}`, 240, 78);

      const totalRev = Number(data?.metrics?.totalRevenue ?? 0);
      const unitsSold = data?.metrics?.unitsSold?.count ?? 0;
      const unitsSoldRev = Number(data?.metrics?.unitsSold?.revenue ?? 0);
      const cleanedCount = data?.metrics?.unitsCleaned?.count ?? 0;
      const cleanedRev = Number(data?.metrics?.unitsCleaned?.revenue ?? 0);
      const repairCount = data?.metrics?.unitsRepaired?.count ?? 0;
      const repairRev = Number(data?.metrics?.unitsRepaired?.revenue ?? 0);
      const partsCount = data?.metrics?.sparePartsPurchased?.count ?? 0;
      const partsRev = Number(data?.metrics?.sparePartsPurchased?.revenue ?? 0);

      // Total Revenue Banner
      doc.setFillColor(240, 253, 244);
      doc.roundedRect(40, 90, pageWidth - 80, 44, 6, 6, 'F');
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(22, 101, 52);
      doc.text('TOTAL AUDITED BUSINESS REVENUE', 52, 105);
      doc.setFontSize(16);
      doc.setTextColor(21, 128, 61);
      doc.text(`PHP ${totalRev.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 52, 124);

      // 4 Metric Summary Boxes
      const boxW = (pageWidth - 80 - 30) / 4;
      const boxY = 144;
      const metrics = [
        { label: 'AC UNITS SOLD', val: `${unitsSold} Units`, sub: `PHP ${unitsSoldRev.toLocaleString()}`, bg: [238, 242, 255], col: [67, 56, 202] },
        { label: 'UNITS CLEANED', val: `${cleanedCount} Units`, sub: `PHP ${cleanedRev.toLocaleString()}`, bg: [240, 253, 250], col: [15, 118, 110] },
        { label: 'UNITS REPAIRED', val: `${repairCount} Units`, sub: `PHP ${repairRev.toLocaleString()}`, bg: [254, 242, 242], col: [185, 28, 28] },
        { label: 'PARTS PURCHASED', val: `${partsCount} Parts`, sub: `PHP ${partsRev.toLocaleString()}`, bg: [254, 249, 195], col: [161, 98, 7] },
      ];

      metrics.forEach((m, i) => {
        const x = 40 + i * (boxW + 10);
        doc.setFillColor(m.bg[0], m.bg[1], m.bg[2]);
        doc.roundedRect(x, boxY, boxW, 44, 4, 4, 'F');
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(m.col[0], m.col[1], m.col[2]);
        doc.text(m.label, x + 6, boxY + 13);
        doc.setFontSize(10.5);
        doc.text(m.val, x + 6, boxY + 26);
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.text(m.sub, x + 6, boxY + 38);
      });

      // 1. AC Units Sold by Brand Table
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text('1. AC Units Sold by Brand', 40, 208);

      const brandData = (data?.metrics?.unitsSold?.brandBreakdown || []).map((b: any, idx: number) => [
        String(idx + 1),
        b.brand || 'Unknown',
        String(b.count || 0),
        `PHP ${Number(b.revenue || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
        totalRev > 0 ? `${((Number(b.revenue || 0) / totalRev) * 100).toFixed(1)}%` : '0%',
      ]);

      autoTable(doc, {
        startY: 215,
        head: [['#', 'Brand', 'Units Sold', 'Total Revenue', 'Rev Share']],
        body: brandData.length > 0 ? brandData : [['-', 'No AC sales recorded for this period', '0', 'PHP 0.00', '0%']],
        theme: 'striped',
        headStyles: { fillColor: [5, 46, 128], fontSize: 8, fontStyle: 'bold' },
        styles: { fontSize: 7.5, cellPadding: 4 },
        columnStyles: {
          0: { halign: 'center', cellWidth: 30 },
          1: { fontStyle: 'bold' },
          2: { halign: 'center' },
          3: { halign: 'right', fontStyle: 'bold', textColor: [5, 150, 105] },
          4: { halign: 'right' },
        },
        margin: { left: 40, right: 40 },
      });

      // 2. Services Breakdown Table
      const lastY = ((doc as any).lastAutoTable?.finalY || 350) + 18;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text('2. Cleaning & Repair Services Summary', 40, lastY);

      const serviceData = [
        ['Cleaning Services', String(cleanedCount), `PHP ${cleanedRev.toLocaleString('en-US', { minimumFractionDigits: 2 })}`],
        ['Repair & Troubleshooting', String(repairCount), `PHP ${repairRev.toLocaleString('en-US', { minimumFractionDigits: 2 })}`],
        ['Spare Parts & Refrigerant', String(partsCount), `PHP ${partsRev.toLocaleString('en-US', { minimumFractionDigits: 2 })}`],
      ];

      autoTable(doc, {
        startY: lastY + 7,
        head: [['Service Category', 'Units Serviced / Sold', 'Subtotal Revenue']],
        body: serviceData,
        theme: 'striped',
        headStyles: { fillColor: [2, 132, 199], fontSize: 8, fontStyle: 'bold' },
        styles: { fontSize: 7.5, cellPadding: 5 },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 200 },
          1: { halign: 'center', cellWidth: 150 },
          2: { halign: 'right', fontStyle: 'bold', textColor: [5, 150, 105] },
        },
        margin: { left: 40, right: 40 },
        didDrawPage: (data) => {
          const pageCount = doc.getNumberOfPages();
          doc.setFontSize(8);
          doc.setTextColor(148, 163, 184);
          doc.text(
            `Page ${data.pageNumber} of ${pageCount} | FrostTech Financial System`,
            pageWidth / 2,
            doc.internal.pageSize.getHeight() - 15,
            { align: 'center' }
          );
        },
      });

      doc.save(`FrostTech_Sales_Report_${period}_${new Date().toISOString().split('T')[0]}.pdf`);
      showAlert({ title: 'Download Complete', message: 'Sales report PDF has been downloaded successfully to your device.', type: 'info' });
    } catch (err) {
      console.error('Failed to generate sales PDF:', err);
      showAlert({ title: 'PDF Error', message: 'Error generating sales PDF.', type: 'warning' });
    }
  };

  const handlePrintSalesReport = (period: string = reportsPeriod) => {
    handleDownloadSalesPdf(period);
  };

  const handlePrintSalesHtml_deprecated = async (period: string = reportsPeriod) => {
    let data = reportsData;

    // If reportsData is not loaded yet (e.g. clicked from Inventory tab), fetch it first
    if (!data) {
      try {
        const res = await fetch(`/api/reports?period=${period}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            period,
            orders,
            dispatch,
            maintenance,
            invoices,
          }),
        });
        if (res.ok) {
          data = await res.json();
          setReportsData(data);
        } else {
          const fallbackRes = await fetch(`/api/reports?period=${period}`);
          if (fallbackRes.ok) {
            data = await fallbackRes.json();
            setReportsData(data);
          }
        }
      } catch (err) {
        console.error('Failed to load reports for printing:', err);
      }
    }
    const periodLabel = period === 'today' ? 'Today' : period === 'week' ? 'This Week' : period === 'month' ? 'This Month' : 'All Time';
    const totalRev = Number(data?.metrics?.totalRevenue ?? 0);
    const unitsSold = data?.metrics?.unitsSold?.count ?? 0;
    const unitsSoldRev = Number(data?.metrics?.unitsSold?.revenue ?? 0);
    const cleanedCount = data?.metrics?.unitsCleaned?.count ?? 0;
    const cleanedRev = Number(data?.metrics?.unitsCleaned?.revenue ?? 0);
    const repairCount = data?.metrics?.unitsRepaired?.count ?? 0;
    const repairRev = Number(data?.metrics?.unitsRepaired?.revenue ?? 0);
    const partsCount = data?.metrics?.sparePartsPurchased?.count ?? 0;
    const partsRev = Number(data?.metrics?.sparePartsPurchased?.revenue ?? 0);

    const brandRows = (data?.metrics?.unitsSold?.brandBreakdown || []).map((b: any, idx: number) => `
      <tr>
        <td style="padding: 8px; border: 1px solid #e2e8f0; text-align: center;">${idx + 1}</td>
        <td style="padding: 8px; border: 1px solid #e2e8f0; font-weight: bold; color: #0f172a;">${b.brand}</td>
        <td style="padding: 8px; border: 1px solid #e2e8f0; text-align: center; font-weight: bold;">${b.count}</td>
        <td style="padding: 8px; border: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: #059669;">₱${Number(b.revenue || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
      </tr>
    `).join('');

    const txRows = (data?.recentTransactions || []).slice(0, 30).map((tx: any, idx: number) => `
      <tr>
        <td style="padding: 6px 8px; border: 1px solid #e2e8f0; text-align: center;">${idx + 1}</td>
        <td style="padding: 6px 8px; border: 1px solid #e2e8f0; font-weight: bold;">${tx.id || tx.orderNo || `TX-${idx + 1}`}</td>
        <td style="padding: 6px 8px; border: 1px solid #e2e8f0;">${tx.customer || tx.name || 'Customer'}</td>
        <td style="padding: 6px 8px; border: 1px solid #e2e8f0;">${tx.item || tx.serviceType || 'AC Unit'}</td>
        <td style="padding: 6px 8px; border: 1px solid #e2e8f0; text-align: center;">
          <span style="display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 11px; font-weight: bold; background: #e0f2fe; color: #0369a1;">
            ${tx.type || 'Sale'}
          </span>
        </td>
        <td style="padding: 6px 8px; border: 1px solid #e2e8f0; text-align: center;">${tx.date || '—'}</td>
        <td style="padding: 6px 8px; border: 1px solid #e2e8f0; text-align: right; font-weight: bold;">₱${Number(tx.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
      </tr>
    `).join('');

    const htmlContent = `<!DOCTYPE html>
<html>
<head>
  <title>FrostTech Sales &amp; Revenue Report - ${periodLabel}</title>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; padding: 0; margin: 0; color: #1e293b; background: #f8fafc; }
    .page-wrap { max-width: 960px; margin: 0 auto; padding: 2rem; background: #ffffff; min-height: 100vh; box-sizing: border-box; }
    h1 { color: #052e80; margin: 0 0 4px; font-size: 24px; font-weight: 800; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 1.5rem 0; }
    .kpi-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; background: #f8fafc; }
    .kpi-val { font-size: 18px; font-weight: 800; color: #0f172a; margin-top: 4px; }
    .kpi-lbl { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 700; letter-spacing: 0.5px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }
    th { background: #052e80; color: #ffffff; padding: 8px 10px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; border: 1px solid #052e80; text-align: left; }
    .section-title { font-size: 14px; font-weight: 700; color: #0f172a; margin: 1.5rem 0 0.5rem; border-bottom: 2px solid #0284c7; padding-bottom: 4px; display: flex; justify-content: space-between; align-items: center; }
    .no-print { background: #052e80; color: white; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; position: sticky; top: 0; z-index: 100; box-shadow: 0 2px 8px rgba(0,0,0,0.15); }
    @media print {
      .no-print { display: none !important; }
      body { background: #ffffff !important; }
      .page-wrap { padding: 0 !important; max-width: 100% !important; }
      @page { margin: 1.5cm; }
    }
  </style>
</head>
<body>
  <div class="no-print">
    <div style="font-weight: 700; font-size: 14px;">🖨️ FrostTech Sales &amp; Revenue Report — Print Preview</div>
    <div>
      <button onclick="window.print()" style="background: #0284c7; color: white; border: none; padding: 7px 16px; border-radius: 6px; font-weight: 700; cursor: pointer; margin-right: 8px;">Print Report</button>
      <button onclick="window.close()" style="background: rgba(255,255,255,0.2); color: white; border: none; padding: 7px 12px; border-radius: 6px; cursor: pointer; color: #fff;">Close Window</button>
    </div>
  </div>

  <div class="page-wrap">
    <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #052e80; padding-bottom: 1rem;">
      <div>
        <h1>FrostTech Cooling Solutions Co.</h1>
        <div style="font-size: 13px; color: #475569; font-weight: 600;">Official Sales, Services &amp; Revenue Audit Report</div>
        <div style="font-size: 12px; color: #64748b; margin-top: 2px;">Reporting Period: <strong>${periodLabel}</strong></div>
      </div>
      <div style="text-align: right; font-size: 12px; color: #64748b;">
        <div>Date Generated: <strong>${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</strong></div>
        <div>Time: <strong>${new Date().toLocaleTimeString()}</strong></div>
        <div style="margin-top: 6px; font-size: 15px; font-weight: 800; color: #16a34a;">Total Revenue: ₱${totalRev.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-lbl">AC Units Sold</div>
        <div class="kpi-val">${unitsSold} units</div>
        <div style="font-size: 12px; color: #0284c7; font-weight: 700; margin-top: 2px;">₱${unitsSoldRev.toLocaleString()}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-lbl">Cleaning Services</div>
        <div class="kpi-val">${cleanedCount} jobs</div>
        <div style="font-size: 12px; color: #0284c7; font-weight: 700; margin-top: 2px;">₱${cleanedRev.toLocaleString()}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-lbl">Repairs &amp; Troubleshooting</div>
        <div class="kpi-val">${repairCount} jobs</div>
        <div style="font-size: 12px; color: #0284c7; font-weight: 700; margin-top: 2px;">₱${repairRev.toLocaleString()}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-lbl">Spare Parts Sold</div>
        <div class="kpi-val">${partsCount} parts</div>
        <div style="font-size: 12px; color: #0284c7; font-weight: 700; margin-top: 2px;">₱${partsRev.toLocaleString()}</div>
      </div>
    </div>

    ${brandRows ? `
      <div class="section-title">
        <span>AC Units Sold by Brand</span>
        <span style="font-size: 12px; color: #64748b; font-weight: normal;">${data?.metrics?.unitsSold?.brandBreakdown?.length || 0} Brands</span>
      </div>
      <table>
        <thead>
          <tr>
            <th style="width: 40px; text-align: center;">#</th>
            <th>Brand</th>
            <th style="text-align: center;">Units Sold</th>
            <th style="text-align: right;">Total Sales (₱)</th>
          </tr>
        </thead>
        <tbody>
          ${brandRows}
        </tbody>
      </table>
    ` : ''}

    <div class="section-title">
      <span>Completed Sales &amp; Service Transactions</span>
      <span style="font-size: 12px; color: #64748b; font-weight: normal;">Showing Recent ${Math.min(30, (data?.recentTransactions || []).length)} Transactions</span>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width: 35px; text-align: center;">#</th>
          <th>Reference #</th>
          <th>Customer</th>
          <th>Item / Service</th>
          <th style="text-align: center;">Category</th>
          <th style="text-align: center;">Date</th>
          <th style="text-align: right;">Amount (₱)</th>
        </tr>
      </thead>
      <tbody>
        ${txRows || '<tr><td colspan="7" style="text-align: center; padding: 20px; color: #94a3b8;">No transaction logs found for this period.</td></tr>'}
      </tbody>
    </table>

    <div style="margin-top: 3rem; display: flex; justify-content: space-between; font-size: 12px; color: #475569; border-top: 1px dashed #cbd5e1; padding-top: 1.5rem;">
      <div>
        <div style="border-top: 1px solid #94a3b8; width: 200px; padding-top: 4px; text-align: center; margin-top: 40px;">
          <strong>Prepared By: Administrator</strong><br/>FrostTech Operations
        </div>
      </div>
      <div>
        <div style="border-top: 1px solid #94a3b8; width: 200px; padding-top: 4px; text-align: center; margin-top: 40px;">
          <strong>Audited &amp; Approved By</strong><br/>Finance &amp; Inventory Management
        </div>
      </div>
    </div>
  </div>

  <script>
    if (document.readyState === 'complete') {
      setTimeout(function() { window.print(); }, 400);
    } else {
      window.addEventListener('load', function() {
        setTimeout(function() { window.print(); }, 400);
      });
    }
  </script>
</body>
</html>`;

    printHtml(htmlContent);
  };

  // Filtered Orders for Order & Services tab
  const filteredOrders = orders.filter((o) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (o.orderNo || '').toLowerCase().includes(q) ||
      (o.name || '').toLowerCase().includes(q) ||
      (o.item || '').toLowerCase().includes(q) ||
      (o.location || '').toLowerCase().includes(q) ||
      (o.payment || '').toLowerCase().includes(q) ||
      (o.status || '').toLowerCase().includes(q) ||
      (o.hp || '').toLowerCase().includes(q)
    );
  });

  // Filtered Cart Holds
  const filteredCartHolds = adminCartItems.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const customerName = c.user ? `${c.user.firstName || ''} ${c.user.lastName || ''}` : '';
    const contact = `${c.user?.phone || ''} ${c.user?.email || ''}`;
    return (
      customerName.toLowerCase().includes(q) ||
      contact.toLowerCase().includes(q) ||
      (c.name || '').toLowerCase().includes(q)
    );
  });

  // Helper to calculate total price, downpayment, monthly amortization, and remaining balance
  const getInstallmentFinancials = (inst: Installment) => {
    let price = 32000;
    const lowerItem = (inst.item || '').toLowerCase();
    if (lowerItem.includes('chiq')) price = 18500;
    else if (lowerItem.includes('iffalcon')) price = 19900;
    else if (lowerItem.includes('tcl')) price = 16990;
    else if (lowerItem.includes('midea')) price = 26500;
    else if (lowerItem.includes('samsung')) price = 35000;
    else if (lowerItem.includes('carrier')) price = 32000;
    else if (lowerItem.includes('window')) price = 18000;

    const term = inst.term || 6;
    const downpayment = Math.round(price * 0.15);
    const financedAmount = price - downpayment;
    const monthlyInterestRate = 0.015;
    const totalFinancedWithInterest = Math.round(financedAmount * (1 + monthlyInterestRate * term));
    const monthlyAmortization = Math.round(totalFinancedWithInterest / term);

    const meta = parseInstallmentMeta(inst.issue);
    const paidMonthsCount = Array.isArray(meta.paidMonths) ? meta.paidMonths.length : 0;
    const totalPaidAmortization = paidMonthsCount * monthlyAmortization;
    const remainingBalance = Math.max(0, totalFinancedWithInterest - totalPaidAmortization);
    const isFullyPaid = paidMonthsCount >= term || remainingBalance === 0;
    const progressPercent = Math.min(100, Math.round((paidMonthsCount / term) * 100));

    return {
      price,
      totalPrice: price,
      downpayment,
      financedAmount,
      totalFinancedWithInterest,
      monthlyAmortization,
      paidMonthsCount,
      totalPaidAmortization,
      remainingBalance,
      isFullyPaid,
      progressPercent,
      term,
    };
  };

  const parseInstallmentMeta = (issueStr: string = '') => {
    try {
      if (issueStr && issueStr.startsWith('{')) {
        const parsed = JSON.parse(issueStr);
        if (parsed.ciNotes && typeof parsed.ciNotes === 'string' && parsed.ciNotes.startsWith('{')) {
          parsed.ciNotes = '';
        }
        return parsed;
      }
    } catch (e) {
      // fallback
    }
    return {
      ciNotes: issueStr && !issueStr.startsWith('{') ? issueStr : '',
      riskLevel: 'LOW',
      paidMonths: [] as number[],
      payments: [] as any[],
      checklist: { address: true, employer: true, id: true, reference: false },
    };
  };

  // Filtered Installments (Applications & Approvals for tab-installments)
  const filteredInstallments = installments.filter((inst) => {
    if (installmentStatusFilter !== 'ALL' && inst.status !== installmentStatusFilter) {
      return false;
    }
    if (installmentTermFilter !== 'ALL' && inst.term !== Number(installmentTermFilter)) {
      return false;
    }
    const q = (installmentSearch || searchQuery || '').toLowerCase().trim();
    if (!q) return true;
    return (
      (inst.appId || '').toLowerCase().includes(q) ||
      (inst.name || '').toLowerCase().includes(q) ||
      (inst.item || '').toLowerCase().includes(q) ||
      (inst.employer || '').toLowerCase().includes(q) ||
      (inst.idType || '').toLowerCase().includes(q) ||
      (inst.status || '').toLowerCase().includes(q) ||
      (inst.location || '').toLowerCase().includes(q) ||
      (inst.user?.phone || '').toLowerCase().includes(q) ||
      (inst.user?.email || '').toLowerCase().includes(q)
    );
  });

  // Monitored Installments (Active Accounts with Remaining Balances for tab-installment-monitoring)
  // This is where customer accounts go after Admin/CI accepts their application for installment AC
  const monitoredInstallments = installments.filter((inst) => {
    // Show accepted CI and completed/scheduled accounts
    if (inst.status !== 'CI_ACCEPTED' && inst.status !== 'COMPLETED') {
      return false;
    }
    if (installmentMonitoringTermFilter !== 'ALL' && inst.term !== Number(installmentMonitoringTermFilter)) {
      return false;
    }
    const fin = getInstallmentFinancials(inst);
    if (installmentMonitoringBalanceFilter === 'ACTIVE' && fin.isFullyPaid) {
      return false;
    }
    if (installmentMonitoringBalanceFilter === 'PAID' && !fin.isFullyPaid) {
      return false;
    }
    const q = (installmentSearch || searchQuery || '').toLowerCase().trim();
    if (!q) return true;
    return (
      (inst.appId || '').toLowerCase().includes(q) ||
      (inst.name || '').toLowerCase().includes(q) ||
      (inst.item || '').toLowerCase().includes(q) ||
      (inst.employer || '').toLowerCase().includes(q) ||
      (inst.location || '').toLowerCase().includes(q) ||
      (inst.user?.phone || '').toLowerCase().includes(q) ||
      (inst.user?.email || '').toLowerCase().includes(q)
    );
  });

  // Filtered Maintenance (for tab-maintenance)
  const filteredMaintenance = maintenance.filter((m) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (m.scheduleNo || '').toLowerCase().includes(q) ||
      (m.name || '').toLowerCase().includes(q) ||
      (m.phone || '').toLowerCase().includes(q) ||
      (m.address || '').toLowerCase().includes(q) ||
      (m.item || '').toLowerCase().includes(q) ||
      (m.serviceType || '').toLowerCase().includes(q) ||
      (m.technicianName || '').toLowerCase().includes(q) ||
      (m.status || '').toLowerCase().includes(q) ||
      (m.notes || '').toLowerCase().includes(q)
    );
  });

  // Credit Investigation (CI Officer) helper
  const isCiOfficer = (u: AppUser): boolean => {
    if (u.techRank && (u.techRank.toLowerCase().includes('ci') || u.techRank.toLowerCase().includes('investigat'))) {
      return true;
    }
    try {
      const perms = JSON.parse(u.permissions || '[]');
      if (Array.isArray(perms) && perms.includes('ci')) return true;
    } catch {
      if (u.permissions && u.permissions.includes('ci')) return true;
    }
    return false;
  };

  // Filtered Users
  const filteredUsers = allUsers.filter((u) => {
    if (userRoleFilter === 'CI_OFFICER') {
      if (!isCiOfficer(u)) return false;
    } else if (userRoleFilter !== 'ALL' && u.role !== userRoleFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const isCi = isCiOfficer(u);
      return (
        (u.firstName || '').toLowerCase().includes(q) ||
        (u.lastName || '').toLowerCase().includes(q) ||
        `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q) ||
        (u.techRank || '').toLowerCase().includes(q) ||
        (isCi && (q === 'ci' || 'credit investigator'.includes(q) || 'ci officer'.includes(q)))
      );
    }
    return true;
  });

  // Filtered Invoices
  const filteredInvoices = invoices.filter((inv) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (inv.invoiceNo || '').toLowerCase().includes(q) ||
      (inv.customerName || '').toLowerCase().includes(q) ||
      (inv.serviceType || '').toLowerCase().includes(q) ||
      (inv.acUnit || '').toLowerCase().includes(q) ||
      (inv.technicianName || '').toLowerCase().includes(q) ||
      (inv.status || '').toLowerCase().includes(q) ||
      String(inv.amount || '').toLowerCase().includes(q)
    );
  });

  // Reusable 8-items-per-page Pagination Component
  const renderTablePagination = (
    currentPage: number,
    totalItems: number,
    onPageChange: (newPage: number) => void,
    pageSize: number = 8
  ) => {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
    const startItem = totalItems === 0 ? 0 : (safeCurrentPage - 1) * pageSize + 1;
    const endItem = Math.min(safeCurrentPage * pageSize, totalItems);

    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '0.85rem 1.25rem',
          borderTop: '1px solid #e2e8f0',
          background: '#f8fafc',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
          Showing <strong style={{ color: '#0f172a' }}>{startItem}</strong> to{' '}
          <strong style={{ color: '#0f172a' }}>{endItem}</strong> of{' '}
          <strong style={{ color: '#0f172a' }}>{totalItems}</strong> entries
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Previous Button */}
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, safeCurrentPage - 1))}
            disabled={safeCurrentPage <= 1}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: safeCurrentPage <= 1 ? '#f1f5f9' : '#ffffff',
              color: safeCurrentPage <= 1 ? '#94a3b8' : '#1e293b',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: safeCurrentPage <= 1 ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <i className="fa-solid fa-chevron-left" style={{ fontSize: '0.72rem' }}></i>
            Previous
          </button>

          {/* Page Numbers */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
              if (
                totalPages > 7 &&
                Math.abs(pageNum - safeCurrentPage) > 2 &&
                pageNum !== 1 &&
                pageNum !== totalPages
              ) {
                if (pageNum === 2 || pageNum === totalPages - 1) {
                  return (
                    <span key={pageNum} style={{ padding: '0 4px', color: '#94a3b8', fontSize: '0.8rem' }}>
                      ...
                    </span>
                  );
                }
                return null;
              }

              const isCurrent = pageNum === safeCurrentPage;
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => onPageChange(pageNum)}
                  style={{
                    minWidth: '32px',
                    height: '32px',
                    padding: '0 6px',
                    borderRadius: '6px',
                    border: isCurrent ? '1px solid #0284c7' : '1px solid #cbd5e1',
                    background: isCurrent ? '#0284c7' : '#ffffff',
                    color: isCurrent ? '#ffffff' : '#334155',
                    fontSize: '0.82rem',
                    fontWeight: isCurrent ? 800 : 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {pageNum}
                </button>
              );
            })}
          </div>

          {/* Next Button */}
          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, safeCurrentPage + 1))}
            disabled={safeCurrentPage >= totalPages}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: safeCurrentPage >= totalPages ? '#f1f5f9' : '#ffffff',
              color: safeCurrentPage >= totalPages ? '#94a3b8' : '#1e293b',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: safeCurrentPage >= totalPages ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            Next
            <i className="fa-solid fa-chevron-right" style={{ fontSize: '0.72rem' }}></i>
          </button>
        </div>
      </div>
    );
  };

  // ==========================================
  // POS ACTIONS (COMBINED PRODUCTS + DISCOUNT)
  // ==========================================
  const handleAddToPos = (item: InventoryItem) => {
    if (item.stock <= 0) {
      showAlert({ title: 'Out of Stock', message: `${item.brand} ${item.model} is out of stock and cannot be added.`, type: 'warning' });
      return;
    }
    const existing = posCart.find((p) => p.id === item.id);
    if (existing && existing.cartQty >= item.stock) {
      showAlert({ title: 'Stock Limit Reached', message: `Only ${item.stock} unit(s) of ${item.brand} ${item.model} available in stock.`, type: 'warning' });
      return;
    }
    setPosCart((prev) => {
      const found = prev.find((p) => p.id === item.id);
      if (found) {
        return prev.map((p) => (p.id === item.id ? { ...p, cartQty: p.cartQty + 1 } : p));
      }
      return [...prev, { ...item, cartQty: 1 }];
    });
  };

  const handleRemoveFromPos = (id: string) => {
    setPosCart((prev) => prev.filter((p) => p.id !== id));
  };

  const posSubtotal = posCart.reduce((sum, item) => sum + item.price * item.cartQty, 0);
  const posDiscountAmount =
    posDiscountType === 'percent'
      ? (posSubtotal * posDiscountValue) / 100
      : posDiscountType === 'fixed'
        ? posDiscountValue
        : 0;
  const posFinalTotal = Math.max(0, posSubtotal - posDiscountAmount);

  const handleApplyDiscountPrompt = async () => {
    const discTypeStr = await prompt({
      title: 'Apply Discount',
      message: 'Choose discount mode: Enter "P" for percentage (e.g. 10%) or "F" for fixed amount (e.g. ₱500):',
      placeholder: 'P or F',
    });
    if (!discTypeStr) return;

    if (discTypeStr.toUpperCase() === 'P') {
      const valStr = await prompt({
        title: 'Percentage Discount',
        message: 'Enter percentage discount (e.g. 10 for 10%):',
        placeholder: '10',
      });
      const val = parseFloat(valStr || '0');
      if (val > 0) {
        setPosDiscountType('percent');
        setPosDiscountValue(val);
        showAlert({ title: 'Discount Applied', message: `${val}% discount applied!` });
      }
    } else {
      const valStr = await prompt({
        title: 'Fixed Discount',
        message: 'Enter fixed discount in ₱ (e.g. 500):',
        placeholder: '500',
      });
      const val = parseFloat(valStr || '0');
      if (val > 0) {
        setPosDiscountType('fixed');
        setPosDiscountValue(val);
        showAlert({ title: 'Discount Applied', message: `₱${val} discount applied!` });
      }
    }
  };

  // ==========================================
  // CUSTOMER ORDERS (CASH BASE / STORE PICK UP) ACTIONS
  // ==========================================
  const handleMarkOrderReadyForPickup = async (order: Order) => {
    const isConfirmed = await confirm({
      title: 'Ready for Pick Up',
      message: `Mark Order #${order.orderNo} for "${order.item}" as Ready for Pick Up? The customer will receive an SMS notification to pick up their unit at the store.`,
      confirmText: 'Mark Ready',
    });
    if (!isConfirmed) return;

    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: order.id, status: 'Ready for Pick Up' }),
      });
      if (res.ok) {
        setOrders(orders.map((o) => (o.id === order.id ? { ...o, status: 'Ready for Pick Up' } : o)));
        showAlert({ title: 'Order Ready', message: `Order #${order.orderNo} is now Ready for Pick Up.` });
      }
    } catch (err) {
      console.error(err);
      showAlert({ title: 'Error', message: 'Failed to update order status', type: 'error' });
    }
  };

  const handleMarkOrderPickedUp = async (order: Order) => {
    const isConfirmed = await confirm({
      title: 'Confirm Store Pick Up',
      message: `Confirm that customer "${order.name}" has picked up Order #${order.orderNo} (${order.item})?`,
      confirmText: 'Confirm Picked Up',
    });
    if (!isConfirmed) return;

    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: order.id, status: 'Picked Up' }),
      });
      if (res.ok) {
        if (order.userId && order.userId !== 'guest') {
          await fetch('/api/registered-acs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: order.userId,
              location: 'Store Pick Up',
              brandModel: order.item,
              acType: order.itemType || 'Split Type Inverter',
              horsepower: order.hp || order.item.match(/\b(\d+(?:\.\d+)?\s*HP)\b/i)?.[1] || '1.5 HP',
              paymentType: 'Cash',
              fullAddress: 'Picked up in store',
              purchasedFromStore: true,
            }),
          }).catch(console.error);
        }

        setOrders(orders.map((o) => (o.id === order.id ? { ...o, status: 'Picked Up' } : o)));
        showAlert({ title: 'Order Picked Up', message: `Order #${order.orderNo} marked as Picked Up and AC registered for customer!` });
      }
    } catch (err) {
      console.error(err);
      showAlert({ title: 'Error', message: 'Failed to update order status', type: 'error' });
    }
  };

  // ==========================================
  // ACTIVE CART HOLDS & 3-DAY NOTICE ACTIONS
  // ==========================================
  const handleSendCart3DayNotice = async (cartItem: any) => {
    const custName = cartItem.user ? `${cartItem.user.firstName} ${cartItem.user.lastName}` : 'Customer';
    const isConfirmed = await confirm({
      title: 'Send 3-Day Cart Notice',
      message: `Send a 3-day notice to ${custName} (${cartItem.user?.phone || 'No phone'}) for "${cartItem.name}"?\nIf they do not complete the purchase within 3 days, this item will be returned to store stock and removed from their cart.`,
      confirmText: 'Send 3-Day Notice',
    });
    if (!isConfirmed) return;

    try {
      const res = await fetch('/api/cart', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: cartItem.id, action: 'send3DayNotice' }),
      });
      if (res.ok) {
        setAdminCartItems((prev) =>
          prev.map((i) => (i.id === cartItem.id ? { ...i, notice3Days: true, notice3DaysAt: new Date().toISOString() } : i))
        );
        showAlert({
          title: '3-Day Notice Sent',
          message: `3-Day notice sent via SMS to ${custName}! They have 3 days to proceed with checkout.`,
        });
      } else {
        showAlert({ title: 'Error', message: 'Failed to send 3-day notice.', type: 'error' });
      }
    } catch (e) {
      console.error(e);
      showAlert({ title: 'Error', message: 'Failed to send 3-day notice.', type: 'error' });
    }
  };

  const handleReleaseCartToStock = async (cartItem: any) => {
    const custName = cartItem.user ? `${cartItem.user.firstName} ${cartItem.user.lastName}` : 'Customer';
    const isConfirmed = await confirm({
      title: 'Return Item to Stock',
      message: `Release "${cartItem.name}" (Qty: ${cartItem.quantity}) back to store inventory stock?\nThis will immediately restore stock count and remove the item from ${custName}'s shopping cart.`,
      confirmText: 'Release & Return to Stack',
    });
    if (!isConfirmed) return;

    try {
      const res = await fetch('/api/cart', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: cartItem.id, action: 'releaseToStock' }),
      });
      if (res.ok) {
        setAdminCartItems((prev) => prev.filter((i) => i.id !== cartItem.id));
        // Refresh inventory dataset
        fetch('/api/inventory').then((r) => r.json()).then((data) => { if (Array.isArray(data)) setInventory(data); });
        showAlert({
          title: 'Item Returned to Stock',
          message: `"${cartItem.name}" has been returned to the inventory stock and removed from ${custName}'s cart.`,
        });
      } else {
        showAlert({ title: 'Error', message: 'Failed to release item to stock.', type: 'error' });
      }
    } catch (e) {
      console.error(e);
      showAlert({ title: 'Error', message: 'Failed to release item to stock.', type: 'error' });
    }
  };

  const handleOpenAcceptOrderModal = (order: Order) => {
    setSelectedOrderToSchedule(order);
    const existingTech = technicians.find(t => `${t.firstName} ${t.lastName}` === order.assignedTech);
    setOrderScheduleTechId(existingTech ? existingTech.id : (technicians.length > 0 ? technicians[0].id : ''));
    if (order.scheduledDate) {
      const parts = order.scheduledDate.split(' ');
      setOrderScheduleDate(parts[0] || new Date().toISOString().split('T')[0]);
      const slot = parts.slice(1).join(' ');
      if (slot) setOrderScheduleTimeSlot(slot);
    } else {
      const tomorrow = new Date(Date.now() + 86400000);
      setOrderScheduleDate(tomorrow.toISOString().split('T')[0]);
      setOrderScheduleTimeSlot('Morning (08:00 AM - 12:00 PM)');
    }
    setOrderScheduleNotes('');
    setOverrideDownpayment(true);
  };

  const handleConfirmScheduleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderToSchedule) return;

    if (!selectedOrderToSchedule.hasDownpayment && !overrideDownpayment) {
      showAlert({
        title: 'Downpayment Required',
        message: 'This order does not have a verified downpayment yet. First-time AC buyers require a 15% downpayment before scheduling delivery. Check "Admin Override" if payment was completed in-store.',
        type: 'error',
      });
      return;
    }

    if (!orderScheduleTechId) {
      showAlert({ title: 'Technician Required', message: 'Please select a certified technician to assign.', type: 'error' });
      return;
    }

    if (!orderScheduleDate) {
      showAlert({ title: 'Date Required', message: 'Please select a delivery & installation schedule date.', type: 'error' });
      return;
    }

    setIsSubmittingOrderSchedule(true);
    const assignedTech = technicians.find((t) => t.id === orderScheduleTechId) || {
      id: orderScheduleTechId,
      firstName: 'Certified',
      lastName: 'Technician',
    };
    const scheduledDateStr = `${orderScheduleDate} ${orderScheduleTimeSlot}`;

    try {
      // 1. Create Dispatch item
      await fetch('/api/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dispatchNo: 'DIS-' + Math.floor(1000 + Math.random() * 9000),
          type: 'Store Pick Up',
          customerId: selectedOrderToSchedule.userId,
          name: selectedOrderToSchedule.name,
          location: selectedOrderToSchedule.location,
          item: selectedOrderToSchedule.item,
          status: 'Assigned',
          scheduledDate: scheduledDateStr,
          assignedTechName: `${assignedTech.firstName} ${assignedTech.lastName}`,
          horsepower: selectedOrderToSchedule.hp || getDispatchHorsepower({ item: selectedOrderToSchedule.item, customerId: selectedOrderToSchedule.userId } as any),
          technicianIds: [assignedTech.id],
          notes: orderScheduleNotes || `Delivery & Installation for Order #${selectedOrderToSchedule.orderNo}`,
        }),
      });

      // 2. Update Order status in DB
      const updatePayload: any = {
        id: selectedOrderToSchedule.id,
        status: 'Ready for Pick Up',
        assignedTech: `${assignedTech.firstName} ${assignedTech.lastName}`,
        scheduledDate: scheduledDateStr,
      };
      if (overrideDownpayment) {
        updatePayload.hasDownpayment = true;
      }

      await fetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatePayload),
      });

      // 3. Auto-register AC for customer dashboard
      if (selectedOrderToSchedule.userId && selectedOrderToSchedule.userId !== 'guest') {
        const addrOnly = selectedOrderToSchedule.location ? selectedOrderToSchedule.location.split('| COORDS:')[0].trim() : 'Customer Address';
        await fetch('/api/registered-acs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: selectedOrderToSchedule.userId,
            location: 'Default Address',
            brandModel: selectedOrderToSchedule.item,
            acType: selectedOrderToSchedule.itemType || 'Split Type Inverter',
            horsepower: selectedOrderToSchedule.hp || selectedOrderToSchedule.item.match(/\b(\d+(?:\.\d+)?\s*HP)\b/i)?.[1] || '1.5 HP',
            paymentType: selectedOrderToSchedule.payment === 'Installment' ? 'Installment' : 'Cash',
            fullAddress: addrOnly,
            purchasedFromStore: true,
          }),
        }).catch(console.error);
      }

      setOrders((prev) =>
        prev.map((o) =>
          o.id === selectedOrderToSchedule.id
            ? {
              ...o,
              status: 'Ready for Pick Up',
              assignedTech: `${assignedTech.firstName} ${assignedTech.lastName}`,
              scheduledDate: scheduledDateStr,
              hasDownpayment: overrideDownpayment ? true : o.hasDownpayment,
            }
            : o
        )
      );

      fetch('/api/dispatch').then((r) => r.json()).then(setDispatch).catch(console.error);

      showAlert({
        title: 'Order Ready for Pick Up',
        message: `Order #${selectedOrderToSchedule.orderNo} is now Ready for Pick Up! Assigned to ${assignedTech.firstName} ${assignedTech.lastName} for ${scheduledDateStr}.`,
        type: 'success',
      });

      setSelectedOrderToSchedule(null);
    } catch (err) {
      console.error('Error scheduling order:', err);
      showAlert({ title: 'Error', message: 'Failed to accept and schedule order. Please try again.', type: 'error' });
    } finally {
      setIsSubmittingOrderSchedule(false);
    }
  };

  const handleSend3DayNotice = async (order: Order) => {
    const isConfirmed = await confirm({
      title: 'Send 3-Day Notice',
      message: `Put a 3-Day Downpayment Notice on order ${order.orderNo}? The customer will have 72 hours to settle payment or the order will be forced cancelled.`,
      confirmText: 'Send Notice',
    });
    if (!isConfirmed) return;

    try {
      const res = await fetch('/api/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: order.id,
          notice3Days: true,
          notice3DaysAt: new Date().toISOString(),
        }),
      });

      if (res.ok) {
        setOrders(orders.map((o) => (o.id === order.id ? { ...o, notice3Days: true, notice3DaysAt: new Date().toISOString() } : o)));
        showAlert({ title: 'Notice Sent', message: '3-Day countdown timer has started for this order.' });
      }
    } catch (err) {
      console.error(err);
      showAlert({ title: 'Error', message: 'Failed to send notice', type: 'error' });
    }
  };

  // Open Schedule Service Modal so Admin can assign tech & date
  const openScheduleServiceModal = (service: MaintenanceItem) => {
    setSelectedServiceToSchedule(service);
    if (service.technicianId) {
      setScheduleTechId(service.technicianId);
    } else if (technicians.length > 0) {
      setScheduleTechId(technicians[0].id);
    } else {
      setScheduleTechId('');
    }
    const tomorrow = new Date(Date.now() + 86400000);
    setScheduleDate(tomorrow.toISOString().split('T')[0]);
    setScheduleTimeSlot('Morning (08:00 AM - 12:00 PM)');
    setScheduleNotes(service.notes || '');
  };

  // Submit technician assignment and scheduling for customer service
  const handleConfirmScheduleService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedServiceToSchedule) return;

    if (!scheduleTechId) {
      showAlert({ title: 'Technician Required', message: 'Please select a technician to assign.', type: 'warning' });
      return;
    }
    if (!scheduleDate) {
      showAlert({ title: 'Date Required', message: 'Please select a service date.', type: 'warning' });
      return;
    }

    const assignedTech = technicians.find((t) => t.id === scheduleTechId) || {
      id: scheduleTechId,
      firstName: 'Certified',
      lastName: 'Technician',
    };
    const scheduledDateStr = `${scheduleDate} ${scheduleTimeSlot}`;

    try {
      // 1. Create Dispatch Item
      await fetch('/api/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dispatchNo: 'DIS-' + Math.floor(1000 + Math.random() * 9000),
          type: selectedServiceToSchedule.serviceType,
          customerId: selectedServiceToSchedule.customerId,
          name: selectedServiceToSchedule.name,
          location: selectedServiceToSchedule.address,
          item: selectedServiceToSchedule.item,
          horsepower: getDispatchHorsepower({ item: selectedServiceToSchedule.item, notes: selectedServiceToSchedule.notes, type: selectedServiceToSchedule.serviceType, customerId: selectedServiceToSchedule.customerId } as any),
          status: 'Assigned',
          scheduledDate: scheduledDateStr,
          assignedTechName: `${assignedTech.firstName} ${assignedTech.lastName}`,
          technicianIds: [assignedTech.id],
          notes: scheduleNotes || selectedServiceToSchedule.notes || '',
        }),
      });

      // 2. Update Maintenance status
      await fetch('/api/maintenance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedServiceToSchedule.id,
          status: 'IN_PROGRESS',
          technicianId: assignedTech.id,
          technicianName: `${assignedTech.firstName} ${assignedTech.lastName}`,
          scheduledDate: scheduledDateStr,
          notes: scheduleNotes || selectedServiceToSchedule.notes || '',
        }),
      });

      setMaintenance(
        maintenance.map((m) =>
          m.id === selectedServiceToSchedule.id
            ? {
              ...m,
              status: 'IN_PROGRESS',
              technicianId: assignedTech.id,
              technicianName: `${assignedTech.firstName} ${assignedTech.lastName}`,
              scheduledDate: scheduledDateStr,
            }
            : m
        )
      );
      fetch('/api/dispatch').then((r) => r.json()).then(setDispatch).catch(console.error);

      setSelectedServiceToSchedule(null);
      showAlert({
        title: 'Service Accepted & Dispatched',
        message: `Assigned Technician ${assignedTech.firstName} ${assignedTech.lastName} for ${scheduledDateStr}. Dispatched successfully!`,
      });
    } catch (err) {
      console.error(err);
      showAlert({ title: 'Error', message: 'Failed to assign technician and schedule service.', type: 'error' });
    }
  };

  // ==========================================
  // SERVICE MODIFICATION APPROVAL ACTIONS
  // ==========================================
  const parseModificationDetails = (notes?: string) => {
    if (!notes || !notes.includes('[SERVICE MODIFICATION PENDING]')) return null;
    let original = '';
    let modified = '';
    let amount = '';
    let remarks = '';
    let proof = '';

    const proofSplit = notes.split('| PROOF:');
    if (proofSplit.length > 1) {
      proof = proofSplit[1].trim();
    }
    const textPart = proofSplit[0];
    const origMatch = textPart.match(/Original:\s*([^->]+)/i);
    if (origMatch) original = origMatch[1].trim();

    const modMatch = textPart.match(/->\s*Modified:\s*([^(]+)\s*\(₱?([0-9,]+)\)/i);
    if (modMatch) {
      modified = modMatch[1].trim();
      amount = modMatch[2].trim();
    }

    const remMatch = textPart.match(/Remarks:\s*(.*)/i);
    if (remMatch) remarks = remMatch[1].trim();

    return { original, modified, amount, remarks, proof };
  };

  const handleApproveModification = async (item: DispatchItem) => {
    const details = parseModificationDetails(item.notes);
    if (!details) return;

    const confirmed = await confirm({
      title: 'Approve Service Modification?',
      message: `Approve upgrading service for ${item.name} from "${details.original}" to "${details.modified}" (₱${details.amount})?\n\nThis will update the dispatch record and generate the official customer invoice.`,
      confirmText: 'Approve & Issue Invoice',
      type: 'success',
    });
    if (!confirmed) return;

    setIsProcessingModReview(true);
    try {
      const cleanRemarks = details.remarks || 'Service modification approved by admin.';

      // 1. Update dispatch item to COMPLETED with modified type
      await fetch('/api/dispatch', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          type: details.modified,
          status: 'COMPLETED',
          notes: `[SERVICE MODIFICATION APPROVED]: Upgraded from ${details.original} to ${details.modified} (₱${details.amount}). ${cleanRemarks}`
        })
      });

      // 2. Generate Customer Invoice
      await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'CUSTOMER',
          dispatchId: item.id,
          dispatchNo: item.dispatchNo,
          customerName: item.name,
          serviceType: details.modified,
          acUnit: item.item || 'Air Conditioner',
          location: (item.location || '').split('| COORDS:')[0].trim(),
          technicianName: item.assignedTechName || (item.technicians && item.technicians[0] ? `${item.technicians[0].firstName} ${item.technicians[0].lastName}` : 'Assigned Technician'),
          amount: Number(details.amount.replace(/,/g, '')) || 0,
          notes: `Service upgraded to ${details.modified}. ${cleanRemarks}`
        })
      });

      // Refresh lists
      fetch('/api/dispatch').then((r) => r.json()).then(setDispatch).catch(console.error);
      fetch('/api/invoices').then((r) => r.json()).then(setInvoices).catch(console.error);

      setIsProcessingModReview(false);
      setReviewingModJob(null);
      await showAlert({
        title: 'Modification Approved',
        message: `Service modification for ${item.name} approved successfully!\n\nService: ${details.modified}\nAmount: ₱${details.amount}\nOfficial invoice has been issued.`,
        type: 'success'
      });
    } catch (err) {
      console.error(err);
      setIsProcessingModReview(false);
      showAlert({ title: 'Error', message: 'Failed to approve modification. Please try again.', type: 'error' });
    }
  };

  const handleRejectModification = async (item: DispatchItem) => {
    const details = parseModificationDetails(item.notes);
    if (!details) return;

    const rejectionReason = await prompt({
      title: 'Reject Service Modification',
      message: `State the reason for rejecting service modification for ${item.name}:`,
      placeholder: 'Photo proof insufficient or service modification unapproved. Proceed with original service.'
    });
    if (rejectionReason === null) return;

    setIsProcessingModReview(true);
    try {
      await fetch('/api/dispatch', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          type: details.original,
          status: 'Assigned',
          notes: `[SERVICE MODIFICATION REJECTED]: Reverted to ${details.original}. Reason: ${rejectionReason}`
        })
      });

      fetch('/api/dispatch').then((r) => r.json()).then(setDispatch).catch(console.error);

      setIsProcessingModReview(false);
      setReviewingModJob(null);
      await showAlert({
        title: 'Modification Rejected',
        message: `Modification rejected. Service reverted to "${details.original}". Technician has been notified.`,
        type: 'info'
      });
    } catch (err) {
      console.error(err);
      setIsProcessingModReview(false);
      showAlert({ title: 'Error', message: 'Failed to reject modification. Please try again.', type: 'error' });
    }
  };

  // ==========================================
  // INSTALLMENT MONITORING ACTIONS
  // ==========================================
  const handleOpenInstallmentMonitor = (inst: Installment) => {
    setSelectedInstallment(inst);
    const meta = parseInstallmentMeta(inst.issue);
    setCiNotesInput((meta.ciNotes && !meta.ciNotes.startsWith('{')) ? meta.ciNotes : '');
    setInstallmentMonitoringTab('DOSSIER');
    const fin = getInstallmentFinancials(inst);
    setInstallmentSmsMessage(
      `Reminder: Hi ${inst.name}, your monthly FrostTech installment of ₱${fin.monthlyAmortization.toLocaleString()} for "${inst.item}" is due soon. Please settle to maintain your active account. Thank you!`
    );
  };

  const handleSaveCiNotes = async (inst: Installment) => {
    setIsSavingCiNotes(true);
    try {
      const meta = parseInstallmentMeta(inst.issue);
      meta.ciNotes = ciNotesInput;
      const issueString = JSON.stringify(meta);
      const res = await fetch('/api/installments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: inst.id, issue: issueString }),
      });
      if (res.ok) {
        setInstallments(installments.map((i) => (i.id === inst.id ? { ...i, issue: issueString } : i)));
        setSelectedInstallment({ ...inst, issue: issueString });
        showAlert({ title: 'Success', message: 'Credit Investigation notes updated successfully.', type: 'success' });
      } else {
        showAlert({ title: 'Error', message: 'Failed to save CI notes', type: 'error' });
      }
    } catch (e) {
      showAlert({ title: 'Error', message: 'Failed to save CI notes', type: 'error' });
    } finally {
      setIsSavingCiNotes(false);
    }
  };

  const handleToggleChecklist = async (inst: Installment, key: string) => {
    try {
      const meta = parseInstallmentMeta(inst.issue);
      meta.checklist = meta.checklist || {};
      meta.checklist[key] = !meta.checklist[key];
      const issueString = JSON.stringify(meta);
      const res = await fetch('/api/installments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: inst.id, issue: issueString }),
      });
      if (res.ok) {
        setInstallments(installments.map((i) => (i.id === inst.id ? { ...i, issue: issueString } : i)));
        setSelectedInstallment({ ...inst, issue: issueString });
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleRecordInstallmentPayment = async (inst: Installment, monthNum: number) => {
    try {
      const meta = parseInstallmentMeta(inst.issue);
      const fin = getInstallmentFinancials(inst);
      const existingPayments: any[] = Array.isArray(meta.payments) ? meta.payments : [];
      const submittedPayment = existingPayments.find((p: any) => p.month === monthNum);
      const paymentMethodUsed = submittedPayment ? (submittedPayment.method || 'GCash') : recordingPaymentMethod;
      const refToSave = submittedPayment?.refNo ? String(submittedPayment.refNo).trim() : recordingPaymentRef.trim();

      if (!submittedPayment && paymentMethodUsed === 'GCash' && !refToSave) {
        showAlert({
          title: 'GCash Reference Required',
          message: 'Please enter the GCash Reference Number before recording a GCash payment.',
          type: 'warning',
        });
        return;
      }

      const confirmMsg = refToSave
        ? `Record Month #${monthNum} of ${fin.term} payment of ₱${fin.monthlyAmortization.toLocaleString()} via ${paymentMethodUsed} (Ref #${refToSave}) for ${inst.name}?`
        : `Record Month #${monthNum} of ${fin.term} payment of ₱${fin.monthlyAmortization.toLocaleString()} via ${paymentMethodUsed} for ${inst.name}?`;

      const ok = await confirm({
        title: submittedPayment ? 'Confirm Accept Payment' : 'Confirm Record Payment',
        message: confirmMsg,
        confirmText: 'Confirm & Record',
      });
      if (!ok) return;

      const paidMonths: number[] = Array.isArray(meta.paidMonths) ? meta.paidMonths : [];
      if (!paidMonths.includes(monthNum)) {
        paidMonths.push(monthNum);
      }
      meta.paidMonths = paidMonths;

      if (submittedPayment) {
        meta.payments = existingPayments.map((p: any) =>
          p.month === monthNum
            ? { ...p, method: paymentMethodUsed, status: 'VERIFIED', verifiedAt: new Date().toISOString() }
            : p
        );
      } else {
        meta.payments = [
          ...existingPayments,
          {
            month: monthNum,
            method: paymentMethodUsed,
            refNo: refToSave || null,
            status: 'VERIFIED',
            verifiedAt: new Date().toISOString(),
          },
        ];
      }

      const issueString = JSON.stringify(meta);

      const res = await fetch('/api/installments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: inst.id, issue: issueString }),
      });

      if (res.ok) {
        setInstallments(installments.map((i) => (i.id === inst.id ? { ...i, issue: issueString } : i)));
        setSelectedInstallment({ ...inst, issue: issueString });
        if (!submittedPayment) setRecordingPaymentRef('');

        // Open official receipt modal
        const rData: ReceiptData = {
          receiptNo: `FT-INST-${inst.appId}-M${monthNum}`,
          orderNo: inst.appId,
          date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          customerName: inst.name,
          customerPhone: inst.user?.phone || undefined,
          location: inst.location || 'Customer Address',
          paymentMethod: paymentMethodUsed,
          status: 'Paid',
          items: [
            {
              name: `${inst.item} — Installment Amortization Month #${monthNum} of ${fin.term}`,
              category: 'AC Unit',
              quantity: 1,
              price: fin.monthlyAmortization,
            },
          ],
          subtotal: fin.monthlyAmortization,
          totalAmount: fin.monthlyAmortization,
          notes: refToSave
            ? `Verified ${paymentMethodUsed} Ref #${refToSave}. Official installment amortization receipt (Month ${monthNum} of ${fin.term}). Balance deducted successfully.`
            : `Official monthly installment amortization receipt (Month ${monthNum} of ${fin.term}). Payment received via ${paymentMethodUsed}.`,
        };
        setAdminReceiptData(rData);
        setIsAdminReceiptOpen(true);
        showAlert({
          title: submittedPayment ? 'Payment Accepted & Verified!' : 'Payment Recorded!',
          message: refToSave
            ? `Successfully recorded Month ${monthNum} payment (${paymentMethodUsed} Ref #${refToSave}) of ₱${fin.monthlyAmortization.toLocaleString()}.`
            : `Successfully recorded Month ${monthNum} payment of ₱${fin.monthlyAmortization.toLocaleString()} via ${paymentMethodUsed}. Official receipt generated.`,
          type: 'success',
        });
      }
    } catch (e) {
      showAlert({ title: 'Error', message: 'Failed to record payment', type: 'error' });
    }
  };

  const handleSendInstallmentSms = async (inst: Installment) => {
    if (!installmentSmsMessage.trim()) return;
    const phone = inst.user?.phone || '0917-123-4567';
    setIsSendingInstallmentSms(true);
    try {
      const res = await fetch('/api/installments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: inst.id,
          customSms: installmentSmsMessage,
          customerPhone: phone,
        }),
      });
      if (res.ok) {
        showAlert({ title: 'SMS Dispatched', message: `Reminder message successfully sent to ${inst.name} (${phone}).`, type: 'success' });
      } else {
        showAlert({ title: 'Error', message: 'Failed to send SMS message', type: 'error' });
      }
    } catch (e) {
      showAlert({ title: 'Error', message: 'SMS sending error', type: 'error' });
    } finally {
      setIsSendingInstallmentSms(false);
    }
  };

  // ==========================================
  // INSTALLMENT APPROVAL ACTIONS & CI DISPATCH
  // ==========================================
  const handleOpenAcceptCiModal = (inst: Installment) => {
    setSelectedInstallmentForCi(inst);
    // Prefer assigning to an authorized CI Officer if available
    const ciTech = technicians.find((t) => {
      const isCi = (t.techRank && (t.techRank.toLowerCase().includes('ci') || t.techRank.toLowerCase().includes('investigat'))) ||
        ((t as any).permissions && String((t as any).permissions).toLowerCase().includes('ci'));
      return isCi;
    }) || technicians[0];
    setCiAssignTechId(ciTech ? ciTech.id : '');
    const meta = parseInstallmentMeta(inst.issue);
    setCiInspectionNotes(
      meta.ciNotes ||
      'Verify customer valid government ID & proof of billing. Inspect electrical line and circuit breaker (20A minimum) for AC load before delivery. Confirm physical residence.'
    );
  };

  const handleAcceptCI = async (inst: Installment) => {
    handleOpenAcceptCiModal(inst);
  };

  const handleConfirmAcceptCi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInstallmentForCi) return;

    setIsSubmittingCiAccept(true);
    const assignedTechObj = technicians.find((t) => t.id === ciAssignTechId);
    const assignedTechName = assignedTechObj ? `${assignedTechObj.firstName} ${assignedTechObj.lastName}` : 'Authorized CI Officer';

    try {
      const meta = parseInstallmentMeta(selectedInstallmentForCi.issue);
      meta.ciNotes = ciInspectionNotes.trim();
      meta.assignedCiTechId = ciAssignTechId;
      meta.assignedCiTechName = assignedTechName;
      meta.ciAcceptedAt = new Date().toISOString();
      const issueString = JSON.stringify(meta);

      const res = await fetch('/api/installments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedInstallmentForCi.id,
          status: 'CI_ACCEPTED',
          assignedTech: assignedTechName,
          issue: issueString,
        }),
      });

      if (res.ok) {
        setInstallments((prev) => prev.map((i) => (i.id === selectedInstallmentForCi.id ? { ...i, status: 'CI_ACCEPTED', assignedTech: assignedTechName, issue: issueString } : i)));
        if (selectedInstallment && selectedInstallment.id === selectedInstallmentForCi.id) {
          setSelectedInstallment({ ...selectedInstallment, status: 'CI_ACCEPTED', assignedTech: assignedTechName, issue: issueString });
        }
        showAlert({
          title: 'Dispatched to CI Officer',
          message: `Application ${selectedInstallmentForCi.appId} for ${selectedInstallmentForCi.name} is now accepted for CI and assigned to ${assignedTechName}! The inspection instructions have been forwarded to the technician page.`,
          type: 'success',
        });
        setSelectedInstallmentForCi(null);
      } else {
        const errJson = await res.json().catch(() => ({}));
        showAlert({ title: 'Error', message: errJson.error || 'Failed to update installment status', type: 'error' });
      }
    } catch (err: any) {
      console.error(err);
      showAlert({ title: 'Error', message: err?.message || 'Failed to update installment status', type: 'error' });
    } finally {
      setIsSubmittingCiAccept(false);
    }
  };

  const handleRejectInstallment = async (inst: Installment) => {
    const isConfirmed = await confirm({
      title: 'Reject Application',
      message: `Are you sure you want to reject installment application ${inst.appId}?`,
      confirmText: 'Reject Application',
    });
    if (!isConfirmed) return;

    try {
      const res = await fetch('/api/installments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: inst.id, status: 'REJECTED' }),
      });

      if (res.ok) {
        setInstallments((prev) => prev.map((i) => (i.id === inst.id ? { ...i, status: 'REJECTED' } : i)));
        setSelectedInstallment((prev) => (prev && prev.id === inst.id ? { ...prev, status: 'REJECTED' } : prev));
        showAlert({ title: 'Application Rejected', message: `Application ${inst.appId} has been marked as Rejected.` });
      } else {
        const errJson = await res.json().catch(() => ({}));
        showAlert({ title: 'Error', message: errJson.error || 'Failed to reject installment application', type: 'error' });
      }
    } catch (err: any) {
      console.error(err);
      showAlert({ title: 'Error', message: err?.message || 'Failed to reject installment application', type: 'error' });
    }
  };

  const handleOpenScheduleInstallmentModal = (inst: Installment) => {
    if (inst.status !== 'CI_ACCEPTED') {
      showAlert({
        title: 'CI Acceptance Required',
        message: 'This installment application must first be accepted for Credit Investigation (CI) before you can assign a technician and schedule the installation.',
        type: 'warning',
      });
      return;
    }
    setSelectedInstallmentToSchedule(inst);
    setInstallmentScheduleTechId(technicians.length > 0 ? technicians[0].id : '');
    const tomorrow = new Date(Date.now() + 86400000);
    setInstallmentScheduleDate(tomorrow.toISOString().split('T')[0]);
    setInstallmentScheduleTimeSlot('Morning (08:00 AM - 12:00 PM)');
    setInstallmentScheduleNotes(`New Installation for Installment #${inst.appId}`);
  };

  const handleConfirmScheduleInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInstallmentToSchedule) return;

    if (!installmentScheduleTechId) {
      showAlert({ title: 'Technician Required', message: 'Please select a technician to assign.', type: 'error' });
      return;
    }

    if (!installmentScheduleDate) {
      showAlert({ title: 'Date Required', message: 'Please select an installation schedule date.', type: 'error' });
      return;
    }

    setIsSubmittingInstallmentSchedule(true);
    const assignedTech = technicians.find((t) => t.id === installmentScheduleTechId) || {
      id: installmentScheduleTechId,
      firstName: 'Certified',
      lastName: 'Technician',
    };
    const scheduledDateStr = `${installmentScheduleDate} ${installmentScheduleTimeSlot}`;

    try {
      // 1. Send to Dispatch Queue
      await fetch('/api/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dispatchNo: 'DIS-' + Math.floor(1000 + Math.random() * 9000),
          type: 'New Installation',
          customerId: selectedInstallmentToSchedule.userId || 'guest',
          name: selectedInstallmentToSchedule.name,
          location: selectedInstallmentToSchedule.location || 'Customer Address',
          item: selectedInstallmentToSchedule.item,
          horsepower: getDispatchHorsepower({ item: selectedInstallmentToSchedule.item, type: 'New Installation', customerId: selectedInstallmentToSchedule.userId } as any),
          status: 'Assigned',
          scheduledDate: scheduledDateStr,
          assignedTechName: `${assignedTech.firstName} ${assignedTech.lastName}`,
          technicianIds: [assignedTech.id],
          notes: installmentScheduleNotes || `Delivery & Installation for Installment #${selectedInstallmentToSchedule.appId}`,
        }),
      });

      // 2. Update Installment application status to COMPLETED with assignedTech and scheduledDate
      await fetch('/api/installments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedInstallmentToSchedule.id,
          status: 'COMPLETED',
          assignedTech: `${assignedTech.firstName} ${assignedTech.lastName}`,
          scheduledDate: scheduledDateStr,
        }),
      });

      // 3. Auto register AC for customer
      if (selectedInstallmentToSchedule.userId && selectedInstallmentToSchedule.userId !== 'guest') {
        await fetch('/api/registered-acs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: selectedInstallmentToSchedule.userId,
            location: selectedInstallmentToSchedule.location || 'Customer Address',
            brandModel: selectedInstallmentToSchedule.item,
            acType: 'Split Type Inverter',
            horsepower: selectedInstallmentToSchedule.item?.match(/\b(\d+(?:\.\d+)?\s*HP)\b/i)?.[1] || '1.5 HP',
            paymentType: 'Installment',
            months: selectedInstallmentToSchedule.term,
            purchasedFromStore: true,
          }),
        }).catch(console.error);
      }

      setInstallments((prev) =>
        prev.map((i) =>
          i.id === selectedInstallmentToSchedule.id
            ? {
              ...i,
              status: 'COMPLETED',
              assignedTech: `${assignedTech.firstName} ${assignedTech.lastName}`,
              scheduledDate: scheduledDateStr,
            }
            : i
        )
      );

      // Refresh dispatch list
      const dispatchRes = await fetch('/api/dispatch').then((r) => r.json());
      if (Array.isArray(dispatchRes)) {
        setDispatch(dispatchRes);
      }

      setSelectedInstallmentToSchedule(null);
      showAlert({
        title: 'Installment Scheduled & Dispatched',
        message: `Application #${selectedInstallmentToSchedule.appId} approved! Assigned to ${assignedTech.firstName} ${assignedTech.lastName} for ${scheduledDateStr}. It is now in Dispatch & Schedule under New Installation.`,
      });
    } catch (err) {
      console.error(err);
      showAlert({ title: 'Error', message: 'Failed to schedule installment application.', type: 'error' });
    } finally {
      setIsSubmittingInstallmentSchedule(false);
    }
  };

  const handleApproveInstallment = (inst: Installment) => {
    handleOpenScheduleInstallmentModal(inst);
  };

  const handleReturnInstallmentUnit = async (inst: Installment) => {
    const confirmed = await confirm({
      title: 'Return / Repossess AC Unit',
      message: `Mark ${inst.item} for ${inst.name} (${inst.appId}) as returned/repossessed?\n\nThis will close the installment ledger, stop remaining monthly payments, and restore 1 unit back to Inventory.`,
      confirmText: 'Confirm Return',
      cancelText: 'Cancel',
    });
    if (!confirmed) return;

    try {
      const meta = parseInstallmentMeta(inst.issue);
      const updatedIssue = JSON.stringify({
        ...meta,
        returned: true,
        returnedAt: new Date().toISOString(),
      });

      const res = await fetch('/api/installments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: inst.id,
          status: 'REJECTED',
          issue: updatedIssue,
        }),
      });

      if (!res.ok) throw new Error('Failed to mark installment as returned');

      // Restore 1 unit back to matching inventory item if found
      const instItemLower = (inst.item || '').toLowerCase();
      const matchedInv = inventory.find((inv) => {
        const full = `${inv.brand || ''} ${inv.model || ''}`.trim().toLowerCase();
        return full && (instItemLower.includes(full) || full.includes(instItemLower) || instItemLower.includes((inv.model || '').toLowerCase()));
      });

      if (matchedInv) {
        const invRes = await fetch('/api/inventory', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: matchedInv.id, stock: matchedInv.stock + 1 }),
        });
        if (invRes.ok) {
          setInventory((prev) => prev.map((i) => (i.id === matchedInv.id ? { ...i, stock: i.stock + 1 } : i)));
        }
      }

      setInstallments((prev) =>
        prev.map((i) => (i.id === inst.id ? { ...i, status: 'REJECTED', issue: updatedIssue } : i))
      );
      showAlert({
        title: 'Unit Returned',
        message: `${inst.item} (${inst.appId}) has been marked as returned${matchedInv ? ' and 1 unit was restored to Inventory' : ''}.`,
        type: 'success',
      });
    } catch (err) {
      console.error(err);
      showAlert({ title: 'Error', message: 'Failed to process unit return. Please try again.', type: 'error' });
    }
  };

  // ==========================================
  // INSTALLMENT PROOFS ACTIONS
  // ==========================================
  const handleOpenPostProofModal = (prefillFromInstallment?: Installment) => {
    if (prefillFromInstallment) {
      setProofCustomerName(prefillFromInstallment.name || '');
      setProofCustomerLocation(prefillFromInstallment.location ? prefillFromInstallment.location.split('|')[0].trim() : 'Philippines');
      setProofUnitModel(prefillFromInstallment.item || '');
      setProofHorsepower(getDispatchHorsepower({ item: prefillFromInstallment.item, customerId: prefillFromInstallment.userId } as any));
      setProofJobOrderNo(prefillFromInstallment.appId || `INST-${Math.floor(1000 + Math.random() * 9000)}`);
      setProofTechnicianName(prefillFromInstallment.assignedTech || (technicians[0] ? `${technicians[0].firstName} ${technicians[0].lastName}` : 'Carlos Rivera'));
      setProofInstallDate(prefillFromInstallment.scheduledDate?.split(' ')[0] || new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }));
      setProofInstallType('Standard Back-to-Back Installation');
      setProofReview(`Verified completed installment AC installation for ${prefillFromInstallment.name}. Vacuum tested and commissioned normal.`);
      setProofPhotoUrl('/installed-ac/midea1.jpg');
      setProofPhotoUrl2('/installed-ac/midea2.jpg');
    } else {
      setProofCustomerName('');
      setProofCustomerLocation('');
      setProofUnitModel('');
      setProofHorsepower('1.5 HP');
      setProofJobOrderNo(`INST-${Math.floor(1000 + Math.random() * 9000)}`);
      setProofTechnicianName(technicians[0] ? `${technicians[0].firstName} ${technicians[0].lastName}` : 'Carlos Rivera');
      setProofInstallDate(new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }));
      setProofInstallType('Standard Back-to-Back Installation');
      setProofReview('Completed and verified AC installment by FrostTech technicians.');
      setProofPhotoUrl('/installed-ac/midea1.jpg');
      setProofPhotoUrl2('/installed-ac/midea2.jpg');
    }
    setShowPostProofModal(true);
  };

  const handlePostInstallmentProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofCustomerName.trim() || !proofUnitModel.trim()) return;

    setIsPostingProof(true);
    try {
      const res = await fetch('/api/installment-proofs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: proofCustomerName,
          customerLocation: proofCustomerLocation || 'Philippines',
          unitModel: proofUnitModel,
          unitType: proofUnitType,
          horsepower: proofHorsepower,
          technicianName: proofTechnicianName || 'Certified Technician',
          jobOrderNo: proofJobOrderNo || `INST-${Math.floor(1000 + Math.random() * 9000)}`,
          installDate: proofInstallDate || new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
          installType: proofInstallType,
          rating: proofRating,
          review: proofReview,
          photoUrl: proofPhotoUrl,
          photoUrl2: proofPhotoUrl2,
        }),
      });

      if (res.ok) {
        const created = await res.json();
        setInstallmentProofs([created, ...installmentProofs]);
        setShowPostProofModal(false);
        showAlert({ title: 'Proof Published', message: 'Installment proof has been published to the public showcase!' });
      } else {
        showAlert({ title: 'Error', message: 'Failed to publish installment proof.', type: 'error' });
      }
    } catch (err) {
      console.error('Error posting proof:', err);
      showAlert({ title: 'Error', message: 'Error posting installment proof.', type: 'error' });
    } finally {
      setIsPostingProof(false);
    }
  };

  const handleDeleteInstallmentProof = async (id: string) => {
    const ok = await confirm({ title: 'Delete Proof', message: 'Are you sure you want to delete this installment proof from the showcase?', confirmText: 'Delete Proof' });
    if (!ok) return;
    try {
      const res = await fetch(`/api/installment-proofs?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        setInstallmentProofs(installmentProofs.filter((p) => p.id !== id));
        showAlert({ title: 'Deleted', message: 'Installment proof deleted.' });
      }
    } catch (err) {
      console.error('Delete proof error:', err);
    }
  };

  // ==========================================
  // USER DIRECTORY ACTIONS
  // ==========================================
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFirstName || !newLastName || !newEmail || !newPassword) {
      showAlert({ title: 'Required', message: 'Please fill out all user fields.', type: 'warning' });
      return;
    }
    const nameRegex = /^[A-Za-z\s'-]+$/;
    if (!nameRegex.test(newFirstName.trim()) || !nameRegex.test(newLastName.trim())) {
      showAlert({ title: 'Invalid Name', message: 'First and last name must contain alphabetical letters only (no numbers or symbols).', type: 'warning' });
      return;
    }
    if (newPhone.trim() && !/^[0-9+\-\s()]+$/.test(newPhone.trim())) {
      showAlert({ title: 'Invalid Phone', message: 'Phone number must contain numbers only (no letters).', type: 'warning' });
      return;
    }

    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: newFirstName,
          lastName: newLastName,
          email: newEmail,
          phone: newPhone,
          password: newPassword,
          role: newRole,
          techRank: isCustomRole
            ? (newCustomRoleTitle.trim() || 'Custom Staff')
            : (newRole === 'TECHNICIAN' ? newTechRank : null),
          permissions: newPermissions,
        }),
      });

      if (res.ok) {
        const created = await res.json();
        setAllUsers([created, ...allUsers]);
        setShowAddUserModal(false);
        setNewFirstName('');
        setNewLastName('');
        setNewEmail('');
        setNewPhone('');
        setNewPassword('');
        setNewRole('CUSTOMER');
        setNewTechRank('Senior Tech');
        setIsCustomRole(false);
        setNewCustomRoleTitle('');
        setNewPermissions([]);
        showAlert({ title: 'User Created', message: `${created.techRank || created.role} account created successfully!` });
      } else {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to create user');
      }
    } catch (err: any) {
      console.error(err);
      showAlert({ title: 'Error', message: err.message || 'Error creating user', type: 'error' });
    }
  };

  // Open Edit User Modal
  const openEditUser = (user: AppUser) => {
    setEditingUser(user);
    setEditRole((user.role as any) || 'CUSTOMER');
    const isCustom = Boolean(user.techRank && !TECH_RANKS.includes(user.techRank));
    setIsEditCustomRole(isCustom);
    setEditCustomRoleTitle(isCustom ? (user.techRank || '') : '');
    setEditTechRank(!isCustom && user.techRank ? user.techRank : 'Senior Tech');
    try {
      const parsed = JSON.parse(user.permissions || '[]');
      setEditPermissions(Array.isArray(parsed) ? parsed : []);
    } catch {
      setEditPermissions([]);
    }
  };

  // Save Edit User
  const handleSaveEditUser = async () => {
    if (!editingUser) return;
    setIsSavingEdit(true);
    try {
      const assignedTechRank = isEditCustomRole
        ? (editCustomRoleTitle.trim() || 'Custom Staff')
        : (editRole === 'TECHNICIAN' ? editTechRank : null);

      const res = await fetch('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingUser.id,
          role: editRole,
          techRank: assignedTechRank,
          permissions: editPermissions,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setAllUsers(allUsers.map((u) => (u.id === updated.id ? updated : u)));
        setEditingUser(null);
        showAlert({ title: 'User Updated', message: `${updated.firstName} ${updated.lastName}'s profile updated successfully!` });
      } else {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update user');
      }
    } catch (err: any) {
      console.error(err);
      showAlert({ title: 'Error', message: err.message || 'Error updating user', type: 'error' });
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Toggle permission helper
  const togglePermission = (perms: string[], key: string): string[] =>
    perms.includes(key) ? perms.filter((p) => p !== key) : [...perms, key];

  // Quick toggle Credit Investigation (CI Officer) status
  const handleToggleCiOfficer = async (user: AppUser) => {
    const currentlyCi = isCiOfficer(user);
    let perms: string[] = [];
    try {
      perms = JSON.parse(user.permissions || '[]');
      if (!Array.isArray(perms)) perms = [];
    } catch {
      perms = [];
    }

    let newPerms: string[];
    let newRank = user.techRank;

    if (currentlyCi) {
      newPerms = perms.filter((p) => p !== 'ci');
      if (newRank === 'Credit Investigator (CI)' || newRank === 'CI Officer & Field Tech') {
        newRank = 'Senior Tech';
      }
    } else {
      newPerms = perms.includes('ci') ? perms : [...perms, 'ci'];
    }

    try {
      const res = await fetch('/api/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: user.id,
          role: user.role,
          techRank: newRank,
          permissions: newPerms,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        setAllUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        showAlert({
          title: currentlyCi ? 'CI Revoked' : 'CI Authorized',
          message: `${user.firstName} ${user.lastName} is ${currentlyCi ? 'no longer' : 'now authorized as'} a Credit Investigator (CI Officer).`,
        });
      } else {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update user');
      }
    } catch (err: any) {
      console.error(err);
      showAlert({ title: 'Error', message: err.message || 'Failed to update CI status', type: 'error' });
    }
  };

  // ==========================================
  // MAINTENANCE SCHEDULE NOTIFICATIONS (6-MONTH)
  // ==========================================
  const handleSend6MonthReminder = async (m: MaintenanceItem) => {
    const isConfirmed = await confirm({
      title: 'Send 6-Month Reminder',
      message: `Send 6-month routine maintenance notification to ${m.name} for "${m.item}"?`,
      confirmText: 'Send Notification',
    });
    if (!isConfirmed) return;

    try {
      await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'EMAIL_CUSTOMER',
          to: m.customer?.email || 'customer@frosttech.com',
          subject: 'FrostTech 6-Month Maintenance Notice',
          message: `Dear ${m.name},\nYour AC unit "${m.item}" is due for its 6-month routine maintenance inspection. Routine checks ensure maximum cooling performance and energy efficiency.\nContact FrostTech to schedule your visit!`,
        }),
      });
      showAlert({ title: 'Reminder Sent', message: `6-month maintenance notice sent to ${m.name}!` });
    } catch (err) {
      console.error(err);
      showAlert({ title: 'Error', message: 'Failed to send notification', type: 'error' });
    }
  };

  // Open Maintenance Details & AC Modal
  const handleOpenMaintenanceDetails = (m: MaintenanceItem) => {
    setSelectedMaintenanceModal(m);

    // Parse date
    let datePart = '';
    if (m.scheduledDate && m.scheduledDate.match(/^\d{4}-\d{2}-\d{2}/)) {
      datePart = m.scheduledDate.slice(0, 10);
    } else {
      datePart = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    }
    setMaintScheduleDate(datePart);
    setMaintLastDate(
      m.lastMaintenance && m.lastMaintenance !== 'First Service (New Unit)'
        ? m.lastMaintenance
        : ''
    );

    // Match technician
    if (m.technicianId) {
      setMaintScheduleTechId(m.technicianId);
    } else if (technicians.length > 0) {
      const found = technicians.find(
        (t) => `${t.firstName} ${t.lastName}`.toLowerCase() === (m.technicianName || '').toLowerCase()
      );
      setMaintScheduleTechId(found ? found.id : technicians[0].id);
    } else {
      setMaintScheduleTechId('');
    }

    setMaintStatus(m.status === 'COMPLETED' ? 'COMPLETED' : m.status === 'OVERDUE' ? 'OVERDUE' : 'SCHEDULED');
    setMaintNotes(m.notes || '');

    // Set time slot if present
    if (m.scheduledDate && m.scheduledDate.includes('09:00')) {
      setMaintScheduleTimeSlot('09:00 AM Sharp');
    } else if (m.scheduledDate && (m.scheduledDate.includes('01:00') || m.scheduledDate.includes('13:00'))) {
      setMaintScheduleTimeSlot('Afternoon (01:00 PM - 05:00 PM)');
    } else {
      setMaintScheduleTimeSlot('Morning (08:00 AM - 12:00 PM)');
    }
  };

  // Save Maintenance Schedule and Technician Assignment
  const handleSaveMaintenanceSchedule = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedMaintenanceModal) return;
    setIsSavingMaintenance(true);

    try {
      const assignedTech = technicians.find((t) => t.id === maintScheduleTechId) || (
        maintScheduleTechId
          ? { id: maintScheduleTechId, firstName: 'Assigned', lastName: 'Technician', techRank: 'Tech' }
          : null
      );
      const techName = assignedTech ? `${assignedTech.firstName} ${assignedTech.lastName}` : (selectedMaintenanceModal.technicianName || 'Certified Tech');
      const scheduledDateStr = `${maintScheduleDate} ${maintScheduleTimeSlot}`;

      // 1. Update Maintenance schedule record via PATCH
      const res = await fetch('/api/maintenance', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedMaintenanceModal.id,
          technicianId: assignedTech ? assignedTech.id : null,
          technicianName: techName,
          scheduledDate: scheduledDateStr,
          lastMaintenance: maintLastDate || null,
          status: maintStatus,
          notes: maintNotes,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to update maintenance schedule');
      }

      // 2. Also ensure a dispatch item is created / synchronized so technician sees it
      if (assignedTech) {
        try {
          await fetch('/api/dispatch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              dispatchNo: 'DIS-' + Math.floor(1000 + Math.random() * 9000),
              type: selectedMaintenanceModal.serviceType,
              customerId: selectedMaintenanceModal.customerId,
              name: selectedMaintenanceModal.name,
              location: selectedMaintenanceModal.address,
              item: selectedMaintenanceModal.item,
              horsepower: getDispatchHorsepower({ item: selectedMaintenanceModal.item, notes: maintNotes, type: selectedMaintenanceModal.serviceType, customerId: selectedMaintenanceModal.customerId } as any),
              status: 'Assigned',
              scheduledDate: scheduledDateStr,
              assignedTechName: techName,
              technicianIds: [assignedTech.id],
              notes: maintNotes || `Scheduled maintenance for ${selectedMaintenanceModal.scheduleNo}`,
            }),
          });
          fetch('/api/dispatch').then((r) => r.json()).then(setDispatch).catch(console.error);
        } catch (dispatchErr) {
          console.error('Dispatch sync error:', dispatchErr);
        }
      }

      // 3. Update local maintenance state
      setMaintenance((prev) =>
        prev.map((m) =>
          m.id === selectedMaintenanceModal.id
            ? {
              ...m,
              technicianId: assignedTech ? assignedTech.id : undefined,
              technicianName: techName,
              scheduledDate: scheduledDateStr,
              lastMaintenance: maintLastDate || 'First Service (New Unit)',
              status: maintStatus,
              notes: maintNotes,
            }
            : m
        )
      );

      showAlert({
        title: 'Maintenance Updated',
        message: `Maintenance schedule #${selectedMaintenanceModal.scheduleNo} has been assigned to ${techName} for ${scheduledDateStr}.`,
        type: 'success',
      });

      setSelectedMaintenanceModal(null);
    } catch (err) {
      console.error('Error saving maintenance schedule:', err);
      showAlert({
        title: 'Error',
        message: 'Failed to update maintenance schedule. Please try again.',
        type: 'error',
      });
    } finally {
      setIsSavingMaintenance(false);
    }
  };

  // Helper functions for Dispatch service type classification
  const isReinstallType = (t: string) => {
    const s = (t || '').toLowerCase();
    return s.includes('re-install') || s.includes('reinstall') || s.includes('relocat');
  };
  const isNewInstallType = (t: string) => {
    const s = (t || '').toLowerCase();
    return s.includes('install') && !isReinstallType(t);
  };
  const isInstallationType = (t: string) => {
    const s = (t || '').toLowerCase();
    return s.includes('install');
  };
  const isDeepCleanType = (t: string) => {
    const s = (t || '').toLowerCase();
    return s.includes('clean') && (s.includes('deep') || s.includes('chem'));
  };
  const isStandardCleanType = (t: string) => {
    const s = (t || '').toLowerCase();
    return s.includes('clean') && !isDeepCleanType(t);
  };
  const isCleaningType = (t: string) => {
    const s = (t || '').toLowerCase();
    return s.includes('clean');
  };
  const isRepairType = (t: string) => {
    const s = (t || '').toLowerCase();
    return s.includes('repair') || s.includes('diagnostic');
  };

  // Helper: dynamically extract or infer horsepower for any dispatch item (Installation, Cleaning, Repair)
  const getDispatchHorsepower = (d: DispatchItem | { item?: string; notes?: string; type?: string; customerId?: string; horsepower?: string | null }) => {
    // 1. If explicit horsepower is already provided and valid
    if (d.horsepower && d.horsepower.trim() && d.horsepower.trim() !== 'null' && d.horsepower.trim() !== 'undefined') {
      const trimmed = d.horsepower.trim();
      return /^\d+(\.\d+)?$/i.test(trimmed) ? `${trimmed} HP` : trimmed;
    }

    const combined = `${d.item || ''} ${d.notes || ''}`.trim();

    // 2. Regex search in item title or notes (e.g. 1.5 HP, 1.0 HP, 2.0 HP, 2.5 HP, 0.75 HP)
    const match = combined.match(/\b(0\.5|0\.75|1\.0|1\.5|2\.0|2\.5|3\.0|[1-3])\s*HP\b/i);
    if (match) {
      const num = match[1];
      return `${num.includes('.') ? num : num + '.0'} HP`;
    }

    // 3. Match from customer's registered ACs (via allUsers)
    if (d.customerId) {
      const targetUser = allUsers.find((u) => u.id === d.customerId);
      const userACs = targetUser?.registeredACs || [];
      const matched = userACs.find((ac: any) => {
        const m = (ac.brandModel || '').toLowerCase();
        const itm = (d.item || '').toLowerCase();
        return m && (itm.includes(m) || m.includes(itm));
      }) || (userACs.length === 1 ? userACs[0] : null);
      if (matched?.horsepower) return matched.horsepower;
    }

    // 4. Match from inventory catalog
    const itmLower = (d.item || '').toLowerCase();
    const invMatch = inventory.find((inv) => {
      const b = (inv.brand || '').toLowerCase();
      const m = (inv.model || '').toLowerCase();
      return (b && itmLower.includes(b)) || (m && itmLower.includes(m));
    });
    if (invMatch?.horsepower) return invMatch.horsepower;

    // 5. Model/Brand standard heuristics
    if (itmLower.includes('window')) return '1.0 HP';
    if (itmLower.includes('floor')) return '2.5 HP';
    if (itmLower.includes('midea')) return '1.5 HP';
    if (itmLower.includes('samsung')) return '1.5 HP';
    if (itmLower.includes('carrier')) return '1.5 HP';
    if (itmLower.includes('chiq')) return '1.0 HP';
    if (itmLower.includes('iffalcon')) return '1.0 HP';
    if (itmLower.includes('tcl')) return '1.0 HP';
    if (itmLower.includes('daikin')) return '1.5 HP';
    if (itmLower.includes('panasonic')) return '1.5 HP';
    if (itmLower.includes('condura')) return '1.5 HP';
    if (itmLower.includes('split') || itmLower.includes('inverter')) return '1.5 HP';

    // 6. Default standard residential capacity fallback
    return '1.5 HP';
  };

  // Category counts
  const countDispatchCategoryAll = dispatch.length;
  const countDispatchCategoryInstall = dispatch.filter((d) => isInstallationType(d.type)).length;
  const countDispatchCategoryCleaning = dispatch.filter((d) => isCleaningType(d.type)).length;
  const countDispatchCategoryRepair = dispatch.filter((d) => isRepairType(d.type)).length;

  // Sub-filter counts for Installation
  const countInstallAll = countDispatchCategoryInstall;
  const countInstallNew = dispatch.filter((d) => isNewInstallType(d.type)).length;
  const countInstallReinstall = dispatch.filter((d) => isReinstallType(d.type)).length;

  // Sub-filter counts for Cleaning
  const countCleaningAll = countDispatchCategoryCleaning;
  const countCleaningStandard = dispatch.filter((d) => isStandardCleanType(d.type)).length;
  const countCleaningDeep = dispatch.filter((d) => isDeepCleanType(d.type)).length;

  // Category & Sub-filter scoped dispatch list (before status filtering)
  const categoryScopedDispatch = dispatch.filter((d) => {
    const type = d.type || '';
    if (dispatchCategoryFilter === 'INSTALLATION') {
      if (!isInstallationType(type)) return false;
      if (dispatchInstallationSubFilter === 'NEW' && !isNewInstallType(type)) return false;
      if (dispatchInstallationSubFilter === 'REINSTALL' && !isReinstallType(type)) return false;
    } else if (dispatchCategoryFilter === 'CLEANING') {
      if (!isCleaningType(type)) return false;
      if (dispatchCleaningSubFilter === 'STANDARD' && !isStandardCleanType(type)) return false;
      if (dispatchCleaningSubFilter === 'DEEP' && !isDeepCleanType(type)) return false;
    } else if (dispatchCategoryFilter === 'REPAIR') {
      if (!isRepairType(type)) return false;
    }
    return true;
  });

  // Calculate status counts based on the active category & sub-filter selection
  const countDispatchAll = categoryScopedDispatch.length;
  const countDispatchAssigned = categoryScopedDispatch.filter((d) => (d.status || '').toLowerCase() === 'assigned').length;
  const countDispatchPending = categoryScopedDispatch.filter((d) => {
    const s = (d.status || '').toLowerCase();
    return s === 'pending' || s === 'queued';
  }).length;
  const countDispatchCompleted = categoryScopedDispatch.filter((d) => (d.status || '').toLowerCase() === 'completed').length;
  const countDispatchFlagged = categoryScopedDispatch.filter((d) => (d.notes || '').includes('[FLAGGED')).length;

  // Final filtered list including status filter and searchQuery
  const filteredDispatch = categoryScopedDispatch.filter((d) => {
    const s = (d.status || '').toLowerCase();
    if (dispatchStatusFilter === 'Assigned' && s !== 'assigned') return false;
    if (dispatchStatusFilter === 'Pending' && s !== 'pending' && s !== 'queued') return false;
    if (dispatchStatusFilter === 'Completed' && s !== 'completed') return false;
    if (dispatchStatusFilter === 'Flagged' && !(d.notes || '').includes('[FLAGGED')) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        (d.dispatchNo || '').toLowerCase().includes(q) ||
        (d.name || '').toLowerCase().includes(q) ||
        (d.location || '').toLowerCase().includes(q) ||
        (d.item || '').toLowerCase().includes(q) ||
        (d.type || '').toLowerCase().includes(q) ||
        (d.assignedTechName || '').toLowerCase().includes(q) ||
        (d.status || '').toLowerCase().includes(q) ||
        (d.notes || '').toLowerCase().includes(q) ||
        (getDispatchHorsepower(d) || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const dispatchTotalPages = Math.max(1, Math.ceil(filteredDispatch.length / DISPATCH_PER_PAGE));
  const currentDispatchPage = Math.min(dispatchCurrentPage, dispatchTotalPages);
  const paginatedDispatch = filteredDispatch.slice(
    (currentDispatchPage - 1) * DISPATCH_PER_PAGE,
    currentDispatchPage * DISPATCH_PER_PAGE
  );

  if (!authChecked) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', color: '#052e80', fontWeight: 700, fontSize: '1rem' }}>
        Verifying administrator access...
      </div>
    );
  }

  return (
    <>
      <ModalComponent />

      {/* Standardized FrostTech Header */}
      <header
        style={{
          background: 'linear-gradient(135deg, #072a6b 0%, #0b3080 100%)',
          backdropFilter: 'blur(16px)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.15)',
          color: '#ffffff',
          padding: '0.8rem 4%',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          position: 'sticky',
          top: 0,
          zIndex: 100,
          boxShadow: '0 4px 18px rgba(2, 100, 160, 0.25)',
        }}
      >
        <Link href="/" className="logo" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img
            src="/LOGO.jpg"
            alt="FrostTech Logo"
            style={{ width: '36px', height: '36px', borderRadius: '8px', objectFit: 'cover', border: '1.5px solid rgba(255, 255, 255, 0.35)' }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontWeight: 800, fontSize: '1.35rem', color: '#ffffff', letterSpacing: '-0.5px' }}>
              Frost<span style={{ color: '#bae6fd' }}>Tech</span>
            </span>
            <span
              style={{
                fontSize: '0.72rem',
                background: 'rgba(255, 255, 255, 0.2)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.35)',
                padding: '2px 8px',
                borderRadius: '999px',
                fontWeight: 700,
                letterSpacing: '0.04em',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <i className="fa-solid fa-shield-halved" style={{ fontSize: '0.68rem' }}></i> ADMIN
            </span>
          </div>
        </Link>

        <div style={{ display: 'flex', flex: 1, maxWidth: '480px', margin: '0 2rem' }}>
          <div style={{ position: 'relative', width: '100%' }}>
            <input
              type="text"
              placeholder="Search SKU, customer, model, orders..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDispatchCurrentPage(1);
                setOrdersPage(1);
                setCartHoldsPage(1);
                setServicesPage(1);
                setInstallmentsPage(1);
                setInstallmentMonitoringPage(1);
                setMaintenancePage(1);
                setInvoicesPage(1);
              }}
              style={{
                width: '100%',
                padding: searchQuery ? '0.65rem 2.2rem 0.65rem 2.5rem' : '0.65rem 1rem 0.65rem 2.5rem',
                borderRadius: '999px',
                border: '1px solid rgba(255, 255, 255, 0.28)',
                background: 'rgba(255, 255, 255, 0.16)',
                fontSize: '0.9rem',
                color: '#ffffff',
                outline: 'none',
              }}
            />
            <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#bae6fd', pointerEvents: 'none' }}></i>
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDispatchCurrentPage(1);
                  setOrdersPage(1);
                  setCartHoldsPage(1);
                  setServicesPage(1);
                  setInstallmentsPage(1);
                  setInstallmentMonitoringPage(1);
                  setMaintenancePage(1);
                  setInvoicesPage(1);
                }}
                style={{
                  position: 'absolute',
                  right: '0.75rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'rgba(255, 255, 255, 0.25)',
                  border: 'none',
                  borderRadius: '50%',
                  width: '20px',
                  height: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                }}
                title="Clear search"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.82rem',
              color: '#f0fdf4',
              background: 'rgba(255, 255, 255, 0.15)',
              padding: '0.35rem 0.8rem',
              borderRadius: '999px',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              fontWeight: 600,
            }}
          >
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#4ade80', display: 'inline-block' }}></span>
            <span>System Online</span>
          </div>

          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setKebabOpen(!kebabOpen)}
              style={{
                background: kebabOpen ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.16)',
                border: '1px solid rgba(255, 255, 255, 0.28)',
                borderRadius: '999px',
                padding: '4px 10px 4px 5px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                color: '#ffffff',
                transition: 'all 0.2s ease',
              }}
              title="Admin Menu"
            >
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: '#ffffff',
                  color: '#0284c7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                }}
              >
                AD
              </div>
              <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>Admin</span>
              <i className="fa-solid fa-chevron-down" style={{ fontSize: '0.72rem', opacity: 0.85 }}></i>
            </button>

            {kebabOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: '48px',
                  right: 0,
                  background: '#ffffff',
                  borderRadius: '16px',
                  boxShadow: '0 20px 40px -10px rgba(15, 23, 42, 0.25)',
                  border: '1px solid #e2e8f0',
                  minWidth: '220px',
                  padding: '0.6rem 0',
                  zIndex: 200,
                  overflow: 'hidden',
                }}
              >
                <div style={{ padding: '0.75rem 1.1rem', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
                  <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.9rem' }}>Administrator</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>admin@frosttech.com</div>
                </div>

                <Link
                  href="/"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '0.7rem 1.2rem',
                    color: '#0f172a',
                    textDecoration: 'none',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                  }}
                >
                  <i className="fa-solid fa-store" style={{ color: '#0284c7', width: '16px' }}></i> View Storefront
                </Link>
                <Link
                  href="/profile"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '0.7rem 1.2rem',
                    color: '#0f172a',
                    textDecoration: 'none',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                  }}
                >
                  <i className="fa-solid fa-user" style={{ color: '#0284c7', width: '16px' }}></i> Customer View
                </Link>
                <div style={{ height: '1px', background: '#f1f5f9', margin: '4px 0' }}></div>
                <a
                  href="#"
                  onClick={handleLogout}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '0.7rem 1.2rem',
                    color: '#ef4444',
                    textDecoration: 'none',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                  }}
                >
                  <i className="fa-solid fa-right-from-bracket" style={{ width: '16px' }}></i> Log Out
                </a>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Admin Layout */}
      <div style={{ display: 'flex', minHeight: 'calc(100vh - 72px)', background: '#f5f5f5' }}>
        {/* Mobile toggle */}
        <div className="mobile-only" style={{ position: 'fixed', top: '75px', left: '10px', zIndex: 40, width: '40px', height: '40px' }}>
          <button
            onClick={() => setAdminMobileOpen(!adminMobileOpen)}
            style={{
              background: '#0284c7',
              color: 'white',
              border: 'none',
              borderRadius: '50%',
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              fontSize: '1.2rem',
            }}
          >
            <i className="fa-solid fa-bars"></i>
          </button>
        </div>

        {/* Admin Sidebar Navigation */}
        <aside
          style={{
            width: isAdminSidebarCollapsed ? '70px' : '260px',
            background: '#ffffff',
            borderRight: '1px solid #e2e8f0',
            padding: '1.5rem 0.8rem',
            transition: 'all 0.3s ease',
            flexShrink: 0,
            overflowY: isAdminSidebarCollapsed ? 'visible' : 'auto',
            overflowX: 'visible',
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', padding: '0 0.4rem' }}>
            {!isAdminSidebarCollapsed && (
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                Management
              </h3>
            )}
            <button
              onClick={() => setIsAdminSidebarCollapsed(!isAdminSidebarCollapsed)}
              style={{
                background: '#f1f5f9',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                width: '32px',
                height: '32px',
                color: '#64748b',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <i className={`fa-solid ${isAdminSidebarCollapsed ? 'fa-chevron-right' : 'fa-chevron-left'}`}></i>
            </button>
          </div>

          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <li>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setActiveTab('tab-inventory'); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: activeTab === 'tab-inventory' ? '#0284c7' : '#475569',
                  background: activeTab === 'tab-inventory' ? '#e0f2fe' : 'transparent',
                }}
              >
                <i className="fa-solid fa-boxes-stacked" style={{ width: '20px', textAlign: 'center', color: '#0284c7' }}></i>
                {!isAdminSidebarCollapsed && <span>Inventory</span>}
              </a>
            </li>

            <li>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setActiveTab('tab-pos'); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: activeTab === 'tab-pos' ? '#0284c7' : '#475569',
                  background: activeTab === 'tab-pos' ? '#e0f2fe' : 'transparent',
                }}
              >
                <i className="fa-solid fa-cash-register" style={{ width: '20px', textAlign: 'center', color: '#0284c7' }}></i>
                {!isAdminSidebarCollapsed && <span>Point of Sale</span>}
              </a>
            </li>

            <li>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setActiveTab('tab-reports'); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: activeTab === 'tab-reports' ? '#0284c7' : '#475569',
                  background: activeTab === 'tab-reports' ? '#e0f2fe' : 'transparent',
                }}
              >
                <i className="fa-solid fa-chart-line" style={{ width: '20px', textAlign: 'center', color: '#0284c7' }}></i>
                {!isAdminSidebarCollapsed && <span>Sales &amp; Invoices</span>}
              </a>
            </li>

            <li>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setActiveTab('tab-installations'); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: activeTab === 'tab-installations' ? '#0284c7' : '#475569',
                  background: activeTab === 'tab-installations' ? '#e0f2fe' : 'transparent',
                }}
              >
                <i className="fa-solid fa-clipboard-check" style={{ width: '20px', textAlign: 'center', color: '#0284c7' }}></i>
                {!isAdminSidebarCollapsed && <span>Order & Services</span>}
                {!isAdminSidebarCollapsed && (orders.filter((o) => o.status === 'Processing' || o.status === 'Pending').length + maintenance.filter((m) => m.status === 'SCHEDULED' || m.status === 'Pending').length) > 0 && (
                  <span style={{ marginLeft: 'auto', background: '#ef4444', color: 'white', padding: '2px 7px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700 }}>
                    {orders.filter((o) => o.status === 'Processing' || o.status === 'Pending').length + maintenance.filter((m) => m.status === 'SCHEDULED' || m.status === 'Pending').length}
                  </span>
                )}
              </a>
            </li>

            <li>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setActiveTab('tab-installments'); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: (activeTab === 'tab-installments' || activeTab === 'tab-installment-monitoring') ? '#0284c7' : '#475569',
                  background: (activeTab === 'tab-installments' || activeTab === 'tab-installment-monitoring') ? '#e0f2fe' : 'transparent',
                }}
              >
                <i className="fa-solid fa-file-invoice-dollar" style={{ width: '20px', textAlign: 'center', color: '#0284c7' }}></i>
                {!isAdminSidebarCollapsed && <span>Installment Approvals</span>}
                {!isAdminSidebarCollapsed && installments.filter((i) => i.status === 'PENDING').length > 0 && (
                  <span style={{ marginLeft: 'auto', background: '#f59e0b', color: 'white', padding: '2px 7px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700 }}>
                    {installments.filter((i) => i.status === 'PENDING').length}
                  </span>
                )}
              </a>
            </li>

            <li>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setActiveTab('tab-installment-proofs'); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: activeTab === 'tab-installment-proofs' ? '#0284c7' : '#475569',
                  background: activeTab === 'tab-installment-proofs' ? '#e0f2fe' : 'transparent',
                }}
              >
                <i className="fa-solid fa-camera-retro" style={{ width: '20px', textAlign: 'center', color: '#0284c7' }}></i>
                {!isAdminSidebarCollapsed && <span>Installment Proofs</span>}
                {!isAdminSidebarCollapsed && installmentProofs.length > 0 && (
                  <span style={{ marginLeft: 'auto', background: '#0284c7', color: 'white', padding: '2px 7px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700 }}>
                    {installmentProofs.length}
                  </span>
                )}
              </a>
            </li>

            {/* DISPATCH & SCHEDULE WITH ACCORDION DROPDOWN & FLYOUT */}
            <li
              style={{ position: 'relative' }}
              onMouseEnter={() => {
                if (isAdminSidebarCollapsed) setIsDispatchFlyoutOpen(true);
              }}
              onMouseLeave={() => {
                if (isAdminSidebarCollapsed) setIsDispatchFlyoutOpen(false);
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: isAdminSidebarCollapsed ? '0.75rem 0.5rem' : '0.75rem 1rem',
                  borderRadius: '10px',
                  cursor: 'pointer',
                  color: activeTab === 'tab-dispatch' ? '#0284c7' : '#475569',
                  background: activeTab === 'tab-dispatch' ? '#e0f2fe' : 'transparent',
                  transition: 'all 0.15s ease',
                }}
                onClick={(e) => {
                  e.preventDefault();
                  setActiveTab('tab-dispatch');
                  if (dispatchCategoryFilter === 'ALL') {
                    setDispatchCategoryFilter('INSTALLATION');
                  }
                  if (!isAdminSidebarCollapsed) {
                    setIsDispatchSubmenuOpen(!isDispatchSubmenuOpen);
                  } else {
                    setIsDispatchFlyoutOpen(!isDispatchFlyoutOpen);
                  }
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', width: isAdminSidebarCollapsed ? '100%' : 'auto', justifyContent: isAdminSidebarCollapsed ? 'center' : 'flex-start' }}>
                  <i
                    className="fa-solid fa-truck-fast"
                    style={{
                      width: '20px',
                      textAlign: 'center',
                      color: '#0284c7',
                      fontSize: '1rem',
                    }}
                  ></i>
                  {!isAdminSidebarCollapsed && (
                    <span style={{ fontSize: '0.92rem', fontWeight: 600 }}>Dispatch & Schedule</span>
                  )}
                </div>

                {!isAdminSidebarCollapsed && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsDispatchSubmenuOpen(!isDispatchSubmenuOpen);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: activeTab === 'tab-dispatch' ? '#0284c7' : '#94a3b8',
                      cursor: 'pointer',
                      padding: '2px 4px',
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    <i
                      className="fa-solid fa-chevron-down"
                      style={{
                        fontSize: '0.72rem',
                        transition: 'transform 0.2s ease',
                        transform: isDispatchSubmenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      }}
                    ></i>
                  </button>
                )}
              </div>

              {/* Submenu: EXPANDED SIDEBAR ACCORDION DROPDOWN */}
              {!isAdminSidebarCollapsed && isDispatchSubmenuOpen && (
                <ul
                  style={{
                    listStyle: 'none',
                    margin: '4px 0 6px 1.5rem',
                    padding: '0 0 0 0.65rem',
                    borderLeft: '2px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '3px',
                  }}
                >
                  {[
                    { key: 'INSTALLATION', label: 'Installation', icon: 'fa-screwdriver-wrench', count: countDispatchCategoryInstall },
                    { key: 'CLEANING', label: 'Cleaning', icon: 'fa-spray-can-sparkles', count: countDispatchCategoryCleaning },
                    { key: 'REPAIR', label: 'Repair', icon: 'fa-wrench', count: countDispatchCategoryRepair },
                  ].map((sub) => {
                    const isSubActive = activeTab === 'tab-dispatch' && dispatchCategoryFilter === sub.key;
                    return (
                      <li key={sub.key}>
                        <a
                          href="#"
                          onClick={(e) => handleSelectDispatchCategory(sub.key as any, e)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.45rem 0.65rem',
                            borderRadius: '8px',
                            fontSize: '0.83rem',
                            fontWeight: isSubActive ? 700 : 500,
                            color: isSubActive ? '#0284c7' : '#64748b',
                            background: isSubActive ? '#e0f2fe' : 'transparent',
                            textDecoration: 'none',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <i className={`fa-solid ${sub.icon}`} style={{ fontSize: '0.78rem', color: isSubActive ? '#0284c7' : '#94a3b8', width: '14px', textAlign: 'center' }}></i>
                            <span>{sub.label}</span>
                          </div>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: '10px',
                              background: isSubActive ? '#0284c7' : '#f1f5f9',
                              color: isSubActive ? '#ffffff' : '#64748b',
                            }}
                          >
                            {sub.count}
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Submenu: COLLAPSED SIDEBAR FLYOUT POPOVER (MATCHING REFERENCE IMAGE) */}
              {isAdminSidebarCollapsed && isDispatchFlyoutOpen && (
                <div
                  style={{
                    position: 'absolute',
                    left: 'calc(100% + 10px)',
                    top: '-4px',
                    background: '#0b1437',
                    borderRadius: '14px',
                    padding: '0.8rem 0.6rem',
                    width: '215px',
                    boxShadow: '0 16px 36px rgba(0, 0, 0, 0.4), 0 4px 8px rgba(0, 0, 0, 0.25)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    zIndex: 9999,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                  onMouseEnter={() => setIsDispatchFlyoutOpen(true)}
                  onMouseLeave={() => setIsDispatchFlyoutOpen(false)}
                >
                  {/* Flyout Header */}
                  <div
                    style={{
                      padding: '0.35rem 0.65rem 0.6rem',
                      fontSize: '0.88rem',
                      fontWeight: 800,
                      color: '#ffffff',
                      borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <i className="fa-solid fa-truck-fast" style={{ color: '#38bdf8' }}></i>
                    <span>Dispatch & Schedule</span>
                  </div>

                  {/* Submenu items */}
                  {[
                    { key: 'INSTALLATION', label: 'Installation', icon: 'fa-screwdriver-wrench', count: countDispatchCategoryInstall },
                    { key: 'CLEANING', label: 'Cleaning', icon: 'fa-spray-can-sparkles', count: countDispatchCategoryCleaning },
                    { key: 'REPAIR', label: 'Repair', icon: 'fa-wrench', count: countDispatchCategoryRepair },
                  ].map((sub) => {
                    const isSubActive = activeTab === 'tab-dispatch' && dispatchCategoryFilter === sub.key;
                    return (
                      <a
                        key={sub.key}
                        href="#"
                        onClick={(e) => handleSelectDispatchCategory(sub.key as any, e)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.55rem 0.7rem',
                          borderRadius: '8px',
                          fontSize: '0.83rem',
                          fontWeight: isSubActive ? 700 : 500,
                          color: isSubActive ? '#38bdf8' : '#e2e8f0',
                          background: isSubActive ? 'rgba(56, 189, 248, 0.18)' : 'transparent',
                          textDecoration: 'none',
                          transition: 'all 0.15s ease',
                        }}
                        onMouseEnter={(e) => {
                          if (!isSubActive) {
                            e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
                            e.currentTarget.style.color = '#ffffff';
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!isSubActive) {
                            e.currentTarget.style.background = 'transparent';
                            e.currentTarget.style.color = '#e2e8f0';
                          }
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <i className={`fa-solid ${sub.icon}`} style={{ fontSize: '0.8rem', color: isSubActive ? '#38bdf8' : '#94a3b8', width: '14px', textAlign: 'center' }}></i>
                          <span>{sub.label}</span>
                        </div>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: '10px',
                            background: isSubActive ? '#0284c7' : 'rgba(255, 255, 255, 0.14)',
                            color: '#ffffff',
                          }}
                        >
                          {sub.count}
                        </span>
                      </a>
                    );
                  })}
                </div>
              )}
            </li>

            <li>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setActiveTab('tab-maintenance'); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: activeTab === 'tab-maintenance' ? '#0284c7' : '#475569',
                  background: activeTab === 'tab-maintenance' ? '#e0f2fe' : 'transparent',
                }}
              >
                <i className="fa-solid fa-calendar-check" style={{ width: '20px', textAlign: 'center', color: '#0284c7' }}></i>
                {!isAdminSidebarCollapsed && <span>Maintenance Schedule</span>}
              </a>
            </li>

            <li>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setActiveTab('tab-users'); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: activeTab === 'tab-users' ? '#0284c7' : '#475569',
                  background: activeTab === 'tab-users' ? '#e0f2fe' : 'transparent',
                }}
              >
                <i className="fa-solid fa-users-gear" style={{ width: '20px', textAlign: 'center', color: '#0284c7' }}></i>
                {!isAdminSidebarCollapsed && <span>User Directory</span>}
              </a>
            </li>

            <li>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setActiveTab('tab-audit-logs'); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: activeTab === 'tab-audit-logs' ? '#0284c7' : '#475569',
                  background: activeTab === 'tab-audit-logs' ? '#e0f2fe' : 'transparent',
                }}
              >
                <i className="fa-solid fa-clock-rotate-left" style={{ width: '20px', textAlign: 'center', color: '#0284c7' }}></i>
                {!isAdminSidebarCollapsed && <span>Audit Logs</span>}
              </a>
            </li>

            <li>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setActiveTab('tab-complaints'); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontSize: '0.92rem',
                  fontWeight: 600,
                  color: activeTab === 'tab-complaints' ? '#0284c7' : '#475569',
                  background: activeTab === 'tab-complaints' ? '#e0f2fe' : 'transparent',
                }}
              >
                <i className="fa-solid fa-circle-exclamation" style={{ width: '20px', textAlign: 'center', color: '#f59e0b' }}></i>
                {!isAdminSidebarCollapsed && <span>Complaints</span>}
              </a>
            </li>
          </ul>
        </aside>

        {/* Main Workspace */}
        <main style={{ flex: 1, padding: '2rem 3%', overflowY: 'auto' }}>
          {searchQuery.trim() && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.65rem 1.2rem',
                background: '#f0f9ff',
                border: '1px solid #bae6fd',
                borderRadius: '12px',
                marginBottom: '1.5rem',
                fontSize: '0.88rem',
                color: '#0369a1',
                boxShadow: '0 1px 3px rgba(2, 132, 199, 0.08)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-magnifying-glass" style={{ color: '#0284c7' }}></i>
                <span>
                  Filtering {
                    activeTab === 'tab-inventory' ? 'Inventory' :
                      activeTab === 'tab-pos' ? 'POS Catalog' :
                        activeTab === 'tab-installations' ? (orderServiceFilter === 'ORDERS' ? 'Orders & Cart Holds' : 'Services') :
                          activeTab === 'tab-installments' ? 'Installment Applications' :
                            activeTab === 'tab-installment-monitoring' ? 'Installment Remaining Balances' :
                              activeTab === 'tab-installment-proofs' ? 'Installment Proofs' :
                              activeTab === 'tab-dispatch' ? 'Dispatches' :
                                activeTab === 'tab-maintenance' ? 'Maintenance Schedules' :
                                  activeTab === 'tab-users' ? 'Users' :
                                    activeTab === 'tab-reports' ? (reportsSubTab === 'invoices' ? 'Invoices' : 'Sales Reports') :
                                      activeTab === 'tab-audit-logs' ? 'Audit Logs' : 'Items'
                  } by: <strong>&ldquo;{searchQuery}&rdquo;</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setDispatchCurrentPage(1);
                  setOrdersPage(1);
                  setCartHoldsPage(1);
                  setServicesPage(1);
                  setInstallmentsPage(1);
                  setInstallmentMonitoringPage(1);
                  setMaintenancePage(1);
                  setInvoicesPage(1);
                }}
                style={{
                  background: '#e0f2fe',
                  border: '1px solid #bae6fd',
                  borderRadius: '6px',
                  color: '#0284c7',
                  cursor: 'pointer',
                  padding: '4px 10px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <i className="fa-solid fa-xmark"></i> Clear Search
              </button>
            </div>
          )}

          {/* TAB 1: UNIFIED INVENTORY */}
          {activeTab === 'tab-inventory' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#0f172a', fontWeight: 800 }}>
                    Unified Inventory
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    Manage both Air Conditioners and Spare Parts in one unified inventory with horsepower specs and auto-storefront publishing.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    onClick={handleDownloadInventoryPdf}
                    style={{
                      padding: '0.65rem 1.1rem',
                      background: '#ffffff',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: '10px',
                      color: '#334155',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <i className="fa-solid fa-file-pdf" style={{ color: '#ef4444' }}></i> Download Inventory PDF
                  </button>

                  <button
                    onClick={() => handleDownloadSalesPdf()}
                    style={{
                      padding: '0.65rem 1.1rem',
                      background: '#ffffff',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: '10px',
                      color: '#052e80',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <i className="fa-solid fa-file-pdf" style={{ color: '#ef4444' }}></i> Download Sales PDF
                  </button>

                  <button
                    onClick={() => setIsBrandsModalOpen(true)}
                    style={{
                      padding: '0.65rem 1.1rem',
                      background: '#ffffff',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: '10px',
                      color: '#052e80',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <i className="fa-solid fa-tags" style={{ color: '#0284c7' }}></i> Manage Brands
                  </button>

                  <button
                    onClick={() => {
                      setNewProductImages([]);
                      setNewProductSku('');
                      setIsAddProductModalOpen(true);
                    }}
                    style={{
                      padding: '0.65rem 1.25rem',
                      background: 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                      border: 'none',
                      borderRadius: '10px',
                      color: 'white',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 10px rgba(2, 132, 199, 0.3)',
                    }}
                  >
                    <i className="fa-solid fa-plus"></i> Add Product
                  </button>
                </div>
              </div>

              {/* Filters Toolbar */}
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '1rem 1.25rem', marginBottom: '1.5rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem', justifyContent: 'space-between' }}>
                {/* Filter buttons: All, AC, Spare parts */}
                <div style={{ display: 'flex', gap: '6px' }}>
                  {(['All', 'AC', 'Parts'] as const).map((type) => (
                    <button
                      key={type}
                      onClick={() => setInvFilterType(type)}
                      style={{
                        padding: '0.45rem 1rem',
                        borderRadius: '8px',
                        border: '1px solid',
                        borderColor: invFilterType === type ? '#0284c7' : '#cbd5e1',
                        background: invFilterType === type ? '#0284c7' : '#ffffff',
                        color: invFilterType === type ? 'white' : '#475569',
                        fontWeight: 600,
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                      }}
                    >
                      {type === 'All' ? 'All Items' : type === 'AC' ? 'Air Conditioners' : 'Spare Parts'}
                    </button>
                  ))}
                </div>

                {/* Dropdown Filters: Model, Category, Status */}
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <select
                    value={invModelFilter}
                    onChange={(e) => setInvModelFilter(e.target.value)}
                    style={{ padding: '0.45rem 0.8rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', color: '#334155' }}
                  >
                    <option value="All">All Models</option>
                    {uniqueModels.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>

                  <select
                    value={invCategoryFilter}
                    onChange={(e) => setInvCategoryFilter(e.target.value)}
                    style={{ padding: '0.45rem 0.8rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', color: '#334155' }}
                  >
                    <option value="All">All Categories</option>
                    <option value="Window Type">Window Type</option>
                    <option value="Split Type Inverter">Split Type</option>
                    <option value="Floor Standing">Floor Standing</option>
                    <option value="Spare Parts">Spare Parts</option>
                  </select>

                  <select
                    value={invStatusFilter}
                    onChange={(e) => setInvStatusFilter(e.target.value)}
                    style={{ padding: '0.45rem 0.8rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', color: '#334155' }}
                  >
                    <option value="All">All Status</option>
                    <option value="In Stock">In Stock</option>
                    <option value="Low Stock">Low Stock</option>
                    <option value="Out of Stock">Out of Stock</option>
                  </select>
                </div>
              </div>

              {/* Unified Inventory Table */}
              <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#1e293b' }}>
                      <th style={{ padding: '0.9rem 1rem', color: '#1e293b', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Image</th>
                      <th style={{ padding: '0.9rem 1rem' }}>SKU</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Brand & Model</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Category</th>
                      <th style={{ padding: '0.9rem 1rem' }}>HP</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Price</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Stock & Status</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Date Added</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInventory.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                          No inventory items found matching your filters.
                        </td>
                      </tr>
                    ) : (
                      filteredInventory.map((item) => (
                        <tr
                          key={item.id}
                          onClick={() => { setViewingItem(item); setViewingImageIndex(0); }}
                          title="Click to view item details, discount & actions"
                          style={{ borderBottom: '1px solid #f1f5f9', transition: 'background 0.2s', cursor: 'pointer' }}
                        >
                          <td
                            onClick={() => { setViewingItem(item); setViewingImageIndex(0); }}
                            title="View Item Details & Discount"
                            style={{ padding: '0.8rem 1rem', cursor: 'pointer' }}
                          >
                            <img
                              src={item.image || (item.images && item.images[0]) || '/hero-bg.png'}
                              alt={item.model}
                              style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'contain', background: '#f1f5f9', border: '1px solid #e2e8f0' }}
                            />
                          </td>
                          <td
                            onClick={() => { setViewingItem(item); setViewingImageIndex(0); }}
                            title="View Item Details & Discount"
                            style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a', cursor: 'pointer' }}
                          >
                            {item.sku}
                          </td>
                          <td
                            onClick={() => { setViewingItem(item); setViewingImageIndex(0); }}
                            title="Click to view item details & discount"
                            style={{ padding: '0.8rem 1rem', cursor: 'pointer' }}
                          >
                            <span style={{ color: '#0284c7', fontWeight: 700 }}>{item.brand}</span>{' '}
                            <span style={{ color: '#0f172a', fontWeight: 600, textDecoration: 'underline', textDecorationColor: '#bae6fd', textUnderlineOffset: '3px' }}>{item.model}</span>
                          </td>
                          <td style={{ padding: '0.8rem 1rem', color: '#64748b' }}>{item.category}</td>
                          <td style={{ padding: '0.8rem 1rem', fontWeight: 600, color: '#0284c7' }}>
                            {item.horsepower || 'N/A'}
                          </td>
                          <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                            ₱{item.price.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '0.8rem 1rem' }}>
                            <span
                              style={{
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                background: item.stock > 5 ? '#dcfce7' : item.stock > 0 ? '#fef3c7' : '#fee2e2',
                                color: item.stock > 5 ? '#16a34a' : item.stock > 0 ? '#b45309' : '#dc2626',
                              }}
                            >
                              {item.stock} in stock
                            </span>
                          </td>
                          <td style={{ padding: '0.8rem 1rem', color: '#64748b', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                            {item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: POINT OF SALE (POS) */}
          {activeTab === 'tab-pos' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#0f172a', fontWeight: 800 }}>Point of Sale (POS)</h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    Process direct retail walk-in sales for storefront air conditioners and spare parts.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      placeholder="Filter POS catalog..."
                      value={posSearch}
                      onChange={(e) => setPosSearch(e.target.value)}
                      style={{
                        padding: '0.45rem 1.8rem 0.45rem 2rem',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.85rem',
                        outline: 'none',
                        width: '180px',
                      }}
                    />
                    <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '0.8rem', pointerEvents: 'none' }}></i>
                    {posSearch && (
                      <button
                        type="button"
                        onClick={() => setPosSearch('')}
                        style={{
                          position: 'absolute',
                          right: '0.5rem',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          color: '#94a3b8',
                          cursor: 'pointer',
                          padding: 0,
                          fontSize: '0.75rem',
                        }}
                      >
                        <i className="fa-solid fa-xmark"></i>
                      </button>
                    )}
                  </div>

                  {(['All', 'AC', 'Parts'] as const).map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setPosFilter(filter)}
                      style={{
                        padding: '0.45rem 1rem',
                        borderRadius: '8px',
                        border: '1px solid',
                        borderColor: posFilter === filter ? '#0284c7' : '#cbd5e1',
                        background: posFilter === filter ? '#0284c7' : '#ffffff',
                        color: posFilter === filter ? 'white' : '#475569',
                        fontWeight: 600,
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                      }}
                    >
                      {filter === 'All' ? 'All Products' : filter === 'AC' ? 'Air Conditioners' : 'Spare Parts'}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>
                {/* Left: Product Grid */}
                {(() => {
                  const posItems = inventory.filter((item) => {
                    const isSpare = (item.category || '').toLowerCase().includes('part');
                    if (posFilter === 'AC' && isSpare) return false;
                    if (posFilter === 'Parts' && !isSpare) return false;
                    const q = (posSearch.trim() || searchQuery.trim()).toLowerCase();
                    if (q) {
                      return (
                        (item.brand || '').toLowerCase().includes(q) ||
                        (item.model || '').toLowerCase().includes(q) ||
                        (item.sku || '').toLowerCase().includes(q) ||
                        (item.category || '').toLowerCase().includes(q) ||
                        (item.horsepower || '').toLowerCase().includes(q)
                      );
                    }
                    return true;
                  });

                  if (posItems.length === 0) {
                    return (
                      <div style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b', background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                        <i className="fa-solid fa-box-open" style={{ fontSize: '2rem', color: '#cbd5e1', display: 'block', marginBottom: '0.75rem' }}></i>
                        {searchQuery.trim() || posSearch.trim()
                          ? `No products found matching "${searchQuery.trim() || posSearch.trim()}".`
                          : 'No products available.'}
                      </div>
                    );
                  }

                  return (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
                      {posItems.map((item) => {
                        const isOutOfStock = item.stock <= 0;
                        return (
                          <div
                            key={item.id}
                            onClick={() => handleAddToPos(item)}
                            style={{
                              background: isOutOfStock ? '#f1f5f9' : '#ffffff',
                              border: '1px solid #e2e8f0',
                              borderRadius: '12px',
                              padding: '1rem',
                              cursor: isOutOfStock ? 'not-allowed' : 'pointer',
                              transition: 'all 0.2s',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
                              ...(isOutOfStock ? { filter: 'grayscale(100%)', opacity: 0.65 } : {}),
                            }}
                            onMouseEnter={(e) => {
                              if (isOutOfStock) return;
                              e.currentTarget.style.borderColor = '#0284c7';
                              e.currentTarget.style.transform = 'translateY(-2px)';
                            }}
                            onMouseLeave={(e) => {
                              if (isOutOfStock) return;
                              e.currentTarget.style.borderColor = '#e2e8f0';
                              e.currentTarget.style.transform = 'translateY(0)';
                            }}
                          >
                            <img
                              src={item.image || '/hero-bg.png'}
                              alt={item.model}
                              style={{ width: '100%', height: '110px', objectFit: 'contain', background: '#f8fafc', borderRadius: '8px', marginBottom: '0.5rem' }}
                            />
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0284c7', textTransform: 'uppercase' }}>{item.brand}</span>
                            <h4 style={{ margin: '2px 0 4px', fontSize: '0.92rem', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {item.model}
                            </h4>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.95rem' }}>
                                ₱{item.price.toLocaleString()}
                              </span>
                              <span style={{ fontSize: '0.72rem', fontWeight: isOutOfStock ? 700 : 500, color: isOutOfStock ? '#dc2626' : '#16a34a' }}>
                                {isOutOfStock ? 'Out of Stock' : `${item.stock} left`}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {/* Right: POS Order & Discount Cart */}
                <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem', display: 'flex', flexDirection: 'column', height: 'fit-content' }}>
                  <h3 style={{ margin: '0 0 1rem', fontSize: '1.2rem', color: '#0f172a', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem' }}>
                    <i className="fa-solid fa-cart-shopping" style={{ color: '#0284c7', marginRight: '6px' }}></i> Current Order
                  </h3>

                  <div style={{ minHeight: '180px', maxHeight: '300px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '1rem' }}>
                    {posCart.length === 0 ? (
                      <p style={{ color: '#94a3b8', textAlign: 'center', marginTop: '3rem' }}>Select products on the left to add to cart</p>
                    ) : (
                      posCart.map((item) => (
                        <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid #f1f5f9' }}>
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.88rem', color: '#0f172a' }}>{item.brand} {item.model}</div>
                            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>₱{item.price.toLocaleString()} × {item.cartQty}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontWeight: 700, color: '#0f172a' }}>₱{(item.price * item.cartQty).toLocaleString()}</span>
                            <button onClick={() => handleRemoveFromPos(item.id)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}>
                              <i className="fa-solid fa-xmark"></i>
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Discount button & Calculation */}
                  <div style={{ borderTop: '2px solid #e2e8f0', paddingTop: '1rem', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', color: '#64748b' }}>
                      <span>Subtotal:</span>
                      <span>₱{posSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.88rem' }}>
                      <button
                        type="button"
                        onClick={handleApplyDiscountPrompt}
                        style={{
                          background: '#fffbeb',
                          border: '1px solid #fde68a',
                          color: '#b45309',
                          borderRadius: '6px',
                          padding: '3px 8px',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <i className="fa-solid fa-tag"></i> {posDiscountType === 'none' ? '+ Add Discount' : 'Change Discount'}
                      </button>
                      <span style={{ color: '#dc2626', fontWeight: 600 }}>
                        {posDiscountAmount > 0 ? `- ₱${posDiscountAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '₱0.00'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', borderTop: '1px solid #e2e8f0', paddingTop: '6px' }}>
                      <span>Total:</span>
                      <span style={{ color: '#0284c7' }}>₱{posFinalTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      if (posCart.length === 0) return showAlert({ title: 'Empty', message: 'Cart is empty', type: 'warning' });
                      const invalidItem = posCart.find((cartItem) => {
                        const liveItem = inventory.find((inv) => inv.id === cartItem.id);
                        const available = liveItem ? liveItem.stock : cartItem.stock;
                        return available <= 0 || cartItem.cartQty > available;
                      });
                      if (invalidItem) {
                        return showAlert({
                          title: 'Insufficient Stock',
                          message: `${invalidItem.brand} ${invalidItem.model} does not have enough stock to proceed.`,
                          type: 'warning',
                        });
                      }
                      showAlert({ title: 'Receipt Generated', message: `Order of ₱${posFinalTotal.toLocaleString()} checked out successfully!` });
                      setPosCart([]);
                      setPosDiscountType('none');
                    }}
                    style={{
                      padding: '0.85rem',
                      borderRadius: '10px',
                      background: 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                      color: 'white',
                      fontWeight: 700,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: '0.95rem',
                    }}
                  >
                    Proceed Checkout & Receipt &rarr;
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: ORDER & SERVICES (WITH CUSTOMER ORDER & CUSTOMER SERVICES FILTERS) */}
          {activeTab === 'tab-installations' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#0f172a', fontWeight: 800 }}>Order & Services</h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    Manage cash-based store pick up orders and customer service dispatch schedules.
                  </p>
                </div>

                {/* Section Switcher: Customer Orders vs Customer Services (No 'All' button) */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setIsGcashSettingsOpen(true)}
                    style={{
                      background: '#eff6ff',
                      color: '#0369a1',
                      border: '1px solid #bae6fd',
                      borderRadius: '10px',
                      padding: '0.45rem 0.9rem',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-qrcode"></i>
                    GCash QR Settings
                  </button>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: '5px', marginRight: '4px' }}>
                    <i className="fa-solid fa-layer-group" style={{ color: '#0284c7' }}></i>
                    Section:
                  </span>
                  {[
                    { key: 'ORDERS', label: 'Customer Orders', icon: 'fa-cart-shopping', count: orders.length, color: '#0284c7' },
                    { key: 'SERVICES', label: 'Customer Services', icon: 'fa-screwdriver-wrench', count: maintenance.length, color: '#d97706' },
                  ].map((btn) => {
                    const isActive = orderServiceFilter === btn.key;
                    return (
                      <button
                        key={btn.key}
                        type="button"
                        onClick={() => setOrderServiceFilter(btn.key as any)}
                        style={{
                          padding: '7px 16px',
                          borderRadius: '20px',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          border: isActive ? `1.5px solid ${btn.color}` : '1px solid #cbd5e1',
                          background: isActive ? btn.color : '#ffffff',
                          color: isActive ? '#ffffff' : '#334155',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '7px',
                          transition: 'all 0.15s ease',
                          boxShadow: isActive ? `0 2px 8px ${btn.color}40` : 'none',
                        }}
                      >
                        {btn.icon && <i className={`fa-solid ${btn.icon}`} style={{ fontSize: '0.8rem' }}></i>}
                        <span>{btn.label}</span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            padding: '1px 7px',
                            borderRadius: '10px',
                            background: isActive ? 'rgba(255, 255, 255, 0.25)' : '#f1f5f9',
                            color: isActive ? '#ffffff' : btn.color || '#475569',
                            fontWeight: 800,
                          }}
                        >
                          {btn.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Customer Orders Section (Separated) */}
              {orderServiceFilter === 'ORDERS' && (
                <div>
                  {/* Sub-tabs: Store Pick Up Orders vs Active Cart Holds */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1.2rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => setCustomerOrderSubTab('PICKUP_ORDERS')}
                      style={{
                        padding: '7px 16px',
                        borderRadius: '10px',
                        fontSize: '0.85rem',
                        fontWeight: 700,
                        background: customerOrderSubTab === 'PICKUP_ORDERS' ? '#0284c7' : '#f8fafc',
                        color: customerOrderSubTab === 'PICKUP_ORDERS' ? '#ffffff' : '#475569',
                        border: customerOrderSubTab === 'PICKUP_ORDERS' ? '1px solid #0284c7' : '1px solid #e2e8f0',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '7px',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <i className="fa-solid fa-store" style={{ fontSize: '0.85rem' }}></i>
                      <span>Store Pick Up Orders</span>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          padding: '1px 7px',
                          borderRadius: '10px',
                          background: customerOrderSubTab === 'PICKUP_ORDERS' ? 'rgba(255,255,255,0.25)' : '#e2e8f0',
                          color: customerOrderSubTab === 'PICKUP_ORDERS' ? '#ffffff' : '#475569',
                          fontWeight: 800,
                        }}
                      >
                        {orders.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCustomerOrderSubTab('CART_HOLDS')}
                      style={{
                        padding: '7px 16px',
                        borderRadius: '10px',
                        fontSize: '0.85rem',
                        fontWeight: 700,
                        background: customerOrderSubTab === 'CART_HOLDS' ? '#d97706' : '#f8fafc',
                        color: customerOrderSubTab === 'CART_HOLDS' ? '#ffffff' : '#475569',
                        border: customerOrderSubTab === 'CART_HOLDS' ? '1px solid #d97706' : '1px solid #e2e8f0',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '7px',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <i className="fa-solid fa-clock" style={{ fontSize: '0.85rem' }}></i>
                      <span>Active Cart Holds (Stock Reduced)</span>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          padding: '1px 7px',
                          borderRadius: '10px',
                          background: customerOrderSubTab === 'CART_HOLDS' ? 'rgba(255,255,255,0.25)' : '#fee2e2',
                          color: customerOrderSubTab === 'CART_HOLDS' ? '#ffffff' : '#dc2626',
                          fontWeight: 800,
                        }}
                      >
                        {adminCartItems.length}
                      </span>
                    </button>
                  </div>

                  {/* Sub-tab 1: Store Pick Up Orders Table */}
                  {customerOrderSubTab === 'PICKUP_ORDERS' && (
                    <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                          <thead>
                            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#1e293b' }}>
                              <th style={{ padding: '0.9rem 1rem', color: '#1e293b', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Order #</th>
                              <th style={{ padding: '0.9rem 1rem' }}>Customer</th>
                              <th style={{ padding: '0.9rem 1rem' }}>AC Item & Type</th>
                              <th style={{ padding: '0.9rem 1rem' }}>HP</th>
                              <th style={{ padding: '0.9rem 1rem' }}>Price & Payment</th>
                              <th style={{ padding: '0.9rem 1rem' }}>Fulfillment</th>
                              <th style={{ padding: '0.9rem 1rem' }}>Status</th>
                              <th style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredOrders.length === 0 ? (
                              <tr>
                                <td colSpan={8} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                                  {searchQuery.trim()
                                    ? `No customer pick-up orders found matching "${searchQuery}".`
                                    : 'No customer pick-up orders found.'}
                                </td>
                              </tr>
                            ) : (
                              (() => {
                                const safeOrdersPage = Math.min(Math.max(1, ordersPage), Math.max(1, Math.ceil(filteredOrders.length / ITEMS_PER_PAGE_8)));
                                return filteredOrders
                                  .slice((safeOrdersPage - 1) * ITEMS_PER_PAGE_8, safeOrdersPage * ITEMS_PER_PAGE_8)
                                  .map((o) => (
                                    <tr key={o.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                      <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>{o.orderNo}</td>
                                      <td style={{ padding: '0.8rem 1rem' }}>
                                        <strong style={{ color: '#0f172a' }}>{o.name}</strong>
                                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{o.location?.split('| COORDS:')[0].trim()}</div>
                                      </td>
                                      <td style={{ padding: '0.8rem 1rem', color: '#0f172a' }}>{o.item}</td>
                                      <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0284c7' }}>{o.hp || '1.5 HP'}</td>
                                      <td style={{ padding: '0.8rem 1rem' }}>
                                        <div style={{ fontWeight: 700, color: '#0f172a' }}>₱{(o.price || 30000).toLocaleString()}</div>
                                        <span style={{ fontSize: '0.75rem', color: '#16a34a', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                          <i className="fa-solid fa-money-bill-wave"></i> Cash
                                        </span>
                                      </td>
                                      <td style={{ padding: '0.8rem 1rem' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                          <span style={{ background: '#f1f5f9', color: '#475569', padding: '2px 7px', borderRadius: '5px', fontSize: '0.72rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', width: 'fit-content' }}>
                                            <i className="fa-solid fa-store" style={{ color: '#0284c7' }}></i> Store Pick Up
                                          </span>
                                          {o.scheduledDate ? (
                                            <span style={{ fontSize: '0.78rem', color: '#0284c7', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                              <i className="fa-solid fa-calendar-day" style={{ fontSize: '0.7rem' }}></i> {o.scheduledDate}
                                            </span>
                                          ) : (
                                            <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                              <i className="fa-regular fa-clock" style={{ marginRight: '3px' }}></i> Not scheduled
                                            </span>
                                          )}
                                          {o.assignedTech ? (
                                            <span style={{ fontSize: '0.74rem', color: '#334155', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                              <i className="fa-solid fa-user-gear" style={{ fontSize: '0.68rem', color: '#64748b' }}></i> {o.assignedTech}
                                            </span>
                                          ) : (
                                            <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                              <i className="fa-regular fa-user" style={{ marginRight: '3px' }}></i> Unassigned
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td style={{ padding: '0.8rem 1rem' }}>
                                        <span
                                          style={{
                                            padding: '3px 8px',
                                            borderRadius: '6px',
                                            fontSize: '0.75rem',
                                            fontWeight: 700,
                                            background:
                                              o.status === 'Picked Up' || o.status === 'Completed'
                                                ? '#dcfce7'
                                                : o.status === 'Ready for Pick Up'
                                                  ? '#e0f2fe'
                                                  : o.status === 'Cancelled'
                                                    ? '#fee2e2'
                                                    : '#fef3c7',
                                            color:
                                              o.status === 'Picked Up' || o.status === 'Completed'
                                                ? '#16a34a'
                                                : o.status === 'Ready for Pick Up'
                                                  ? '#0284c7'
                                                  : o.status === 'Cancelled'
                                                    ? '#dc2626'
                                                    : '#b45309',
                                          }}
                                        >
                                          {o.status || 'Pending'}
                                        </span>
                                      </td>
                                      <td style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>
                                        <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                          {/* Eye icon to view description */}
                                          <button
                                            title="View Order Details"
                                            onClick={() => setSelectedOrderDetails(o)}
                                            style={{
                                              background: '#e0f2fe',
                                              color: '#0284c7',
                                              border: 'none',
                                              borderRadius: '6px',
                                              width: '32px',
                                              height: '32px',
                                              cursor: 'pointer',
                                            }}
                                          >
                                            <i className="fa-solid fa-eye"></i>
                                          </button>

                                          {/* Mark Ready for Pick Up */}
                                          {o.status !== 'Ready for Pick Up' && o.status !== 'Picked Up' && o.status !== 'Completed' && o.status !== 'Cancelled' && (
                                            <button
                                              onClick={() => handleOpenAcceptOrderModal(o)}
                                              style={{
                                                background: 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                                                color: 'white',
                                                border: 'none',
                                                borderRadius: '6px',
                                                padding: '5px 12px',
                                                fontSize: '0.8rem',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '5px',
                                              }}
                                            >
                                              <i className="fa-solid fa-box-archive" style={{ fontSize: '0.75rem' }}></i>
                                              Ready for Pick Up
                                            </button>
                                          )}

                                          {/* Mark as Picked Up & Reschedule */}
                                          {o.status === 'Ready for Pick Up' && (
                                            <>
                                              <button
                                                title="Reschedule Pick Up or Reassign Staff"
                                                onClick={() => handleOpenAcceptOrderModal(o)}
                                                style={{
                                                  background: '#f1f5f9',
                                                  color: '#0284c7',
                                                  border: '1px solid #cbd5e1',
                                                  borderRadius: '6px',
                                                  padding: '5px 9px',
                                                  fontSize: '0.78rem',
                                                  fontWeight: 700,
                                                  cursor: 'pointer',
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: '4px',
                                                }}
                                              >
                                                <i className="fa-solid fa-calendar-day" style={{ fontSize: '0.72rem' }}></i>
                                                Reschedule
                                              </button>
                                              <button
                                                onClick={() => handleMarkOrderPickedUp(o)}
                                                style={{
                                                  background: 'linear-gradient(135deg, #16a34a 0%, #22c55e 100%)',
                                                  color: 'white',
                                                  border: 'none',
                                                  borderRadius: '6px',
                                                  padding: '5px 12px',
                                                  fontSize: '0.8rem',
                                                  fontWeight: 700,
                                                  cursor: 'pointer',
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: '5px',
                                                }}
                                              >
                                                <i className="fa-solid fa-circle-check" style={{ fontSize: '0.75rem' }}></i>
                                                Mark as Picked Up
                                              </button>
                                            </>
                                          )}

                                          {(o.status === 'Picked Up' || o.status === 'Completed') && (
                                            <span style={{ fontSize: '0.8rem', color: '#16a34a', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                              <i className="fa-solid fa-circle-check"></i> Picked Up
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  ));
                              })()
                            )}
                          </tbody>
                        </table>
                      </div>
                      {renderTablePagination(ordersPage, filteredOrders.length, setOrdersPage, 8)}
                    </div>
                  )}

                  {/* Sub-tab 2: Active Cart Holds & 3-Day Notice Table */}
                  {customerOrderSubTab === 'CART_HOLDS' && (
                    <div>
                      {/* Explanatory Banner */}
                      <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '0.9rem 1.1rem', marginBottom: '1.2rem', fontSize: '0.85rem', color: '#92400e', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                        <i className="fa-solid fa-boxes-stacked" style={{ fontSize: '1.2rem', color: '#d97706', marginTop: '2px', flexShrink: 0 }}></i>
                        <div>
                          <strong>Live Cart Stock Holds:</strong> When customers add an AC unit to their shopping cart, the inventory stock is immediately reduced to reserve it.
                          A <strong>3-Day Notice</strong> SMS is automatically sent when a customer adds an item to their cart. Items not checked out within 3 days are automatically released, or you can click <strong>Release to Stock</strong> anytime.
                        </div>
                      </div>

                      <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                            <thead>
                              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#1e293b' }}>
                                <th style={{ padding: '0.9rem 1rem', color: '#1e293b', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Customer Info</th>
                                <th style={{ padding: '0.9rem 1rem' }}>AC Item Name</th>
                                <th style={{ padding: '0.9rem 1rem' }}>Unit Price</th>
                                <th style={{ padding: '0.9rem 1rem' }}>Qty (Stock Held)</th>
                                <th style={{ padding: '0.9rem 1rem' }}>Added to Cart</th>
                                <th style={{ padding: '0.9rem 1rem' }}>Notice Status</th>
                                <th style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredCartHolds.length === 0 ? (
                                <tr>
                                  <td colSpan={8} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                                    {searchQuery.trim()
                                      ? `No active cart holds found matching "${searchQuery}".`
                                      : 'No active cart holds recorded. All store stock is currently in the general inventory.'}
                                  </td>
                                </tr>
                              ) : (
                                (() => {
                                  const safeCartHoldsPage = Math.min(Math.max(1, cartHoldsPage), Math.max(1, Math.ceil(filteredCartHolds.length / ITEMS_PER_PAGE_8)));
                                  return filteredCartHolds
                                    .slice((safeCartHoldsPage - 1) * ITEMS_PER_PAGE_8, safeCartHoldsPage * ITEMS_PER_PAGE_8)
                                    .map((c) => {
                                      const customerName = c.user ? `${c.user.firstName} ${c.user.lastName}` : 'Guest Customer';
                                      const customerContact = c.user?.phone || c.user?.email || 'No contact provided';
                                      return (
                                        <tr key={c.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                          <td style={{ padding: '0.8rem 1rem' }}>
                                            <div style={{ fontWeight: 700, color: '#0f172a' }}>{customerName}</div>
                                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{customerContact}</div>
                                          </td>
                                          <td style={{ padding: '0.8rem 1rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                              {c.image && (
                                                <img
                                                  src={c.image}
                                                  alt={c.name}
                                                  style={{ width: '32px', height: '32px', borderRadius: '6px', objectFit: 'cover', border: '1px solid #e2e8f0' }}
                                                />
                                              )}
                                              <strong style={{ color: '#0284c7' }}>{c.name}</strong>
                                            </div>
                                          </td>
                                          <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                                            ₱{(c.price || 0).toLocaleString()}
                                          </td>
                                          <td style={{ padding: '0.8rem 1rem' }}>
                                            <span style={{ background: '#fee2e2', color: '#dc2626', padding: '3px 9px', borderRadius: '12px', fontSize: '0.78rem', fontWeight: 800 }}>
                                              -{c.quantity} from stack
                                            </span>
                                          </td>
                                          <td style={{ padding: '0.8rem 1rem', color: '#64748b', fontSize: '0.82rem' }}>
                                            {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : 'Recent'}
                                          </td>
                                          <td style={{ padding: '0.8rem 1rem' }}>
                                            {c.notice3Days ? (
                                              <div>
                                                <span style={{ background: '#fef3c7', color: '#b45309', padding: '3px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                  <i className="fa-solid fa-clock"></i> 3-Day Notice Sent
                                                </span>
                                                {c.notice3DaysAt && (
                                                  <div style={{ fontSize: '0.72rem', color: '#92400e', marginTop: '2px' }}>
                                                    {new Date(c.notice3DaysAt).toLocaleDateString()}
                                                  </div>
                                                )}
                                              </div>
                                            ) : (
                                              <span style={{ background: '#e0f2fe', color: '#0284c7', padding: '3px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700 }}>
                                                In Cart (Holding)
                                              </span>
                                            )}
                                          </td>
                                          <td style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>
                                            <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                              {/* Release to Stock Button */}
                                              <button
                                                onClick={() => handleReleaseCartToStock(c)}
                                                title="Return item to inventory stock and remove from customer cart"
                                                style={{
                                                  background: '#f1f5f9',
                                                  border: '1px solid #cbd5e1',
                                                  color: '#0f172a',
                                                  borderRadius: '6px',
                                                  padding: '5px 10px',
                                                  fontSize: '0.78rem',
                                                  fontWeight: 700,
                                                  cursor: 'pointer',
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: '5px',
                                                }}
                                              >
                                                <i className="fa-solid fa-arrow-rotate-left" style={{ color: '#16a34a' }}></i>
                                                Release to Stock
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      );
                                    });
                                })()
                              )}
                            </tbody>
                          </table>
                        </div>
                        {renderTablePagination(cartHoldsPage, filteredCartHolds.length, setCartHoldsPage, 8)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Customer Services Section (Separated) */}
              {orderServiceFilter === 'SERVICES' && (() => {
                const cleaningCount = maintenance.filter((m) => (m.serviceType || '').toLowerCase().includes('cleaning')).length;
                const repairCount = maintenance.filter((m) => (m.serviceType || '').toLowerCase().includes('repair') || (m.serviceType || '').toLowerCase().includes('diagnostic')).length;
                const reinstallCount = maintenance.filter((m) => (m.serviceType || '').toLowerCase().includes('install') || (m.serviceType || '').toLowerCase().includes('relocation')).length;

                const filteredServices = maintenance.filter((m) => {
                  if (serviceTypeFilter !== 'ALL') {
                    const st = (m.serviceType || '').toLowerCase();
                    if (serviceTypeFilter === 'CLEANING' && !st.includes('cleaning')) return false;
                    if (serviceTypeFilter === 'REPAIR' && !(st.includes('repair') || st.includes('diagnostic'))) return false;
                    if (serviceTypeFilter === 'REINSTALLATION' && !(st.includes('install') || st.includes('relocation'))) return false;
                  }
                  if (searchQuery.trim()) {
                    const q = searchQuery.toLowerCase().trim();
                    return (
                      (m.scheduleNo || '').toLowerCase().includes(q) ||
                      (m.name || '').toLowerCase().includes(q) ||
                      (m.phone || '').toLowerCase().includes(q) ||
                      (m.address || '').toLowerCase().includes(q) ||
                      (m.item || '').toLowerCase().includes(q) ||
                      (m.serviceType || '').toLowerCase().includes(q) ||
                      (m.technicianName || '').toLowerCase().includes(q) ||
                      (m.status || '').toLowerCase().includes(q) ||
                      (m.notes || '').toLowerCase().includes(q)
                    );
                  }
                  return true;
                });

                return (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem', flexWrap: 'wrap', gap: '0.8rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ background: '#fef3c7', color: '#d97706', width: '28px', height: '28px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.85rem' }}>
                          <i className="fa-solid fa-screwdriver-wrench"></i>
                        </span>
                        <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a', fontWeight: 800 }}>
                          Customer Services ({maintenance.length})
                        </h3>
                      </div>

                      {/* Service Type Sub-filters: Cleaning, Repair, Re-installation */}
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {[
                          { key: 'ALL', label: 'All Services', count: maintenance.length },
                          { key: 'CLEANING', label: 'Cleaning', count: cleaningCount, color: '#0284c7' },
                          { key: 'REPAIR', label: 'Repair', count: repairCount, color: '#dc2626' },
                          { key: 'REINSTALLATION', label: 'Re-installation', count: reinstallCount, color: '#7c3aed' },
                        ].map((sf) => {
                          const isActive = serviceTypeFilter === sf.key;
                          return (
                            <button
                              key={sf.key}
                              type="button"
                              onClick={() => {
                                setServiceTypeFilter(sf.key as any);
                                setServicesPage(1);
                              }}
                              style={{
                                padding: '4px 10px',
                                borderRadius: '16px',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                border: isActive ? '1px solid #d97706' : '1px solid #e2e8f0',
                                background: isActive ? '#fef3c7' : '#ffffff',
                                color: isActive ? '#b45309' : '#64748b',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                              }}
                            >
                              <span>{sf.label}</span>
                              <span style={{ fontSize: '0.7rem', padding: '1px 5px', borderRadius: '8px', background: isActive ? '#fde68a' : '#f1f5f9', color: isActive ? '#92400e' : '#475569', fontWeight: 800 }}>
                                {sf.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                          <thead>
                            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#1e293b' }}>
                              <th style={{ padding: '0.9rem 1rem', color: '#1e293b', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Service #</th>
                              <th style={{ padding: '0.9rem 1rem' }}>Customer</th>
                              <th style={{ padding: '0.9rem 1rem' }}>Service Type</th>
                              <th style={{ padding: '0.9rem 1rem' }}>AC Unit</th>
                              <th style={{ padding: '0.9rem 1rem' }}>Scheduled Date</th>
                              <th style={{ padding: '0.9rem 1rem' }}>Assigned Tech</th>
                              <th style={{ padding: '0.9rem 1rem' }}>Status</th>
                              <th style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredServices.length === 0 ? (
                              <tr>
                                <td colSpan={8} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                                  {searchQuery.trim()
                                    ? `No customer service requests found matching "${searchQuery}".`
                                    : 'No customer service requests found matching filter.'}
                                </td>
                              </tr>
                            ) : (
                              (() => {
                                const safeServicesPage = Math.min(Math.max(1, servicesPage), Math.max(1, Math.ceil(filteredServices.length / ITEMS_PER_PAGE_8)));
                                return filteredServices
                                  .slice((safeServicesPage - 1) * ITEMS_PER_PAGE_8, safeServicesPage * ITEMS_PER_PAGE_8)
                                  .map((m) => {
                                    const stLower = (m.serviceType || '').toLowerCase();
                                    const isCleaning = stLower.includes('cleaning');
                                    const isRepair = stLower.includes('repair') || stLower.includes('diagnostic');
                                    const isReinstall = stLower.includes('install') || stLower.includes('relocation');
                                    const badgeBg = isCleaning ? '#e0f2fe' : isRepair ? '#fee2e2' : isReinstall ? '#f3e8ff' : '#fef3c7';
                                    const badgeColor = isCleaning ? '#0284c7' : isRepair ? '#dc2626' : isReinstall ? '#7c3aed' : '#b45309';

                                    return (
                                      <tr key={m.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                        <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>{m.scheduleNo}</td>
                                        <td style={{ padding: '0.8rem 1rem' }}>
                                          <strong style={{ color: '#0f172a' }}>{m.name}</strong>
                                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{m.phone} • {m.address}</div>
                                        </td>
                                        <td style={{ padding: '0.8rem 1rem' }}>
                                          <span style={{ background: badgeBg, color: badgeColor, padding: '3px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700 }}>
                                            {m.serviceType}
                                          </span>
                                        </td>
                                        <td style={{ padding: '0.8rem 1rem', color: '#0284c7', fontWeight: 600 }}>{m.item}</td>
                                        <td style={{ padding: '0.8rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                                          {m.scheduledDate || 'Flexible'}
                                        </td>
                                        <td style={{ padding: '0.8rem 1rem', color: '#475569' }}>
                                          {m.technicianName ? (
                                            <span style={{ color: '#0284c7', fontWeight: 700 }}>
                                              <i className="fa-solid fa-user-gear" style={{ marginRight: '5px' }}></i>
                                              {m.technicianName}
                                            </span>
                                          ) : (
                                            <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Pending Assignment</span>
                                          )}
                                        </td>
                                        <td style={{ padding: '0.8rem 1rem' }}>
                                          <span
                                            style={{
                                              padding: '3px 8px',
                                              borderRadius: '6px',
                                              fontSize: '0.75rem',
                                              fontWeight: 700,
                                              background: m.status === 'COMPLETED' ? '#dcfce7' : m.status === 'IN_PROGRESS' ? '#e0f2fe' : '#fef3c7',
                                              color: m.status === 'COMPLETED' ? '#16a34a' : m.status === 'IN_PROGRESS' ? '#0284c7' : '#b45309',
                                            }}
                                          >
                                            {m.status}
                                          </span>
                                        </td>
                                        <td style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>
                                          <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                            {!(m.technicianName || m.technicianId) ? (
                                              <button
                                                onClick={() => openScheduleServiceModal(m)}
                                                style={{
                                                  background: 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                                                  color: 'white',
                                                  border: 'none',
                                                  borderRadius: '6px',
                                                  padding: '5px 12px',
                                                  fontSize: '0.8rem',
                                                  fontWeight: 700,
                                                  cursor: 'pointer',
                                                  boxShadow: '0 2px 4px rgba(2, 132, 199, 0.3)',
                                                  display: 'inline-flex',
                                                  alignItems: 'center',
                                                  gap: '5px',
                                                }}
                                              >
                                                <i className="fa-solid fa-calendar-check"></i>
                                                Assign & Schedule
                                              </button>
                                            ) : (
                                              <span style={{ fontSize: '0.8rem', color: '#16a34a', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                <i className="fa-solid fa-check"></i> Dispatched
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  });
                              })()
                            )}
                          </tbody>
                        </table>
                      </div>
                      {renderTablePagination(servicesPage, filteredServices.length, setServicesPage, 8)}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 4: INSTALLMENT APPROVALS (APPLICATIONS) */}
          {activeTab === 'tab-installments' && (
            <div>
              {/* Top Sub-Navigation Pills */}
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.85rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('tab-installments')}
                  style={{
                    padding: '0.55rem 1.15rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#052e80',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 2px 5px rgba(5, 46, 128, 0.2)',
                  }}
                >
                  <i className="fa-solid fa-file-invoice-dollar"></i>
                  Installment Approvals (Applications)
                  <span style={{
                    background: 'rgba(255,255,255,0.25)',
                    color: '#ffffff',
                    padding: '2px 7px',
                    borderRadius: '999px',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                  }}>
                    {installments.filter((i) => i.status === 'PENDING').length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('tab-installment-monitoring')}
                  style={{
                    padding: '0.55rem 1.15rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#334155',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <i className="fa-solid fa-hand-holding-dollar" style={{ color: '#0284c7' }}></i>
                  Installment Monitoring (Customer Remaining Balances)
                  <span style={{
                    background: '#e0f2fe',
                    color: '#0369a1',
                    padding: '2px 7px',
                    borderRadius: '999px',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                  }}>
                    {installments.filter((i) => i.status === 'CI_ACCEPTED' || i.status === 'COMPLETED').length}
                  </span>
                </button>

              </div>

              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#0f172a', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <i className="fa-solid fa-file-invoice-dollar" style={{ color: '#0284c7' }}></i>
                    Installment Approvals
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    <strong>Two-Step Approval:</strong> 1. Accept for Credit Investigation (CI) &rarr; 2. Assign Certified Technician &amp; Schedule Installation. Once accepted, customer accounts automatically move to <strong>Installment Monitoring</strong> to track remaining balances.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => {
                      fetch('/api/installments')
                        .then((r) => r.json())
                        .then((data) => {
                          if (Array.isArray(data)) setInstallments(data);
                          showAlert({ title: 'Refreshed', message: 'Installment applications updated.', type: 'info' });
                        })
                        .catch(console.error);
                    }}
                    style={{
                      background: '#f8fafc',
                      color: '#0f172a',
                      border: '1px solid #cbd5e1',
                      borderRadius: '10px',
                      padding: '0.55rem 0.95rem',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-arrows-rotate"></i> Refresh
                  </button>
                </div>
              </div>

              {/* Status Filter Tabs */}
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                {(['ALL', 'PENDING', 'CI_ACCEPTED', 'COMPLETED', 'REJECTED'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setInstallmentStatusFilter(st)}
                    style={{
                      padding: '0.4rem 0.85rem',
                      borderRadius: '8px',
                      border: 'none',
                      background: installmentStatusFilter === st ? '#0284c7' : '#f1f5f9',
                      color: installmentStatusFilter === st ? '#ffffff' : '#475569',
                      fontWeight: installmentStatusFilter === st ? 700 : 500,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                    }}
                  >
                    {st === 'ALL' ? 'All Applications' : st === 'CI_ACCEPTED' ? 'CI Accepted' : st}
                    <span style={{ marginLeft: '6px', opacity: 0.85, fontSize: '0.75rem' }}>
                      ({st === 'ALL' ? installments.length : installments.filter((i) => i.status === st).length})
                    </span>
                  </button>
                ))}
              </div>

              {/* Original Installment Approvals Table */}
              <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#1e293b' }}>
                      <th style={{ padding: '0.9rem 1rem', color: '#1e293b', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>App ID</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Customer Name</th>
                      <th style={{ padding: '0.9rem 1rem' }}>AC Item &amp; Term</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Employer &amp; Monthly Income</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Valid ID</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Status</th>
                      <th style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredInstallments.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                          {searchQuery.trim()
                            ? `No installment applications found matching "${searchQuery}".`
                            : 'No installment applications recorded.'}
                        </td>
                      </tr>
                    ) : (
                      (() => {
                        const safeInstallmentsPage = Math.min(Math.max(1, installmentsPage), Math.max(1, Math.ceil(filteredInstallments.length / ITEMS_PER_PAGE_8)));
                        return filteredInstallments
                          .slice((safeInstallmentsPage - 1) * ITEMS_PER_PAGE_8, safeInstallmentsPage * ITEMS_PER_PAGE_8)
                          .map((inst) => (
                            <tr key={inst.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>{inst.appId}</td>
                              <td style={{ padding: '0.8rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                                <div>{inst.name}</div>
                                {inst.user?.phone && (
                                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                    <i className="fa-solid fa-phone" style={{ fontSize: '0.7rem', marginRight: '4px', color: '#0284c7' }}></i>
                                    {inst.user.phone}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '0.8rem 1rem' }}>
                                <strong style={{ color: '#0284c7' }}>{inst.item}</strong>
                                <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{inst.term} Months Installment</div>
                              </td>
                              <td style={{ padding: '0.8rem 1rem' }}>
                                <div>{inst.employer}</div>
                                <span style={{ fontSize: '0.8rem', color: '#16a34a', fontWeight: 700 }}>₱{inst.income}/mo</span>
                              </td>
                              <td style={{ padding: '0.8rem 1rem', color: '#475569' }}>{inst.idType}</td>
                              <td style={{ padding: '0.8rem 1rem' }}>
                                <span
                                  style={{
                                    padding: '3px 8px',
                                    borderRadius: '6px',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    background:
                                      inst.status === 'COMPLETED' ? '#dcfce7' : inst.status === 'CI_ACCEPTED' ? '#e0f2fe' : inst.status === 'REJECTED' ? '#fee2e2' : '#fef3c7',
                                    color:
                                      inst.status === 'COMPLETED' ? '#16a34a' : inst.status === 'CI_ACCEPTED' ? '#0284c7' : inst.status === 'REJECTED' ? '#dc2626' : '#b45309',
                                  }}
                                >
                                  {inst.status === 'CI_ACCEPTED' ? 'CI Accepted' : inst.status}
                                </span>
                              </td>
                              <td style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>
                                <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                  {/* Step 1: PENDING applications can be Accepted for CI (or Rejected) */}
                                  {inst.status === 'PENDING' && (
                                    <>
                                      <button
                                        onClick={() => handleAcceptCI(inst)}
                                        style={{
                                          padding: '6px 14px',
                                          borderRadius: '6px',
                                          background: 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                                          color: 'white',
                                          border: 'none',
                                          fontWeight: 700,
                                          fontSize: '0.82rem',
                                          cursor: 'pointer',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '5px',
                                          boxShadow: '0 2px 4px rgba(2, 132, 199, 0.25)',
                                        }}
                                        title="Accept application for Credit Investigation"
                                      >
                                        <i className="fa-solid fa-user-check" style={{ fontSize: '0.75rem' }}></i>
                                        Accept for CI
                                      </button>
                                      <button
                                        onClick={() => handleRejectInstallment(inst)}
                                        style={{
                                          padding: '6px 12px',
                                          borderRadius: '6px',
                                          background: '#fee2e2',
                                          color: '#dc2626',
                                          border: '1px solid #fca5a5',
                                          fontWeight: 700,
                                          fontSize: '0.82rem',
                                          cursor: 'pointer',
                                        }}
                                        title="Reject application"
                                      >
                                        Reject
                                      </button>
                                    </>
                                  )}

                                  {/* Step 2: CI_ACCEPTED - Show Assign & Schedule only after CI Officer approves (ciVerified) */}
                                  {inst.status === 'CI_ACCEPTED' && (() => {
                                    const instMeta = parseInstallmentMeta(inst.issue);
                                    const isCiApproved = Boolean(instMeta.ciVerified);
                                    return (
                                      <>
                                        {isCiApproved ? (
                                          <button
                                            onClick={() => handleOpenScheduleInstallmentModal(inst)}
                                            style={{
                                              padding: '6px 14px',
                                              borderRadius: '6px',
                                              background: 'linear-gradient(135deg, #16a34a 0%, #22c55e 100%)',
                                              color: 'white',
                                              border: 'none',
                                              fontWeight: 700,
                                              fontSize: '0.82rem',
                                              cursor: 'pointer',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '6px',
                                              boxShadow: '0 2px 5px rgba(22, 163, 74, 0.25)',
                                            }}
                                            title="Assign technician and schedule installation"
                                          >
                                            <i className="fa-solid fa-calendar-check" style={{ fontSize: '0.75rem' }}></i>
                                            Assign &amp; Schedule
                                          </button>
                                        ) : (
                                          <span
                                            style={{
                                              padding: '6px 10px',
                                              borderRadius: '6px',
                                              background: '#fef3c7',
                                              color: '#92400e',
                                              border: '1px solid #fde68a',
                                              fontWeight: 700,
                                              fontSize: '0.78rem',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '5px',
                                            }}
                                            title="Waiting for CI Officer to verify and approve in Technician Portal"
                                          >
                                            <i className="fa-solid fa-hourglass-half" style={{ fontSize: '0.72rem' }}></i>
                                            Awaiting CI Approval
                                          </span>
                                        )}
                                        <button
                                          onClick={() => handleRejectInstallment(inst)}
                                          style={{
                                            padding: '6px 12px',
                                            borderRadius: '6px',
                                            background: '#fee2e2',
                                            color: '#dc2626',
                                            border: '1px solid #fca5a5',
                                            fontWeight: 700,
                                            fontSize: '0.82rem',
                                            cursor: 'pointer',
                                          }}
                                          title="Reject application"
                                        >
                                          Reject
                                        </button>
                                      </>
                                    );
                                  })()}

                                  {inst.status === 'COMPLETED' && (() => {
                                    const matchingDispatch = dispatch.find(
                                      (d) =>
                                        (d.notes && d.notes.includes(inst.appId)) ||
                                        (d.name?.toLowerCase() === inst.name?.toLowerCase() &&
                                          d.item?.toLowerCase() === inst.item?.toLowerCase() &&
                                          (d.type === 'New Installation' || d.type === 'Delivery'))
                                    );
                                    const isDeliveryCompleted = matchingDispatch ? matchingDispatch.status === 'Completed' : true;
                                    return (
                                      <div style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
                                        <span style={{ fontSize: '0.8rem', color: isDeliveryCompleted ? '#16a34a' : '#0284c7', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                          <i className={`fa-solid ${isDeliveryCompleted ? 'fa-circle-check' : 'fa-truck-fast'}`}></i>
                                          {isDeliveryCompleted ? 'Dispatched & Delivered' : 'Delivery Pending'}
                                        </span>
                                        {isDeliveryCompleted && (
                                          <button
                                            onClick={() => {
                                              setActiveTab('tab-installment-monitoring');
                                              handleOpenInstallmentMonitor(inst);
                                            }}
                                            style={{
                                              padding: '4px 10px',
                                              borderRadius: '6px',
                                              background: '#f0fdf4',
                                              color: '#166534',
                                              border: '1px solid #bbf7d0',
                                              fontWeight: 700,
                                              fontSize: '0.78rem',
                                              cursor: 'pointer',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '4px',
                                            }}
                                          >
                                            <i className="fa-solid fa-chart-pie"></i> Monitor Balance
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })()}

                                  {inst.status === 'REJECTED' && (
                                    <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic' }}>
                                      Application Rejected
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                      })()
                    )}
                  </tbody>
                </table>
              </div>
              {renderTablePagination(installmentsPage, filteredInstallments.length, setInstallmentsPage, 8)}
            </div>
          )}

          {/* TAB 4B: INSTALLMENT MONITORING — CUSTOMER REMAINING BALANCES */}
          {/* This is where customer accounts go AFTER Admin/CI accepts their application for installment AC */}
          {activeTab === 'tab-installment-monitoring' && (
            <div>
              {/* Top Sub-Navigation Pills */}
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.85rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('tab-installments')}
                  style={{
                    padding: '0.55rem 1.15rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#334155',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <i className="fa-solid fa-file-invoice-dollar" style={{ color: '#0284c7' }}></i>
                  Installment Approvals (Applications)
                  <span style={{
                    background: '#e0f2fe',
                    color: '#0369a1',
                    padding: '2px 7px',
                    borderRadius: '999px',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                  }}>
                    {installments.filter((i) => i.status === 'PENDING').length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('tab-installment-monitoring')}
                  style={{
                    padding: '0.55rem 1.15rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#052e80',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 2px 5px rgba(5, 46, 128, 0.2)',
                  }}
                >
                  <i className="fa-solid fa-hand-holding-dollar"></i>
                  Installment Monitoring (Customer Remaining Balances)
                  <span style={{
                    background: 'rgba(255,255,255,0.25)',
                    color: '#ffffff',
                    padding: '2px 7px',
                    borderRadius: '999px',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                  }}>
                    {installments.filter((i) => i.status === 'CI_ACCEPTED' || i.status === 'COMPLETED').length}
                  </span>
                </button>
              </div>

              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#0f172a', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <i className="fa-solid fa-hand-holding-dollar" style={{ color: '#0284c7' }}></i>
                    Installment Monitoring &amp; Customer Remaining Balances
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    <strong>Active Customer Accounts:</strong> Monitor all remaining balances of customers for AC installments after their application has been accepted/approved by Admin/CI. Track monthly collections, remaining amortization, and payment histories.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    onClick={() => {
                      fetch('/api/installments')
                        .then((r) => r.json())
                        .then((data) => {
                          if (Array.isArray(data)) setInstallments(data);
                          showAlert({ title: 'Refreshed', message: 'Installment accounts and balances updated.', type: 'info' });
                        })
                        .catch(console.error);
                    }}
                    style={{
                      background: '#f8fafc',
                      color: '#0f172a',
                      border: '1px solid #cbd5e1',
                      borderRadius: '10px',
                      padding: '0.55rem 0.95rem',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-arrows-rotate"></i> Refresh
                  </button>
                </div>
              </div>

              {/* 4 Outstanding Metric Cards: Monitoring Overview */}
              {(() => {
                const acceptedAccounts = installments.filter((i) => i.status === 'CI_ACCEPTED' || i.status === 'COMPLETED');
                const totalFinanced = acceptedAccounts.reduce((sum, i) => sum + getInstallmentFinancials(i).totalFinancedWithInterest, 0);
                const totalCollected = acceptedAccounts.reduce((sum, i) => {
                  const f = getInstallmentFinancials(i);
                  return sum + f.downpayment + f.totalPaidAmortization;
                }, 0);
                const totalRemaining = acceptedAccounts.reduce((sum, i) => sum + getInstallmentFinancials(i).remainingBalance, 0);
                const totalMonthlyReceivable = acceptedAccounts
                  .filter((i) => !getInstallmentFinancials(i).isFullyPaid)
                  .reduce((sum, i) => sum + getInstallmentFinancials(i).monthlyAmortization, 0);

                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1.1rem', marginBottom: '1.75rem' }}>
                    {/* 1. Active Accounts */}
                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Active Accounts</span>
                          <h3 style={{ margin: '4px 0 0', fontSize: '1.8rem', fontWeight: 900, color: '#0f172a' }}>{acceptedAccounts.length}</h3>
                        </div>
                        <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7', fontSize: '1.2rem' }}>
                          <i className="fa-solid fa-users"></i>
                        </div>
                      </div>
                      <div style={{ marginTop: '8px', fontSize: '0.74rem', color: '#64748b' }}>Accepted / Approved AC installment plans</div>
                    </div>

                    {/* 2. Total Financed Portfolio */}
                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1.25rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Financed</span>
                          <h3 style={{ margin: '4px 0 0', fontSize: '1.8rem', fontWeight: 900, color: '#0f172a' }}>₱{totalFinanced.toLocaleString()}</h3>
                        </div>
                        <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', fontSize: '1.2rem' }}>
                          <i className="fa-solid fa-file-invoice"></i>
                        </div>
                      </div>
                      <div style={{ marginTop: '8px', fontSize: '0.74rem', color: '#64748b' }}>Total principal + interest financed</div>
                    </div>

                    {/* 3. Total Collected to Date */}
                    <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '16px', padding: '1.25rem', boxShadow: '0 2px 8px rgba(22, 163, 74, 0.05)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#15803d', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Collected</span>
                          <h3 style={{ margin: '4px 0 0', fontSize: '1.8rem', fontWeight: 900, color: '#166534' }}>₱{totalCollected.toLocaleString()}</h3>
                        </div>
                        <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a', fontSize: '1.2rem' }}>
                          <i className="fa-solid fa-circle-check"></i>
                        </div>
                      </div>
                      <div style={{ marginTop: '8px', fontSize: '0.74rem', color: '#15803d' }}>Downpayments + monthly amortizations paid</div>
                    </div>

                    {/* 4. TOTAL OUTSTANDING REMAINING BALANCE (PROMINENT HIGHLIGHT) */}
                    <div style={{ background: 'linear-gradient(135deg, #052e80 0%, #0369a1 100%)', color: '#ffffff', borderRadius: '16px', padding: '1.25rem', boxShadow: '0 4px 14px rgba(5, 46, 128, 0.25)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: '#bae6fd', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Remaining Balance</span>
                          <h3 style={{ margin: '4px 0 0', fontSize: '1.8rem', fontWeight: 900, color: '#ffffff' }}>₱{totalRemaining.toLocaleString()}</h3>
                        </div>
                        <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff', fontSize: '1.2rem' }}>
                          <i className="fa-solid fa-scale-unbalanced"></i>
                        </div>
                      </div>
                      <div style={{ marginTop: '8px', fontSize: '0.74rem', color: '#bae6fd' }}>
                        ₱{totalMonthlyReceivable.toLocaleString()}/mo expected monthly collection
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Filtering Toolbar for Monitoring */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
                {/* Term Filters */}
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', marginRight: '4px' }}>Term:</span>
                  {(['ALL', '6', '12', '24'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setInstallmentMonitoringTermFilter(t)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        background: installmentMonitoringTermFilter === t ? '#052e80' : '#f1f5f9',
                        color: installmentMonitoringTermFilter === t ? '#ffffff' : '#475569',
                        fontWeight: installmentMonitoringTermFilter === t ? 700 : 500,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                      }}
                    >
                      {t === 'ALL' ? 'All Terms' : `${t} Months`}
                    </button>
                  ))}
                </div>

                {/* Balance Status Filters */}
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', marginRight: '4px' }}>Balance Status:</span>
                  {(['ALL', 'ACTIVE', 'PAID'] as const).map((b) => (
                    <button
                      key={b}
                      onClick={() => setInstallmentMonitoringBalanceFilter(b)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        background: installmentMonitoringBalanceFilter === b ? '#0284c7' : '#f1f5f9',
                        color: installmentMonitoringBalanceFilter === b ? '#ffffff' : '#475569',
                        fontWeight: installmentMonitoringBalanceFilter === b ? 700 : 500,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                      }}
                    >
                      {b === 'ALL' ? 'All Accounts' : b === 'ACTIVE' ? 'With Remaining Balance' : 'Fully Settled'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Installment Remaining Balance Monitoring Table */}
              <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#1e293b' }}>
                      <th style={{ padding: '0.9rem 1rem', color: '#1e293b', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>App ID &amp; Date</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Customer Profile</th>
                      <th style={{ padding: '0.9rem 1rem' }}>AC Unit Financed &amp; Term</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Contract &amp; Downpayment</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Monthly Rate</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Payments Progress</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Remaining Balance</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Status</th>
                      <th style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monitoredInstallments.length === 0 ? (
                      <tr>
                        <td colSpan={9} style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                          <i className="fa-solid fa-hand-holding-dollar" style={{ fontSize: '2.5rem', color: '#cbd5e1', marginBottom: '0.75rem', display: 'block' }}></i>
                          <strong>No accepted installment accounts found.</strong>
                          <p style={{ margin: '4px 0 0', fontSize: '0.84rem' }}>
                            Once you click &ldquo;Accept for CI&rdquo; on an installment application in Installment Approvals, the customer account will appear here to monitor their remaining balance.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      (() => {
                        const safeMonitoredPage = Math.min(Math.max(1, installmentMonitoringPage), Math.max(1, Math.ceil(monitoredInstallments.length / ITEMS_PER_PAGE_8)));
                        return monitoredInstallments
                          .slice((safeMonitoredPage - 1) * ITEMS_PER_PAGE_8, safeMonitoredPage * ITEMS_PER_PAGE_8)
                          .map((inst) => {
                            const fin = getInstallmentFinancials(inst);
                            const phone = inst.user?.phone || '0917-123-4567';

                            return (
                              <tr key={inst.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                {/* App ID & Date */}
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <div style={{ fontWeight: 800, color: '#052e80', fontSize: '0.9rem' }}>{inst.appId}</div>
                                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{inst.date || 'Recent'}</div>
                                </td>

                                {/* Customer Profile */}
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{inst.name}</div>
                                  <div style={{ fontSize: '0.76rem', color: '#475569' }}>
                                    <i className="fa-solid fa-phone" style={{ fontSize: '0.7rem', marginRight: '4px', color: '#0284c7' }}></i>
                                    {phone}
                                  </div>
                                  <div style={{ fontSize: '0.74rem', color: '#64748b', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    <i className="fa-solid fa-location-dot" style={{ fontSize: '0.7rem', marginRight: '4px', color: '#ef4444' }}></i>
                                    {inst.location || 'Metro Manila'}
                                  </div>
                                </td>

                                {/* AC Item & Term */}
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <strong style={{ color: '#0284c7' }}>{inst.item}</strong>
                                  <div style={{ marginTop: '2px' }}>
                                    <span style={{ fontSize: '0.75rem', background: '#f1f5f9', padding: '1px 7px', borderRadius: '4px', fontWeight: 700, color: '#334155' }}>
                                      {inst.term} Months Term
                                    </span>
                                  </div>
                                </td>

                                {/* Contract Price & Downpayment */}
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#1e293b' }}>
                                    ₱{fin.totalPrice.toLocaleString()}
                                  </div>
                                  <div style={{ fontSize: '0.74rem', color: '#16a34a', fontWeight: 700 }}>
                                    DP Paid: ₱{fin.downpayment.toLocaleString()}
                                  </div>
                                </td>

                                {/* Monthly Amortization */}
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#0f172a' }}>
                                    ₱{fin.monthlyAmortization.toLocaleString()}
                                  </div>
                                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>per month</span>
                                </td>

                                {/* Payments Progress */}
                                <td style={{ padding: '0.85rem 1rem', minWidth: '150px' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '3px' }}>
                                    <span>{fin.paidMonthsCount} of {fin.term} Mos Paid</span>
                                    <span style={{ color: fin.isFullyPaid ? '#16a34a' : '#0284c7' }}>{fin.progressPercent}%</span>
                                  </div>
                                  <div style={{ width: '100%', height: '7px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                                    <div
                                      style={{
                                        width: `${fin.progressPercent}%`,
                                        height: '100%',
                                        background: fin.isFullyPaid ? '#16a34a' : 'linear-gradient(90deg, #0284c7, #2563eb)',
                                        borderRadius: '999px',
                                        transition: 'width 0.3s ease',
                                      }}
                                    />
                                  </div>
                                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                                    Collected: ₱{fin.totalPaidAmortization.toLocaleString()}
                                  </div>
                                </td>

                                {/* REMAINING BALANCE (PROMINENT DISPLAY) */}
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  <div
                                    style={{
                                      background: fin.isFullyPaid ? '#dcfce7' : '#eff6ff',
                                      border: fin.isFullyPaid ? '1.5px solid #86efac' : '1.5px solid #bfdbfe',
                                      borderRadius: '10px',
                                      padding: '6px 10px',
                                      display: 'inline-block',
                                      minWidth: '135px',
                                      boxShadow: fin.isFullyPaid ? '0 1px 3px rgba(22, 163, 74, 0.1)' : '0 1px 3px rgba(2, 132, 199, 0.1)',
                                    }}
                                  >
                                    <div style={{ fontSize: '0.68rem', color: fin.isFullyPaid ? '#15803d' : '#1e40af', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                      Remaining Balance
                                    </div>
                                    <div style={{ fontSize: '1.05rem', fontWeight: 900, color: fin.isFullyPaid ? '#166534' : '#1d4ed8', marginTop: '1px' }}>
                                      ₱{fin.remainingBalance.toLocaleString()}
                                    </div>
                                    <div style={{ fontSize: '0.7rem', color: fin.isFullyPaid ? '#15803d' : '#64748b' }}>
                                      {fin.isFullyPaid ? 'Fully Paid' : `${fin.term - fin.paidMonthsCount} mo(s) remaining`}
                                    </div>
                                  </div>
                                </td>

                                {/* Status */}
                                <td style={{ padding: '0.85rem 1rem' }}>
                                  {(() => {
                                    const instMeta = parseInstallmentMeta(inst.issue);
                                    const pendingRefs = Array.isArray(instMeta.payments)
                                      ? instMeta.payments.filter((p: any) => p.status === 'PENDING_VERIFICATION')
                                      : [];
                                    return (
                                      <div>
                                        <span
                                          style={{
                                            padding: '3px 8px',
                                            borderRadius: '6px',
                                            fontSize: '0.74rem',
                                            fontWeight: 700,
                                            background: fin.isFullyPaid ? '#dcfce7' : inst.status === 'COMPLETED' ? '#e0f2fe' : '#fef3c7',
                                            color: fin.isFullyPaid ? '#166534' : inst.status === 'COMPLETED' ? '#0369a1' : '#b45309',
                                          }}
                                        >
                                          {fin.isFullyPaid ? 'Fully Paid' : inst.status === 'COMPLETED' ? 'Active / Dispatched' : 'CI Accepted'}
                                        </span>
                                        {pendingRefs.length > 0 && (
                                          <div style={{ marginTop: '4px' }}>
                                            <span
                                              style={{
                                                background: '#fef3c7',
                                                color: '#b45309',
                                                border: '1px solid #fde68a',
                                                padding: '2px 7px',
                                                borderRadius: '999px',
                                                fontSize: '0.7rem',
                                                fontWeight: 800,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '3px',
                                              }}
                                            >
                                              <i className="fa-solid fa-bell"></i> {pendingRefs.length} Ref Pending
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })()}
                                </td>

                                {/* Actions */}
                                <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                                  <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                    {/* Record Payment Button */}
                                    {(() => {
                                      const instMeta = parseInstallmentMeta(inst.issue);
                                      const hasPendingRefs = Array.isArray(instMeta.payments) && instMeta.payments.some((p: any) => p.status === 'PENDING_VERIFICATION');
                                      return (
                                        <button
                                          onClick={() => {
                                            setInstallmentMonitoringTab('SCHEDULE');
                                            handleOpenInstallmentMonitor(inst);
                                          }}
                                          style={{
                                            padding: '6px 12px',
                                            borderRadius: '8px',
                                            background: hasPendingRefs ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' : fin.isFullyPaid ? '#f1f5f9' : '#052e80',
                                            color: fin.isFullyPaid && !hasPendingRefs ? '#64748b' : '#ffffff',
                                            border: 'none',
                                            fontWeight: 700,
                                            fontSize: '0.8rem',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '5px',
                                            boxShadow: hasPendingRefs ? '0 2px 6px rgba(2, 132, 199, 0.3)' : fin.isFullyPaid ? 'none' : '0 2px 4px rgba(5, 46, 128, 0.2)',
                                          }}
                                          title="Record customer amortization payment and view ledger"
                                        >
                                          <i className={`fa-solid ${hasPendingRefs ? 'fa-check-double' : 'fa-receipt'}`}></i>
                                          {hasPendingRefs ? 'Accept Payment' : fin.isFullyPaid ? 'View Ledger' : 'Record Payment'}
                                        </button>
                                      );
                                    })()}

                                    {!fin.isFullyPaid && (
                                      <button
                                        type="button"
                                        onClick={() => handleReturnInstallmentUnit(inst)}
                                        style={{
                                          padding: '6px 10px',
                                          borderRadius: '8px',
                                          background: '#fef2f2',
                                          color: '#dc2626',
                                          border: '1px solid #fecaca',
                                          fontWeight: 700,
                                          fontSize: '0.78rem',
                                          cursor: 'pointer',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px',
                                        }}
                                        title="Mark AC as returned/repossessed and restore to inventory"
                                      >
                                        <i className="fa-solid fa-rotate-left"></i> Return AC
                                      </button>
                                    )}

                                    {/* Send Reminder SMS */}
                                    <button
                                      onClick={() => {
                                        setInstallmentMonitoringTab('COMMUNICATION');
                                        handleOpenInstallmentMonitor(inst);
                                      }}
                                      style={{
                                        padding: '6px 9px',
                                        borderRadius: '8px',
                                        background: '#f8fafc',
                                        color: '#0284c7',
                                        border: '1px solid #cbd5e1',
                                        fontWeight: 700,
                                        fontSize: '0.8rem',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                      }}
                                      title="Send SMS balance reminder to customer"
                                    >
                                      <i className="fa-solid fa-paper-plane"></i>
                                      SMS
                                    </button>

                                    {/* Post Installation Proof Showcase */}
                                    <button
                                      onClick={() => handleOpenPostProofModal(inst)}
                                      style={{
                                        padding: '6px 9px',
                                        borderRadius: '8px',
                                        background: '#ecfdf5',
                                        color: '#059669',
                                        border: '1px solid #a7f3d0',
                                        fontWeight: 700,
                                        fontSize: '0.8rem',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                      }}
                                      title="Post completed installation proof showcase for customer feedback page"
                                    >
                                      <i className="fa-solid fa-camera"></i>
                                      Proof
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          });
                      })()
                    )}
                  </tbody>
                </table>
              </div>
              {renderTablePagination(installmentMonitoringPage, monitoredInstallments.length, setInstallmentMonitoringPage, 8)}
            </div>
          )}

          {/* TAB 4C: INSTALLMENT PROOFS SHOWCASE (PUBLIC PROOF GALLERY MANAGEMENT) */}
          {activeTab === 'tab-installment-proofs' && (
            <div>
              {/* Header */}
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.5rem',
                borderBottom: '1px solid #e2e8f0',
                paddingBottom: '1rem',
                flexWrap: 'wrap',
                gap: '1rem',
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#0f172a', fontWeight: 800 }}>
                      Installment Completion Proofs Showcase
                    </h2>
                    <span style={{
                      fontSize: '0.8rem',
                      fontWeight: 800,
                      color: '#0369a1',
                      background: '#e0f2fe',
                      padding: '3px 10px',
                      borderRadius: '999px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}>
                      <i className="fa-solid fa-shield-halved"></i>
                      Verified Work Gallery
                    </span>
                  </div>
                  <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.88rem' }}>
                    Document and publish official AC installment completions as live proof for potential clients on the Customer Feedback page.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <a
                    href="/feedback?tab=proofs"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      padding: '0.65rem 1.15rem',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#0284c7',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                    }}
                  >
                    <i className="fa-solid fa-arrow-up-right-from-square"></i>
                    View Public Showcase
                  </a>

                  <button
                    onClick={() => handleOpenPostProofModal()}
                    style={{
                      padding: '0.65rem 1.25rem',
                      borderRadius: '10px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                      color: '#ffffff',
                      fontSize: '0.88rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
                    }}
                  >
                    <i className="fa-solid fa-plus"></i>
                    Post New Proof
                  </button>
                </div>
              </div>

              {/* Stats Summary Row */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '1rem',
                marginBottom: '1.5rem',
              }}>
                <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.1rem 1.3rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Total Published Proofs
                  </div>
                  <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                    {installmentProofs.length}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#16a34a', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                    <i className="fa-solid fa-circle-check"></i> Live on storefront feedback
                  </div>
                </div>

                <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.1rem 1.3rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Split Inverters
                  </div>
                  <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0284c7', marginTop: '4px' }}>
                    {installmentProofs.filter((p) => (p.unitType || p.unit_type || '').toLowerCase().includes('split')).length}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    High-efficiency residential & commercial
                  </div>
                </div>

                <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.1rem 1.3rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Window Inverter / Standard
                  </div>
                  <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#f59e0b', marginTop: '4px' }}>
                    {installmentProofs.filter((p) => (p.unitType || p.unit_type || '').toLowerCase().includes('window')).length}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
                    Compact and budget installations
                  </div>
                </div>

                <div style={{ background: '#ffffff', borderRadius: '12px', padding: '1.1rem 1.3rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Quality Assurance
                  </div>
                  <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#10b981', marginTop: '4px' }}>
                    100%
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#16a34a', marginTop: '4px', fontWeight: 600 }}>
                    Vacuum test & flaring certified
                  </div>
                </div>
              </div>

              {/* Filters Bar */}
              <div style={{
                background: '#ffffff',
                borderRadius: '12px',
                padding: '0.9rem 1.2rem',
                border: '1px solid #e2e8f0',
                marginBottom: '1.5rem',
                display: 'flex',
                gap: '12px',
                alignItems: 'center',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
              }}>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', marginRight: '4px' }}>
                    Unit Type:
                  </span>
                  {(['ALL', 'Split', 'Window'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setProofFilterType(t)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '20px',
                        border: proofFilterType === t ? '1px solid #0284c7' : '1px solid #e2e8f0',
                        background: proofFilterType === t ? '#0284c7' : '#f8fafc',
                        color: proofFilterType === t ? '#ffffff' : '#475569',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {t === 'ALL' ? 'All Types' : `${t} Inverter`}
                    </button>
                  ))}
                </div>

                <div style={{ position: 'relative', minWidth: '260px' }}>
                  <i className="fa-solid fa-magnifying-glass" style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#94a3b8',
                    fontSize: '0.85rem',
                  }}></i>
                  <input
                    type="text"
                    value={proofSearchQuery}
                    onChange={(e) => setProofSearchQuery(e.target.value)}
                    placeholder="Search customer, model, technician, JO..."
                    style={{
                      width: '100%',
                      padding: '7px 12px 7px 34px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      outline: 'none',
                    }}
                  />
                  {proofSearchQuery && (
                    <button
                      onClick={() => setProofSearchQuery('')}
                      style={{
                        position: 'absolute',
                        right: '8px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: '#94a3b8',
                        cursor: 'pointer',
                        fontSize: '0.85rem',
                      }}
                    >
                      &times;
                    </button>
                  )}
                </div>
              </div>

              {/* Proofs Grid */}
              {(() => {
                const filtered = installmentProofs.filter((proof) => {
                  const type = proof.unitType || proof.unit_type || '';
                  if (proofFilterType !== 'ALL' && !type.toLowerCase().includes(proofFilterType.toLowerCase())) {
                    return false;
                  }
                  if (!proofSearchQuery.trim()) return true;
                  const q = proofSearchQuery.toLowerCase();
                  const cName = (proof.customerName || proof.customername || '').toLowerCase();
                  const loc = (proof.customerLocation || proof.customerlocation || '').toLowerCase();
                  const uMod = (proof.unitModel || proof.unitmodel || '').toLowerCase();
                  const tech = (proof.technicianName || proof.technicianname || '').toLowerCase();
                  const jo = (proof.jobOrderNo || proof.joborderno || '').toLowerCase();
                  return cName.includes(q) || loc.includes(q) || uMod.includes(q) || tech.includes(q) || jo.includes(q);
                });

                if (filtered.length === 0) {
                  return (
                    <div style={{
                      background: '#ffffff',
                      borderRadius: '16px',
                      padding: '3rem 2rem',
                      textAlign: 'center',
                      border: '1px dashed #cbd5e1',
                    }}>
                      <div style={{
                        width: '64px',
                        height: '64px',
                        background: '#e0f2fe',
                        color: '#0284c7',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 1rem',
                        fontSize: '1.5rem',
                      }}>
                        <i className="fa-solid fa-camera"></i>
                      </div>
                      <h3 style={{ margin: '0 0 6px 0', fontSize: '1.1rem', color: '#0f172a' }}>
                        No Installment Proofs Found
                      </h3>
                      <p style={{ margin: '0 0 1.25rem 0', color: '#64748b', fontSize: '0.88rem', maxWidth: '420px', marginLeft: 'auto', marginRight: 'auto' }}>
                        {proofSearchQuery || proofFilterType !== 'ALL'
                          ? 'No installment proofs match your current filters. Try resetting the search or filter.'
                          : 'You haven\'t posted any installment proofs yet. Click the button below to add your first completed job proof!'}
                      </p>
                      <button
                        onClick={() => handleOpenPostProofModal()}
                        style={{
                          padding: '0.65rem 1.4rem',
                          borderRadius: '10px',
                          border: 'none',
                          background: '#0284c7',
                          color: '#ffffff',
                          fontWeight: 700,
                          fontSize: '0.88rem',
                          cursor: 'pointer',
                        }}
                      >
                        <i className="fa-solid fa-plus" style={{ marginRight: '6px' }}></i>
                        Post Installment Proof
                      </button>
                    </div>
                  );
                }

                return (
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
                    gap: '1.25rem',
                  }}>
                    {filtered.map((proof: any) => {
                      const id = proof.id;
                      const cName = proof.customerName || proof.customername || 'FrostTech Client';
                      const cLoc = proof.customerLocation || proof.customerlocation || 'Philippines';
                      const uModel = proof.unitModel || proof.unitmodel || 'Inverter AC Unit';
                      const uType = proof.unitType || proof.unit_type || 'Split';
                      const hp = proof.horsepower || '1.5 HP';
                      const tech = proof.technicianName || proof.technicianname || 'Carlos Rivera';
                      const jo = proof.jobOrderNo || proof.joborderno || 'JO-0000';
                      const date = proof.installDate || proof.installdate || 'Recently Installed';
                      const installType = proof.installType || proof.installtype || 'Standard Installation';
                      const rating = proof.rating || 5;
                      const review = proof.review || '';
                      const photo = proof.photoUrl || proof.photourl || '/installed-ac/midea1.jpg';
                      const photo2 = proof.photoUrl2 || proof.photourl2 || (
                        photo.includes('midea1') ? '/installed-ac/midea2.jpg' :
                        photo.includes('midea2') ? '/installed-ac/midea1.jpg' :
                        photo.toLowerCase().includes('matrix1') ? '/installed-ac/matrix2.jpg' :
                        photo.toLowerCase().includes('matrix2') ? '/installed-ac/Matrix1.jpg' :
                        photo.includes('carrier.jpg') ? '/products/carrier1.jpg' :
                        photo.includes('carrier1') ? '/products/carrier.jpg' :
                        photo.includes('TCL1') ? '/products/TCL2.webp' :
                        photo.includes('TCL2') ? '/products/TCL1.webp' : photo
                      );
                      const checklist = Array.isArray(proof.checklist) ? proof.checklist : [
                        'Vacuum Pressure Tested (-30 inHg)',
                        'Flare Nuts Torqued to Spec',
                        'Condensate Gravity Drain Flow Verified',
                        'Dedicated Circuit Breaker Verified',
                      ];

                      return (
                        <div
                          key={id}
                          style={{
                            background: '#ffffff',
                            borderRadius: '14px',
                            border: '1px solid #e2e8f0',
                            overflow: 'hidden',
                            display: 'flex',
                            flexDirection: 'column',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                            transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                          }}
                        >
                          {/* Image Header - Paired Photos */}
                          <div style={{ position: 'relative', height: '170px', background: '#0f172a' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', height: '100%', gap: '2px' }}>
                              <div style={{ position: 'relative', height: '100%', overflow: 'hidden' }}>
                                <img
                                  src={photo}
                                  alt={`${uModel} 1`}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                                <span style={{ position: 'absolute', bottom: '6px', left: '6px', background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: '0.62rem', padding: '1px 5px', borderRadius: '3px', fontWeight: 700 }}>Photo 1</span>
                              </div>
                              <div style={{ position: 'relative', height: '100%', overflow: 'hidden' }}>
                                <img
                                  src={photo2}
                                  alt={`${uModel} 2`}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                                <span style={{ position: 'absolute', bottom: '6px', right: '6px', background: 'rgba(0,0,0,0.65)', color: '#fff', fontSize: '0.62rem', padding: '1px 5px', borderRadius: '3px', fontWeight: 700 }}>Photo 2</span>
                              </div>
                            </div>
                            <div style={{
                              position: 'absolute',
                              top: '10px',
                              left: '10px',
                              background: 'rgba(15, 23, 42, 0.8)',
                              backdropFilter: 'blur(4px)',
                              color: '#38bdf8',
                              padding: '3px 9px',
                              borderRadius: '6px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '5px',
                            }}>
                              <i className="fa-solid fa-hashtag"></i>
                              {jo}
                            </div>

                            <div style={{
                              position: 'absolute',
                              top: '10px',
                              right: '10px',
                              background: '#10b981',
                              color: '#ffffff',
                              padding: '3px 9px',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px',
                              boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
                            }}>
                              <i className="fa-solid fa-circle-check"></i>
                              VERIFIED
                            </div>

                            <div style={{
                              position: 'absolute',
                              bottom: '8px',
                              left: '10px',
                              right: '10px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              color: '#ffffff',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              textShadow: '0 1px 3px rgba(0,0,0,0.8)',
                            }}>
                              <span><i className="fa-solid fa-calendar-day" style={{ marginRight: '4px' }}></i>{date}</span>
                              <span style={{
                                background: 'rgba(255, 255, 255, 0.25)',
                                backdropFilter: 'blur(4px)',
                                padding: '2px 7px',
                                borderRadius: '4px',
                              }}>{uType} &bull; {hp}</span>
                            </div>
                          </div>

                          {/* Body */}
                          <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', flex: 1 }}>
                            {/* Unit Model & Scope */}
                            <div style={{ marginBottom: '8px' }}>
                              <h4 style={{ margin: '0 0 2px 0', fontSize: '1rem', color: '#0f172a', fontWeight: 700, lineHeight: 1.3 }}>
                                {uModel}
                              </h4>
                              <div style={{ fontSize: '0.78rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <i className="fa-solid fa-wrench" style={{ color: '#0284c7' }}></i>
                                {installType}
                              </div>
                            </div>

                            {/* Customer & Location */}
                            <div style={{
                              background: '#f8fafc',
                              borderRadius: '8px',
                              padding: '8px 10px',
                              marginBottom: '10px',
                              fontSize: '0.8rem',
                              border: '1px solid #f1f5f9',
                            }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div style={{ fontWeight: 700, color: '#1e293b' }}>
                                  <i className="fa-solid fa-user-check" style={{ color: '#10b981', marginRight: '6px' }}></i>
                                  {cName}
                                </div>
                                <div style={{ display: 'flex', color: '#f59e0b', fontSize: '0.75rem' }}>
                                  {[...Array(5)].map((_, i) => (
                                    <i key={i} className={`fa-solid fa-star ${i < rating ? '' : 'fa-star-half'}`}></i>
                                  ))}
                                </div>
                              </div>
                              <div style={{ color: '#64748b', fontSize: '0.74rem', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <i className="fa-solid fa-location-dot" style={{ color: '#ef4444' }}></i>
                                {cLoc}
                              </div>
                            </div>

                            {/* Technician attribution */}
                            <div style={{ fontSize: '0.78rem', color: '#334155', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <i className="fa-solid fa-id-badge" style={{ color: '#0284c7' }}></i>
                              <span>Lead Installer: <strong>{tech}</strong></span>
                            </div>

                            {/* Checklist Pills */}
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '12px' }}>
                              {checklist.slice(0, 3).map((item: string, idx: number) => (
                                <span
                                  key={idx}
                                  style={{
                                    fontSize: '0.7rem',
                                    background: '#ecfdf5',
                                    color: '#065f46',
                                    border: '1px solid #a7f3d0',
                                    borderRadius: '4px',
                                    padding: '2px 6px',
                                    fontWeight: 600,
                                  }}
                                >
                                  &bull; {item}
                                </span>
                              ))}
                              {checklist.length > 3 && (
                                <span style={{ fontSize: '0.7rem', color: '#94a3b8', padding: '2px 4px' }}>
                                  +{checklist.length - 3} more checks
                                </span>
                              )}
                            </div>

                            {/* Review excerpt */}
                            {review && (
                              <div style={{
                                fontSize: '0.78rem',
                                fontStyle: 'italic',
                                color: '#475569',
                                background: '#f8fafc',
                                borderLeft: '3px solid #0284c7',
                                padding: '6px 8px',
                                borderRadius: '0 6px 6px 0',
                                marginBottom: '12px',
                                lineHeight: 1.4,
                              }}>
                                &ldquo;{review}&rdquo;
                              </div>
                            )}

                            {/* Card Footer Actions */}
                            <div style={{
                              marginTop: 'auto',
                              paddingTop: '10px',
                              borderTop: '1px solid #f1f5f9',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}>
                              <a
                                href="/feedback?tab=proofs"
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{
                                  fontSize: '0.78rem',
                                  color: '#0284c7',
                                  fontWeight: 600,
                                  textDecoration: 'none',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                View Live <i className="fa-solid fa-external-link" style={{ fontSize: '0.7rem' }}></i>
                              </a>

                              <button
                                onClick={() => handleDeleteInstallmentProof(id)}
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #fecaca',
                                  background: '#fff1f2',
                                  color: '#e11d48',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                                title="Remove proof from showcase"
                              >
                                <i className="fa-solid fa-trash-can"></i>
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 5: DISPATCH & SCHEDULE (WITH CATEGORY & STATUS FILTERS & 10 PER PAGE PAGINATION) */}
          {activeTab === 'tab-dispatch' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#0f172a', fontWeight: 800 }}>Dispatch & Schedule Queue</h2>
                    <span
                      style={{
                        fontSize: '0.8rem',
                        fontWeight: 800,
                        padding: '3px 10px',
                        borderRadius: '20px',
                        background:
                          dispatchCategoryFilter === 'INSTALLATION'
                            ? '#e0f2fe'
                            : dispatchCategoryFilter === 'CLEANING'
                              ? '#ccfbf1'
                              : '#ffedd5',
                        color:
                          dispatchCategoryFilter === 'INSTALLATION'
                            ? '#0284c7'
                            : dispatchCategoryFilter === 'CLEANING'
                              ? '#0d9488'
                              : '#ea580c',
                        border:
                          dispatchCategoryFilter === 'INSTALLATION'
                            ? '1px solid #bae6fd'
                            : dispatchCategoryFilter === 'CLEANING'
                              ? '1px solid #99f6e4'
                              : '1px solid #fed7aa',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <i
                        className={`fa-solid ${dispatchCategoryFilter === 'INSTALLATION'
                            ? 'fa-screwdriver-wrench'
                            : dispatchCategoryFilter === 'CLEANING'
                              ? 'fa-spray-can-sparkles'
                              : 'fa-wrench'
                          }`}
                        style={{ fontSize: '0.75rem' }}
                      ></i>
                      {dispatchCategoryFilter === 'INSTALLATION'
                        ? 'Installation Queue'
                        : dispatchCategoryFilter === 'CLEANING'
                          ? 'Cleaning Queue'
                          : 'Repair Queue'}
                    </span>
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    {dispatchCategoryFilter === 'INSTALLATION' && 'Central table of all AC delivery and installation assignments.'}
                    {dispatchCategoryFilter === 'CLEANING' && 'Central table of all aircon cleaning and periodic maintenance schedules.'}
                    {dispatchCategoryFilter === 'REPAIR' && 'Central table of all technical diagnostic and repair dispatches.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsServicePricesModalOpen(true)}
                  style={{
                    padding: '0.6rem 1.05rem',
                    borderRadius: '10px',
                    border: '1.5px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#052e80',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <i className="fa-solid fa-peso-sign" style={{ color: '#0284c7' }}></i> Manage Service Prices
                </button>
              </div>

              {/* Installation Sub-Filter Bar (New Installation vs Re-installation) */}
              {dispatchCategoryFilter === 'INSTALLATION' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    marginBottom: '1rem',
                    padding: '0.75rem 1rem',
                    background: '#f0f9ff',
                    borderRadius: '12px',
                    border: '1px solid #bae6fd',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0369a1', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-filter"></i> Installation Filter:
                    </span>
                    {[
                      { key: 'ALL', label: 'All Installation', count: countInstallAll },
                      { key: 'NEW', label: 'New Installation', count: countInstallNew, icon: 'fa-plus-circle' },
                      { key: 'REINSTALL', label: 'Re-installation', count: countInstallReinstall, icon: 'fa-arrows-rotate' },
                    ].map((sub) => {
                      const isActive = dispatchInstallationSubFilter === sub.key;
                      return (
                        <button
                          key={sub.key}
                          type="button"
                          onClick={() => {
                            setDispatchInstallationSubFilter(sub.key as any);
                            setDispatchCurrentPage(1);
                          }}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '20px',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            border: isActive ? '1px solid #0284c7' : '1px solid #cbd5e1',
                            background: isActive ? '#0284c7' : '#ffffff',
                            color: isActive ? '#ffffff' : '#0369a1',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            transition: 'all 0.15s ease',
                            boxShadow: isActive ? '0 2px 6px rgba(2, 132, 199, 0.25)' : 'none',
                          }}
                        >
                          {sub.icon && <i className={`fa-solid ${sub.icon}`} style={{ fontSize: '0.75rem' }}></i>}
                          <span>{sub.label}</span>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              padding: '1px 7px',
                              borderRadius: '10px',
                              background: isActive ? 'rgba(255, 255, 255, 0.25)' : '#e0f2fe',
                              color: isActive ? '#ffffff' : '#0284c7',
                              fontWeight: 800,
                            }}
                          >
                            {sub.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#0369a1', fontWeight: 600 }}>
                    {countDispatchCategoryInstall} Total Installation{countDispatchCategoryInstall === 1 ? '' : 's'}
                  </div>
                </div>
              )}

              {/* Cleaning Sub-Filter Bar (Standard Cleaning vs Deep Cleaning) */}
              {dispatchCategoryFilter === 'CLEANING' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    marginBottom: '1rem',
                    padding: '0.75rem 1rem',
                    background: '#f0fdfa',
                    borderRadius: '12px',
                    border: '1px solid #99f6e4',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0f766e', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-filter"></i> Cleaning Filter:
                    </span>
                    {[
                      { key: 'ALL', label: 'All Cleaning', count: countCleaningAll },
                      { key: 'STANDARD', label: 'Standard Cleaning', count: countCleaningStandard, icon: 'fa-broom' },
                      { key: 'DEEP', label: 'Deep Cleaning', count: countCleaningDeep, icon: 'fa-wand-magic-sparkles' },
                    ].map((sub) => {
                      const isActive = dispatchCleaningSubFilter === sub.key;
                      return (
                        <button
                          key={sub.key}
                          type="button"
                          onClick={() => {
                            setDispatchCleaningSubFilter(sub.key as any);
                            setDispatchCurrentPage(1);
                          }}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '20px',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            border: isActive ? '1px solid #0d9488' : '1px solid #cbd5e1',
                            background: isActive ? '#0d9488' : '#ffffff',
                            color: isActive ? '#ffffff' : '#0f766e',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            transition: 'all 0.15s ease',
                            boxShadow: isActive ? '0 2px 6px rgba(13, 148, 136, 0.25)' : 'none',
                          }}
                        >
                          {sub.icon && <i className={`fa-solid ${sub.icon}`} style={{ fontSize: '0.75rem' }}></i>}
                          <span>{sub.label}</span>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              padding: '1px 7px',
                              borderRadius: '10px',
                              background: isActive ? 'rgba(255, 255, 255, 0.25)' : '#ccfbf1',
                              color: isActive ? '#ffffff' : '#0d9488',
                              fontWeight: 800,
                            }}
                          >
                            {sub.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#0f766e', fontWeight: 600 }}>
                    {countDispatchCategoryCleaning} Total Cleaning{countDispatchCategoryCleaning === 1 ? '' : 's'}
                  </div>
                </div>
              )}

              {/* Repair Sub-Filter Bar */}
              {dispatchCategoryFilter === 'REPAIR' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    marginBottom: '1rem',
                    padding: '0.75rem 1rem',
                    background: '#fff7ed',
                    borderRadius: '12px',
                    border: '1px solid #fed7aa',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#c2410c', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-filter"></i> Repair Filter:
                    </span>
                    <span
                      style={{
                        padding: '6px 14px',
                        borderRadius: '20px',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        border: '1px solid #ea580c',
                        background: '#ea580c',
                        color: '#ffffff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        boxShadow: '0 2px 6px rgba(234, 88, 12, 0.25)',
                      }}
                    >
                      <i className="fa-solid fa-wrench" style={{ fontSize: '0.75rem' }}></i>
                      <span>All Repair & Maintenance</span>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          padding: '1px 7px',
                          borderRadius: '10px',
                          background: 'rgba(255, 255, 255, 0.25)',
                          color: '#ffffff',
                          fontWeight: 800,
                        }}
                      >
                        {countDispatchCategoryRepair}
                      </span>
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#c2410c', fontWeight: 600 }}>
                    {countDispatchCategoryRepair} Total Repair{countDispatchCategoryRepair === 1 ? '' : 's'}
                  </div>
                </div>
              )}

              {/* Status Filter Bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.8rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.83rem', fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <i className="fa-solid fa-filter" style={{ color: '#0284c7' }}></i> Status:
                  </span>
                  {[
                    { key: 'All', label: 'All Status', count: countDispatchAll },
                    { key: 'Assigned', label: 'Assigned', count: countDispatchAssigned, color: '#0284c7' },
                    { key: 'Pending', label: 'Pending', count: countDispatchPending, color: '#b45309' },
                    { key: 'Completed', label: 'Completed', count: countDispatchCompleted, color: '#16a34a' },
                    { key: 'Flagged', label: 'Flagged (Tampered)', count: countDispatchFlagged, color: '#dc2626' },
                  ].map((filterTab) => {
                    const isActive = dispatchStatusFilter === filterTab.key;
                    return (
                      <button
                        key={filterTab.key}
                        type="button"
                        onClick={() => {
                          setDispatchStatusFilter(filterTab.key as any);
                          setDispatchCurrentPage(1);
                        }}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '20px',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          border: isActive ? '1px solid #0284c7' : '1px solid #cbd5e1',
                          background: isActive ? '#0284c7' : '#ffffff',
                          color: isActive ? '#ffffff' : '#334155',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          transition: 'all 0.15s ease',
                          boxShadow: isActive ? '0 2px 6px rgba(2, 132, 199, 0.25)' : 'none',
                        }}
                      >
                        <span>{filterTab.label}</span>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            padding: '1px 6px',
                            borderRadius: '10px',
                            background: isActive ? 'rgba(255, 255, 255, 0.25)' : '#f1f5f9',
                            color: isActive ? '#ffffff' : filterTab.color || '#475569',
                            fontWeight: 800,
                          }}
                        >
                          {filterTab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: '0.82rem', color: '#64748b' }}>
                  Showing <strong>{filteredDispatch.length}</strong> matching assignments
                </div>
              </div>

              <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#1e293b' }}>
                        <th style={{ padding: '0.9rem 1rem', color: '#1e293b', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Dispatch #</th>
                        <th style={{ padding: '0.9rem 1rem' }}>Customer Name</th>
                        <th style={{ padding: '0.9rem 1rem' }}>Location</th>
                        <th style={{ padding: '0.9rem 1rem' }}>AC Item</th>
                        <th style={{ padding: '0.9rem 1rem' }}>HP</th>
                        <th style={{ padding: '0.9rem 1rem' }}>Category / Type</th>
                        <th style={{ padding: '0.9rem 1rem' }}>Scheduled Date</th>
                        <th style={{ padding: '0.9rem 1rem' }}>Assigned Tech</th>
                        <th style={{ padding: '0.9rem 1rem' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDispatch.length === 0 ? (
                        <tr>
                          <td colSpan={9} style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b' }}>
                            <i className="fa-solid fa-box-open" style={{ fontSize: '2rem', color: '#cbd5e1', display: 'block', marginBottom: '0.75rem' }}></i>
                            {searchQuery.trim()
                              ? `No dispatch assignments found matching "${searchQuery}".`
                              : 'No dispatch assignments found for the selected category and status.'}
                          </td>
                        </tr>
                      ) : (
                        paginatedDispatch.map((d) => {
                          const statusLower = (d.status || '').toLowerCase();
                          const isCompleted = statusLower === 'completed';
                          const isAssigned = statusLower === 'assigned';
                          const isModPending = d.status === 'MODIFICATION_PENDING' || (d.notes && d.notes.includes('[SERVICE MODIFICATION PENDING]'));
                          const badgeBg = isModPending ? '#fef3c7' : isCompleted ? '#dcfce7' : isAssigned ? '#e0f2fe' : '#fef3c7';
                          const badgeColor = isModPending ? '#b45309' : isCompleted ? '#16a34a' : isAssigned ? '#0284c7' : '#b45309';

                          const type = d.type || '';
                          const isReinstall = isReinstallType(type);
                          const isInstall = isInstallationType(type);
                          const isDeepClean = isDeepCleanType(type);
                          const isClean = isCleaningType(type);
                          const isRep = isRepairType(type);

                          // Separate AC Item and HP cleanly
                          const extractedHp = getDispatchHorsepower(d);
                          const cleanItemName = d.item
                            ? (extractedHp
                                ? d.item
                                    .replace(new RegExp(`\\(?\\s*\\b${extractedHp.replace(' ', '\\s*')}\\b\\s*\\)?`, 'i'), '')
                                    .replace(/\s*-\s*$/, '')
                                    .trim()
                                : d.item) || d.item
                            : 'AC Unit';

                          return (
                            <tr key={d.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>{d.dispatchNo}</td>
                              <td style={{ padding: '0.8rem 1rem', fontWeight: 600, color: '#0f172a' }}>{d.name}</td>
                              <td style={{ padding: '0.8rem 1rem', color: '#475569' }}>{d.location?.split('| COORDS:')[0].trim()}</td>
                              <td style={{ padding: '0.8rem 1rem' }}>
                                <strong style={{ color: '#0f172a', fontWeight: 700, display: 'block' }}>{cleanItemName}</strong>
                                {d.notes?.includes('[FLAGGED') ? (
                                  <div style={{ marginTop: '4px' }}>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedFlaggedJob(d)}
                                      style={{
                                        background: '#fee2e2',
                                        border: '1px solid #fca5a5',
                                        color: '#b91c1c',
                                        borderRadius: '6px',
                                        padding: '2px 8px',
                                        fontSize: '0.72rem',
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                        boxShadow: '0 1px 3px rgba(220, 38, 38, 0.12)',
                                        transition: 'all 0.15s ease',
                                      }}
                                      title="Click to view technician tampering and damage report"
                                    >
                                      <i className="fa-solid fa-flag" style={{ color: '#dc2626' }}></i>
                                      <span>FLAGGED (TAMPERED)</span>
                                      <span style={{ textDecoration: 'underline', fontWeight: 600, marginLeft: '2px' }}>Read Report &rarr;</span>
                                    </button>
                                  </div>
                                ) : (
                                  d.notes && <span style={{ fontSize: '0.74rem', color: '#64748b', display: 'block' }}>{d.notes.slice(0, 45)}{d.notes.length > 45 ? '...' : ''}</span>
                                )}
                              </td>
                              <td style={{ padding: '0.8rem 1rem' }}>
                                {extractedHp ? (
                                  <span
                                    style={{
                                      padding: '3px 8px',
                                      borderRadius: '6px',
                                      fontSize: '0.78rem',
                                      fontWeight: 700,
                                      background: '#ecfdf5',
                                      color: '#059669',
                                      border: '1px solid #a7f3d0',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    <i className="fa-solid fa-bolt" style={{ fontSize: '0.68rem' }}></i>
                                    {extractedHp}
                                  </span>
                                ) : (
                                  <span style={{ fontSize: '0.82rem', color: '#94a3b8', fontStyle: 'italic' }}>—</span>
                                )}
                              </td>
                              <td style={{ padding: '0.8rem 1rem' }}>
                                <span
                                  style={{
                                    padding: '4px 9px',
                                    borderRadius: '6px',
                                    fontSize: '0.76rem',
                                    fontWeight: 700,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    background: isReinstall
                                      ? '#f5f3ff'
                                      : isInstall
                                        ? '#e0f2fe'
                                        : isDeepClean
                                          ? '#ccfbf1'
                                          : isClean
                                            ? '#ecfdf5'
                                            : isRep
                                              ? '#ffedd5'
                                              : '#f3e8ff',
                                    color: isReinstall
                                      ? '#7c3aed'
                                      : isInstall
                                        ? '#0369a1'
                                        : isDeepClean
                                          ? '#0f766e'
                                          : isClean
                                            ? '#047857'
                                            : isRep
                                              ? '#c2410c'
                                              : '#7e22ce',
                                  }}
                                >
                                  <i
                                    className={`fa-solid ${isReinstall
                                        ? 'fa-arrows-rotate'
                                        : isInstall
                                          ? 'fa-screwdriver-wrench'
                                          : isDeepClean
                                            ? 'fa-wand-magic-sparkles'
                                            : isClean
                                              ? 'fa-spray-can-sparkles'
                                              : isRep
                                                ? 'fa-wrench'
                                                : 'fa-shield-halved'
                                      }`}
                                  ></i>
                                  {d.type}
                                </span>
                              </td>
                              <td style={{ padding: '0.8rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                                {d.scheduledDate || 'Tomorrow 09:00 AM'}
                              </td>
                              <td style={{ padding: '0.8rem 1rem', color: '#0284c7', fontWeight: 700 }}>
                                <i className="fa-solid fa-user-gear" style={{ marginRight: '5px' }}></i>
                                {d.assignedTechName || (d.technicians && d.technicians[0] ? `${d.technicians[0].firstName} ${d.technicians[0].lastName}` : 'Senior Tech')}
                              </td>
                              <td style={{ padding: '0.8rem 1rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                  <span
                                    style={{
                                      padding: '3px 8px',
                                      borderRadius: '6px',
                                      fontSize: '0.75rem',
                                      fontWeight: 700,
                                      background: badgeBg,
                                      color: badgeColor,
                                      border: isModPending ? '1px solid #fde68a' : 'none',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                    }}
                                  >
                                    {isModPending && <i className="fa-solid fa-triangle-exclamation" style={{ fontSize: '0.7rem' }}></i>}
                                    {isModPending ? 'Mod Pending Approval' : d.status}
                                  </span>
                                  {d.notes?.includes('[FLAGGED') && (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedFlaggedJob(d)}
                                      style={{
                                        background: '#fee2e2',
                                        border: '1px solid #f87171',
                                        color: '#b91c1c',
                                        borderRadius: '6px',
                                        padding: '3px 7px',
                                        fontSize: '0.72rem',
                                        fontWeight: 800,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        boxShadow: '0 1px 2px rgba(220, 38, 38, 0.1)',
                                      }}
                                      title="Click to read technician tampering and damage report"
                                    >
                                      <i className="fa-solid fa-flag" style={{ fontSize: '0.68rem', color: '#dc2626' }}></i> Flagged
                                    </button>
                                  )}
                                  {isModPending && (
                                    <button
                                      type="button"
                                      onClick={() => setReviewingModJob(d)}
                                      style={{
                                        padding: '4px 10px',
                                        borderRadius: '6px',
                                        fontSize: '0.75rem',
                                        fontWeight: 700,
                                        background: '#052e80',
                                        color: '#ffffff',
                                        border: 'none',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        boxShadow: '0 2px 4px rgba(5,46,128,0.2)',
                                      }}
                                    >
                                      <i className="fa-solid fa-file-signature"></i> Review Mod
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* 10 per page Pagination Bar */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.85rem 1.25rem',
                    borderTop: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    flexWrap: 'wrap',
                    gap: '1rem',
                  }}
                >
                  <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                    Showing{' '}
                    <strong style={{ color: '#0f172a' }}>
                      {filteredDispatch.length === 0 ? 0 : (currentDispatchPage - 1) * DISPATCH_PER_PAGE + 1}
                    </strong>{' '}
                    to{' '}
                    <strong style={{ color: '#0f172a' }}>
                      {Math.min(currentDispatchPage * DISPATCH_PER_PAGE, filteredDispatch.length)}
                    </strong>{' '}
                    of <strong style={{ color: '#0f172a' }}>{filteredDispatch.length}</strong> entries
                    {dispatchStatusFilter !== 'All' && (
                      <span style={{ marginLeft: '6px', color: '#0284c7', fontWeight: 600 }}>
                        (Filtered: {dispatchStatusFilter})
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {/* Previous Button */}
                    <button
                      type="button"
                      onClick={() => setDispatchCurrentPage((prev) => Math.max(1, prev - 1))}
                      disabled={currentDispatchPage <= 1}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: currentDispatchPage <= 1 ? '#f1f5f9' : '#ffffff',
                        color: currentDispatchPage <= 1 ? '#94a3b8' : '#1e293b',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: currentDispatchPage <= 1 ? 'not-allowed' : 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <i className="fa-solid fa-chevron-left" style={{ fontSize: '0.72rem' }}></i>
                      Previous
                    </button>

                    {/* Page Numbers */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      {Array.from({ length: dispatchTotalPages }, (_, i) => i + 1).map((pageNum) => {
                        if (
                          dispatchTotalPages > 7 &&
                          Math.abs(pageNum - currentDispatchPage) > 2 &&
                          pageNum !== 1 &&
                          pageNum !== dispatchTotalPages
                        ) {
                          if (pageNum === 2 || pageNum === dispatchTotalPages - 1) {
                            return (
                              <span key={pageNum} style={{ padding: '0 4px', color: '#94a3b8', fontSize: '0.8rem' }}>
                                ...
                              </span>
                            );
                          }
                          return null;
                        }

                        const isCurrent = pageNum === currentDispatchPage;
                        return (
                          <button
                            key={pageNum}
                            type="button"
                            onClick={() => setDispatchCurrentPage(pageNum)}
                            style={{
                              minWidth: '32px',
                              height: '32px',
                              padding: '0 6px',
                              borderRadius: '6px',
                              border: isCurrent ? '1px solid #0284c7' : '1px solid #e2e8f0',
                              background: isCurrent ? '#0284c7' : '#ffffff',
                              color: isCurrent ? '#ffffff' : '#334155',
                              fontSize: '0.82rem',
                              fontWeight: isCurrent ? 800 : 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {pageNum}
                          </button>
                        );
                      })}
                    </div>

                    {/* Next Button */}
                    <button
                      type="button"
                      onClick={() => setDispatchCurrentPage((prev) => Math.min(dispatchTotalPages, prev + 1))}
                      disabled={currentDispatchPage >= dispatchTotalPages}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 14px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: currentDispatchPage >= dispatchTotalPages ? '#f1f5f9' : '#ffffff',
                        color: currentDispatchPage >= dispatchTotalPages ? '#94a3b8' : '#1e293b',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: currentDispatchPage >= dispatchTotalPages ? 'not-allowed' : 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      Next
                      <i className="fa-solid fa-chevron-right" style={{ fontSize: '0.72rem' }}></i>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: MAINTENANCE SCHEDULE (6-MONTH NOTIFICATION MONITORING) */}
          {activeTab === 'tab-maintenance' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#0f172a', fontWeight: 800 }}>Maintenance Schedule & 6-Month Monitoring</h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    Monitor successful AC installations and send automated routine maintenance reminders every 6 months.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '0.75rem 1.1rem', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '12px', marginBottom: '1.25rem', color: '#0369a1', fontSize: '0.85rem' }}>
                <i className="fa-solid fa-circle-info" style={{ color: '#0284c7', fontSize: '1.1rem' }}></i>
                <div>
                  <strong>Interactive Maintenance Management:</strong> Click on any row or click <strong>Manage & Schedule</strong> to view AC unit specifications, assign a certified technician, and schedule the maintenance visit.
                </div>
              </div>

              <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#1e293b' }}>
                      <th style={{ padding: '0.9rem 1rem', color: '#1e293b', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Schedule #</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Customer Name</th>
                      <th style={{ padding: '0.9rem 1rem' }}>AC Unit</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Service Type</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Last Maintenance</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Next Scheduled Date</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Assigned Tech</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Status</th>
                      <th style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMaintenance.length === 0 ? (
                      <tr>
                        <td colSpan={9} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                          {searchQuery.trim()
                            ? `No maintenance schedules found matching "${searchQuery}".`
                            : 'No maintenance schedules found.'}
                        </td>
                      </tr>
                    ) : (
                      (() => {
                        const safeMaintenancePage = Math.min(Math.max(1, maintenancePage), Math.max(1, Math.ceil(filteredMaintenance.length / ITEMS_PER_PAGE_8)));
                        return filteredMaintenance
                          .slice((safeMaintenancePage - 1) * ITEMS_PER_PAGE_8, safeMaintenancePage * ITEMS_PER_PAGE_8)
                          .map((m) => (
                            <tr
                              key={m.id}
                              onClick={() => handleOpenMaintenanceDetails(m)}
                              style={{
                                borderBottom: '1px solid #f1f5f9',
                                cursor: 'pointer',
                                transition: 'background-color 0.15s ease',
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = '#f0f9ff';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = 'transparent';
                              }}
                              title="Click to view AC details & schedule technician"
                            >
                              <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <i className="fa-solid fa-calendar-check" style={{ color: '#0284c7', fontSize: '0.8rem' }}></i>
                                  {m.scheduleNo}
                                </div>
                              </td>
                              <td style={{ padding: '0.85rem 1rem', fontWeight: 600, color: '#0f172a' }}>
                                <div>{m.name}</div>
                                {m.phone && <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{m.phone}</div>}
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <div style={{ color: '#0284c7', fontWeight: 700 }}>{m.item}</div>
                                {m.customer?.registeredACs && m.customer.registeredACs.length > 0 && (
                                  <div style={{ fontSize: '0.72rem', color: '#16a34a', fontWeight: 600, marginTop: '2px' }}>
                                    <i className="fa-solid fa-circle-check" style={{ marginRight: '3px' }}></i> Enrolled AC Registered
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <span style={{ background: '#f1f5f9', color: '#334155', padding: '3px 8px', borderRadius: '6px', fontWeight: 600, fontSize: '0.78rem' }}>
                                  {m.serviceType}
                                </span>
                              </td>
                              <td style={{ padding: '0.85rem 1rem', color: '#475569', fontSize: '0.82rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                  <i className="fa-solid fa-clock-rotate-left" style={{ color: '#0284c7', fontSize: '0.75rem' }}></i>
                                  <span>{m.lastMaintenance || 'First Service (New Unit)'}</span>
                                </div>
                              </td>
                              <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                                {m.scheduledDate || '6-Month Routine'}
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                {m.technicianName ? (
                                  <span style={{ fontWeight: 600, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    <i className="fa-solid fa-user-check" style={{ color: '#10b981', fontSize: '0.75rem' }}></i>
                                    {m.technicianName}
                                  </span>
                                ) : (
                                  <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '0.82rem' }}>
                                    Unassigned
                                  </span>
                                )}
                              </td>
                              <td style={{ padding: '0.85rem 1rem' }}>
                                <span
                                  style={{
                                    padding: '3px 10px',
                                    borderRadius: '9999px',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    background:
                                      m.status === 'COMPLETED'
                                        ? '#dcfce7'
                                        : m.status === 'OVERDUE'
                                          ? '#fee2e2'
                                          : '#e0f2fe',
                                    color:
                                      m.status === 'COMPLETED'
                                        ? '#15803d'
                                        : m.status === 'OVERDUE'
                                          ? '#b91c1c'
                                          : '#0369a1',
                                  }}
                                >
                                  {m.status || 'SCHEDULED'}
                                </span>
                              </td>
                              <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                                <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenMaintenanceDetails(m);
                                    }}
                                    style={{
                                      padding: '5px 11px',
                                      borderRadius: '7px',
                                      background: 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                                      border: 'none',
                                      color: '#ffffff',
                                      fontWeight: 700,
                                      fontSize: '0.78rem',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                      boxShadow: '0 2px 5px rgba(2, 132, 199, 0.25)',
                                    }}
                                    title="View AC Details & Schedule"
                                  >
                                    <i className="fa-solid fa-calendar-check"></i> Manage & Schedule
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSend6MonthReminder(m);
                                    }}
                                    style={{
                                      padding: '5px 10px',
                                      borderRadius: '7px',
                                      background: '#fffbeb',
                                      border: '1.5px solid #d97706',
                                      color: '#b45309',
                                      fontWeight: 700,
                                      fontSize: '0.78rem',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                    }}
                                    title="Send 6-Month Routine Notification"
                                  >
                                    <i className="fa-solid fa-paper-plane"></i> 6-Mo Notif
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ));
                      })()
                    )}
                  </tbody>
                </table>
              </div>
              {renderTablePagination(maintenancePage, filteredMaintenance.length, setMaintenancePage, 8)}
            </div>
          )}

          {/* TAB 7: USER DIRECTORY (CUSTOMERS, TECHNICIANS, ADMINS) */}
          {activeTab === 'tab-users' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#0f172a', fontWeight: 800 }}>User Directory</h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    View and manage system users including Customers, Technicians, and Administrators.
                  </p>
                </div>

                <button
                  onClick={() => setShowAddUserModal(true)}
                  style={{
                    padding: '0.65rem 1.25rem',
                    background: 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                    border: 'none',
                    borderRadius: '10px',
                    color: 'white',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 10px rgba(2, 132, 199, 0.3)',
                  }}
                >
                  <i className="fa-solid fa-user-plus"></i> Add New User
                </button>
              </div>

              {/* Role filter dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
                <label htmlFor="user-role-filter" style={{ fontSize: '0.88rem', fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-filter" style={{ color: '#0284c7' }}></i> Filter by Role:
                </label>
                <div style={{ position: 'relative', minWidth: '220px' }}>
                  <select
                    id="user-role-filter"
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.55rem 2.2rem 0.55rem 1rem',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#0f172a',
                      fontWeight: 600,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                      outline: 'none',
                      appearance: 'none',
                      WebkitAppearance: 'none',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                    }}
                  >
                    <option value="ALL">All Roles ({allUsers.length})</option>
                    <option value="CUSTOMER">Customer ({allUsers.filter((u) => u.role === 'CUSTOMER').length})</option>
                    <option value="TECHNICIAN">Technician ({allUsers.filter((u) => u.role === 'TECHNICIAN').length})</option>
                    <option value="CI_OFFICER">CI Investigators ({allUsers.filter(isCiOfficer).length})</option>
                    <option value="ADMIN">Admin ({allUsers.filter((u) => u.role === 'ADMIN').length})</option>
                  </select>
                  <i
                    className="fa-solid fa-chevron-down"
                    style={{
                      position: 'absolute',
                      right: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: '#64748b',
                      fontSize: '0.8rem',
                      pointerEvents: 'none',
                    }}
                  ></i>
                </div>
              </div>

              <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#1e293b' }}>
                      <th style={{ padding: '0.9rem 1rem', color: '#1e293b', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>User</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Email Address</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Phone</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Role</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Tech Rank / Title</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Permissions</th>
                      <th style={{ padding: '0.9rem 1rem' }}>Created</th>
                      <th style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                          {searchQuery.trim()
                            ? `No users found matching "${searchQuery}".`
                            : 'No users found matching the selected filter.'}
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => {
                        let permCount = 0;
                        try { permCount = JSON.parse(u.permissions || '[]').length; } catch { permCount = 0; }
                        return (
                          <tr key={u.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                              {u.firstName} {u.lastName}
                            </td>
                            <td style={{ padding: '0.8rem 1rem', color: '#475569' }}>{u.email}</td>
                            <td style={{ padding: '0.8rem 1rem', color: '#64748b' }}>{u.phone || 'N/A'}</td>
                            <td style={{ padding: '0.8rem 1rem' }}>
                              <span
                                style={{
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  background:
                                    u.role === 'ADMIN'
                                      ? '#fee2e2'
                                      : u.role === 'TECHNICIAN'
                                        ? '#e0f2fe'
                                        : u.role === 'CLERK'
                                          ? '#fef3c7'
                                          : '#dcfce7',
                                  color:
                                    u.role === 'ADMIN'
                                      ? '#dc2626'
                                      : u.role === 'TECHNICIAN'
                                        ? '#0284c7'
                                        : u.role === 'CLERK'
                                          ? '#b45309'
                                          : '#16a34a',
                                }}
                              >
                                {u.role}
                              </span>
                            </td>
                            <td style={{ padding: '0.8rem 1rem', color: '#64748b' }}>
                              {u.role === 'TECHNICIAN' ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                  <span style={{ fontWeight: 600, color: '#0f172a' }}>{u.techRank || 'Junior Tech'}</span>
                                  {isCiOfficer(u) ? (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span
                                        style={{
                                          padding: '2px 7px',
                                          borderRadius: '5px',
                                          fontSize: '0.7rem',
                                          fontWeight: 800,
                                          background: '#dcfce7',
                                          color: '#15803d',
                                          border: '1px solid #86efac',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '4px',
                                          width: 'fit-content',
                                        }}
                                        title="Authorized Credit Investigator"
                                      >
                                        <i className="fa-solid fa-id-card-clip" style={{ fontSize: '0.65rem' }}></i> CI Officer
                                      </span>
                                      <button
                                        onClick={() => handleToggleCiOfficer(u)}
                                        title="Revoke CI authorization"
                                        style={{
                                          background: 'transparent',
                                          border: 'none',
                                          color: '#ef4444',
                                          cursor: 'pointer',
                                          fontSize: '0.7rem',
                                          textDecoration: 'underline',
                                          padding: 0,
                                        }}
                                      >
                                        Revoke
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      onClick={() => handleToggleCiOfficer(u)}
                                      title="Grant Credit Investigation (CI Officer) Authorization"
                                      style={{
                                        background: '#f0fdf4',
                                        border: '1px dashed #22c55e',
                                        color: '#16a34a',
                                        borderRadius: '4px',
                                        padding: '2px 6px',
                                        fontSize: '0.7rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        width: 'fit-content',
                                      }}
                                    >
                                      <i className="fa-solid fa-plus" style={{ fontSize: '0.6rem' }}></i> Enable CI
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <span style={{ color: '#94a3b8' }}>—</span>
                              )}
                            </td>
                            <td style={{ padding: '0.8rem 1rem' }}>
                              {permCount > 0 ? (
                                <span style={{ padding: '3px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, background: '#dbeafe', color: '#1d4ed8' }}>
                                  {permCount} feature{permCount > 1 ? 's' : ''}
                                </span>
                              ) : (
                                <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>None</span>
                              )}
                            </td>
                            <td style={{ padding: '0.8rem 1rem', color: '#94a3b8', fontSize: '0.8rem' }}>
                              {new Date(u.createdAt).toLocaleDateString()}
                            </td>
                            <td style={{ padding: '0.8rem 1rem', textAlign: 'right', display: 'flex', gap: '6px', justifyContent: 'flex-end', alignItems: 'center' }}>
                              <button
                                onClick={() => openEditUser(u)}
                                title="Edit User"
                                style={{ background: 'none', border: 'none', color: '#0284c7', cursor: 'pointer', fontSize: '0.9rem' }}
                              >
                                <i className="fa-solid fa-pen-to-square"></i>
                              </button>
                              <button
                                onClick={async () => {
                                  const proceed = await confirm({ title: 'Delete User', message: `Remove ${u.firstName} ${u.lastName}?` });
                                  if (proceed) {
                                    await fetch(`/api/users?id=${u.id}`, { method: 'DELETE' });
                                    setAllUsers(allUsers.filter((user) => user.id !== u.id));
                                  }
                                }}
                                title="Delete User"
                                style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '0.9rem' }}
                              >
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 8: COMBINED SALES & SERVICE REPORTS + SERVICE INVOICES */}
          {activeTab === 'tab-reports' && (
            <div>
              {/* Sub-tab Switcher */}
              <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setReportsSubTab('reports')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '0.65rem 1.15rem',
                    borderRadius: '10px',
                    border: reportsSubTab === 'reports' ? '1.5px solid #0284c7' : '1.5px solid #e2e8f0',
                    background: reportsSubTab === 'reports' ? '#e0f2fe' : '#ffffff',
                    color: reportsSubTab === 'reports' ? '#0284c7' : '#475569',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                  }}
                >
                  <i className="fa-solid fa-chart-pie"></i>
                  Sales &amp; Service Reports
                </button>
                <button
                  type="button"
                  onClick={() => setReportsSubTab('invoices')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '0.65rem 1.15rem',
                    borderRadius: '10px',
                    border: reportsSubTab === 'invoices' ? '1.5px solid #0284c7' : '1.5px solid #e2e8f0',
                    background: reportsSubTab === 'invoices' ? '#e0f2fe' : '#ffffff',
                    color: reportsSubTab === 'invoices' ? '#0284c7' : '#475569',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                  }}
                >
                  <i className="fa-solid fa-file-invoice"></i>
                  Service Invoices ({filteredInvoices.length})
                </button>
              </div>

              {reportsSubTab === 'invoices' ? (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem' }}>
                    <div>
                      <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#0f172a', fontWeight: 800 }}>Service Invoices</h2>
                      <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                        Completed job invoices, customer payment receipts, and technician service records.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadInvoicesPdf}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: '#0284c7',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '10px',
                        padding: '0.55rem 1.1rem',
                        fontSize: '0.85rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        boxShadow: '0 2px 6px rgba(2, 132, 199, 0.2)',
                      }}
                    >
                      <i className="fa-solid fa-file-pdf"></i> Download Invoice Report PDF
                    </button>
                  </div>

                  <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#1e293b' }}>
                          <th style={{ padding: '0.9rem 1rem', color: '#1e293b', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Invoice #</th>
                          <th style={{ padding: '0.9rem 1rem' }}>Customer</th>
                          <th style={{ padding: '0.9rem 1rem' }}>Service Type</th>
                          <th style={{ padding: '0.9rem 1rem' }}>AC Unit</th>
                          <th style={{ padding: '0.9rem 1rem' }}>Technician</th>
                          <th style={{ padding: '0.9rem 1rem' }}>Amount</th>
                          <th style={{ padding: '0.9rem 1rem' }}>Status</th>
                          <th style={{ padding: '0.9rem 1rem', textAlign: 'right' }}>Receipt</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredInvoices.length === 0 ? (
                          <tr>
                            <td colSpan={7} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                              {searchQuery.trim()
                                ? `No invoices found matching "${searchQuery}".`
                                : 'No invoices generated yet.'}
                            </td>
                          </tr>
                        ) : (
                          (() => {
                            const safeInvoicesPage = Math.min(Math.max(1, invoicesPage), Math.max(1, Math.ceil(filteredInvoices.length / ITEMS_PER_PAGE_8)));
                            return filteredInvoices
                              .slice((safeInvoicesPage - 1) * ITEMS_PER_PAGE_8, safeInvoicesPage * ITEMS_PER_PAGE_8)
                              .map((inv) => (
                                <tr key={inv.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                  <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>{inv.invoiceNo}</td>
                                  <td style={{ padding: '0.8rem 1rem' }}>{inv.customerName}</td>
                                  <td style={{ padding: '0.8rem 1rem', color: '#0284c7', fontWeight: 600 }}>{inv.serviceType}</td>
                                  <td style={{ padding: '0.8rem 1rem' }}>{inv.acUnit}</td>
                                  <td style={{ padding: '0.8rem 1rem' }}>{inv.technicianName}</td>
                                  <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>₱{inv.amount.toLocaleString()}</td>
                                  <td style={{ padding: '0.8rem 1rem' }}>
                                    <span style={{ background: '#dcfce7', color: '#16a34a', padding: '3px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700 }}>
                                      {inv.status}
                                    </span>
                                  </td>
                                  <td style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openAdminReceipt({
                                          referenceNo: inv.invoiceNo,
                                          date: inv.createdAt
                                            ? new Date(inv.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                                            : undefined,
                                          customerName: inv.customerName,
                                          customerPhone: inv.customerPhone,
                                          location: inv.customerLocation || inv.location,
                                          paymentMethod: inv.paymentMethod || 'Cash',
                                          status: inv.status,
                                          item: `${inv.serviceType} — ${inv.acUnit}`,
                                          serviceType: inv.serviceType,
                                          amount: inv.amount,
                                          technician: inv.technicianName,
                                        })
                                      }
                                      style={{
                                        background: '#e0f2fe',
                                        color: '#0369a1',
                                        border: '1px solid #bae6fd',
                                        borderRadius: '8px',
                                        padding: '5px 10px',
                                        fontSize: '0.78rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '5px',
                                      }}
                                    >
                                      <i className="fa-solid fa-receipt"></i> View Receipt
                                    </button>
                                  </td>
                                </tr>
                              ));
                          })()
                        )}
                      </tbody>
                    </table>
                  </div>
                  {renderTablePagination(invoicesPage, filteredInvoices.length, setInvoicesPage, 8)}
                </div>
              ) : (
                <div>
              {/* Header & Controls */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.6rem', color: '#052e80', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <i className="fa-solid fa-chart-pie" style={{ color: '#0284c7' }}></i> Sales &amp; Service Performance Reports
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    Real-time live sales tracking: AC Units Sold, Units Cleaned, Units Repaired, and Genuine Spare Parts Purchased.
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  {/* Single Calendar Date / Range Picker */}
                  <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => setIsReportCalOpen((o) => !o)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: reportsStartDate ? '#e0f2fe' : '#f1f5f9',
                        color: reportsStartDate ? '#0369a1' : '#0f172a',
                        border: reportsStartDate ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                        borderRadius: '10px',
                        padding: '0.5rem 0.9rem',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <i className="fa-regular fa-calendar" style={{ color: '#052e80' }}></i>
                      <span>
                        {reportsStartDate && reportsEndDate
                          ? reportsStartDate === reportsEndDate
                            ? new Date(`${reportsStartDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                            : `${new Date(`${reportsStartDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${new Date(`${reportsEndDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
                          : reportsStartDate
                            ? `${new Date(`${reportsStartDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – Select end`
                            : 'Select Date / Range'}
                      </span>
                      <i className={`fa-solid fa-chevron-${isReportCalOpen ? 'up' : 'down'}`} style={{ fontSize: '0.7rem', opacity: 0.7 }}></i>
                    </button>

                    {(reportsStartDate || reportsEndDate) && (
                      <button
                        type="button"
                        onClick={() => {
                          setReportsStartDate('');
                          setReportsEndDate('');
                          setReportsPeriod('all');
                          setIsReportCalOpen(false);
                          fetchReports('all', '', '');
                        }}
                        style={{
                          background: '#ffffff',
                          color: '#475569',
                          border: '1px solid #cbd5e1',
                          borderRadius: '8px',
                          padding: '0.48rem 0.75rem',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        All Time
                      </button>
                    )}

                    {isReportCalOpen && (() => {
                      const year = reportCalMonth.getFullYear();
                      const month = reportCalMonth.getMonth();
                      const firstDayOfWeek = new Date(year, month, 1).getDay();
                      const daysInMonth = new Date(year, month + 1, 0).getDate();
                      const cells: (number | null)[] = [
                        ...Array(firstDayOfWeek).fill(null),
                        ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
                      ];
                      const fmt = (d: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

                      const handleDayClick = (dayNum: number) => {
                        const clicked = fmt(dayNum);
                        if (!reportsStartDate || (reportsStartDate && reportsEndDate)) {
                          setReportsStartDate(clicked);
                          setReportsEndDate('');
                          fetchReports('all', clicked, clicked);
                        } else {
                          const s = clicked < reportsStartDate ? clicked : reportsStartDate;
                          const e = clicked < reportsStartDate ? reportsStartDate : clicked;
                          setReportsStartDate(s);
                          setReportsEndDate(e);
                          fetchReports('all', s, e);
                          setIsReportCalOpen(false);
                        }
                      };

                      return (
                        <div
                          style={{
                            position: 'absolute',
                            top: 'calc(100% + 8px)',
                            right: 0,
                            zIndex: 500,
                            background: '#ffffff',
                            border: '1px solid #cbd5e1',
                            borderRadius: '14px',
                            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.16)',
                            padding: '0.9rem',
                            width: '286px',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                            <button
                              type="button"
                              onClick={() => setReportCalMonth(new Date(year, month - 1, 1))}
                              style={{ border: '1px solid #e2e8f0', background: '#f8fafc', borderRadius: '6px', width: '28px', height: '28px', cursor: 'pointer', color: '#0f172a' }}
                            >
                              <i className="fa-solid fa-chevron-left" style={{ fontSize: '0.72rem' }}></i>
                            </button>
                            <span style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0f172a' }}>
                              {reportCalMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                            </span>
                            <button
                              type="button"
                              onClick={() => setReportCalMonth(new Date(year, month + 1, 1))}
                              style={{ border: '1px solid #e2e8f0', background: '#f8fafc', borderRadius: '6px', width: '28px', height: '28px', cursor: 'pointer', color: '#0f172a' }}
                            >
                              <i className="fa-solid fa-chevron-right" style={{ fontSize: '0.72rem' }}></i>
                            </button>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', textAlign: 'center', marginBottom: '4px' }}>
                            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => (
                              <span key={w} style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', padding: '2px 0' }}>{w}</span>
                            ))}
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', textAlign: 'center' }}>
                            {cells.map((dayNum, idx) => {
                              if (!dayNum) return <div key={`empty-${idx}`} />;
                              const iso = fmt(dayNum);
                              const isStart = reportsStartDate === iso;
                              const isEnd = reportsEndDate === iso;
                              const inRange = Boolean(reportsStartDate && reportsEndDate && iso > reportsStartDate && iso < reportsEndDate);
                              const selected = isStart || isEnd;

                              return (
                                <button
                                  key={iso}
                                  type="button"
                                  onClick={() => handleDayClick(dayNum)}
                                  style={{
                                    border: 'none',
                                    borderRadius: selected ? '8px' : inRange ? '4px' : '8px',
                                    padding: '0.38rem 0',
                                    fontSize: '0.78rem',
                                    fontWeight: selected ? 800 : 600,
                                    cursor: 'pointer',
                                    background: selected ? '#052e80' : inRange ? '#bae6fd' : 'transparent',
                                    color: selected ? '#ffffff' : inRange ? '#0369a1' : '#0f172a',
                                  }}
                                >
                                  {dayNum}
                                </button>
                              );
                            })}
                          </div>

                          <div style={{ marginTop: '0.65rem', paddingTop: '0.55rem', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                              {!reportsStartDate || reportsEndDate ? 'Click From date, then To date' : 'Now click To date (or same day)'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setIsReportCalOpen(false)}
                              style={{ border: 'none', background: 'none', color: '#0284c7', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  <button
                    onClick={() => handleDownloadSalesPdf(reportsPeriod)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: '#0284c7',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      padding: '0.55rem 1.1rem',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: '0 2px 6px rgba(2, 132, 199, 0.2)',
                    }}
                  >
                    <i className="fa-solid fa-file-pdf"></i> Download Sales Report PDF
                  </button>

                  <button
                    onClick={() => fetchReports(reportsPeriod)}
                    disabled={reportsLoading}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      background: '#f8fafc',
                      color: '#0f172a',
                      border: '1px solid #cbd5e1',
                      borderRadius: '10px',
                      padding: '0.55rem 0.9rem',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <i className={`fa-solid fa-arrows-rotate ${reportsLoading ? 'fa-spin' : ''}`}></i> Refresh
                  </button>
                </div>
              </div>

              {/* CUSTOMER MONTHLY TRANSACTION & SERVICE STATEMENT */}
              {(() => {
                const customerNames = Array.from(
                  new Set([
                    ...allUsers
                      .filter((u) => u.role === 'CUSTOMER')
                      .map((u) => `${u.firstName} ${u.lastName}`.trim()),
                    ...orders.map((o) => (o.name || '').trim()),
                    ...invoices.map((inv: any) => (inv.customerName || '').trim()),
                    ...dispatch.map((d) => (d.name || '').trim()),
                  ])
                )
                  .filter(Boolean)
                  .sort((a, b) => a.localeCompare(b));

                const matchesMonth = (rawDate: any, monthStr: string) => {
                  if (!monthStr) return true;
                  if (!rawDate) return false;
                  const str = String(rawDate).trim();
                  if (str.startsWith(monthStr)) return true;
                  const parsed = new Date(str);
                  if (isNaN(parsed.getTime())) return false;
                  const ym = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
                  return ym === monthStr;
                };

                const targetNorm = customerReportName.trim().toLowerCase();
                const customerRecords: {
                  id: string;
                  date: string;
                  refNo: string;
                  category: string;
                  description: string;
                  status: string;
                  amount: number;
                }[] = [];

                const resolveOrderAmount = (o: any): number => {
                  const direct = Number(o.price);
                  if (!isNaN(direct) && direct > 0) return direct;
                  const rawItem = String(o.item || '');
                  const qtyMatch = rawItem.match(/(?:^|\b)(\d+)\s*x\b|\(x(\d+)\)/i);
                  const qty = qtyMatch ? Number(qtyMatch[1] || qtyMatch[2] || 1) : 1;
                  const cleaned = rawItem
                    .replace(/\b\d+\s*x\b/gi, '')
                    .replace(/\(x\d+\)/gi, '')
                    .trim()
                    .toLowerCase();
                  const matched = inventory.find((inv) => {
                    const bm = `${inv.brand} ${inv.model}`.trim().toLowerCase();
                    const m = (inv.model || '').trim().toLowerCase();
                    return (
                      (bm && cleaned.includes(bm)) ||
                      (m && cleaned.includes(m)) ||
                      (bm && bm.includes(cleaned) && cleaned.length > 3)
                    );
                  });
                  return matched ? (Number(matched.price) || 0) * qty : 0;
                };

                const resolveServiceAmount = (serviceLabel: string, directAmount: any): number => {
                  const direct = Number(directAmount);
                  if (!isNaN(direct) && direct > 0) return direct;
                  const lower = (serviceLabel || '').toLowerCase();
                  const matchedSvc = servicePrices.find((sp) =>
                    lower.includes(sp.name.toLowerCase()) || sp.name.toLowerCase().includes(lower)
                  );
                  return matchedSvc ? Number(matchedSvc.price) || 0 : 0;
                };

                if (targetNorm) {
                  orders.forEach((o: any) => {
                    if ((o.name || '').trim().toLowerCase().includes(targetNorm) && matchesMonth(o.createdAt || o.date, customerReportMonth)) {
                      customerRecords.push({
                        id: `ord-${o.id}`,
                        date: o.date || (o.createdAt ? new Date(o.createdAt).toLocaleDateString() : '—'),
                        refNo: o.orderNo || o.id.slice(-6),
                        category: 'Order / Sale',
                        description: `${o.item}${o.hp ? ` (${o.hp})` : ''} — ${o.payment}`,
                        status: o.status || 'Processing',
                        amount: resolveOrderAmount(o),
                      });
                    }
                  });

                  invoices.forEach((inv: any) => {
                    if ((inv.customerName || '').trim().toLowerCase().includes(targetNorm) && matchesMonth(inv.createdAt, customerReportMonth)) {
                      customerRecords.push({
                        id: `inv-${inv.id}`,
                        date: inv.createdAt ? new Date(inv.createdAt).toLocaleDateString() : '—',
                        refNo: inv.invoiceNo || inv.id.slice(-6),
                        category: 'Service Invoice',
                        description: `${inv.serviceType || 'Service'} — ${inv.acUnit || ''}`,
                        status: inv.status || 'Sent',
                        amount: resolveServiceAmount(inv.serviceType || '', inv.amount),
                      });
                    }
                  });

                  dispatch.forEach((d: any) => {
                    if ((d.name || '').trim().toLowerCase().includes(targetNorm) && matchesMonth(d.scheduledDate || d.createdAt, customerReportMonth)) {
                      const alreadyInvoiced = invoices.some((inv: any) => inv.dispatchId === d.id || (d.dispatchNo && inv.dispatchNo === d.dispatchNo));
                      if (!alreadyInvoiced) {
                        customerRecords.push({
                          id: `dis-${d.id}`,
                          date: d.scheduledDate || (d.createdAt ? new Date(d.createdAt).toLocaleDateString() : '—'),
                          refNo: d.dispatchNo || d.id.slice(-6),
                          category: 'Service / Dispatch',
                          description: `${d.type} — ${d.item}`,
                          status: d.status || 'Queued',
                          amount: resolveServiceAmount(d.type || '', 0),
                        });
                      }
                    }
                  });
                }

                const totalCustomerAmount = customerRecords.reduce((sum, r) => sum + (r.amount || 0), 0);

                const handleDownloadCustomerStatementPdf = () => {
                  if (!customerReportName) return;
                  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
                  const pageWidth = doc.internal.pageSize.getWidth();
                  doc.setFillColor(5, 46, 128);
                  doc.rect(0, 0, pageWidth, 64, 'F');
                  doc.setTextColor(255, 255, 255);
                  doc.setFontSize(16);
                  doc.setFont('helvetica', 'bold');
                  doc.text('FROSTTECH COOLING SOLUTIONS CO.', 36, 28);
                  doc.setFontSize(9);
                  doc.setFont('helvetica', 'normal');
                  doc.text('CUSTOMER MONTHLY TRANSACTION & SERVICE STATEMENT', 36, 46);

                  doc.setTextColor(30, 41, 59);
                  doc.setFontSize(10);
                  doc.setFont('helvetica', 'bold');
                  doc.text(`Customer: ${customerReportName}`, 36, 88);
                  doc.setFont('helvetica', 'normal');
                  doc.text(`Period: ${customerReportMonth || 'All Months'}`, 36, 104);
                  doc.text(`Total Records: ${customerRecords.length}   |   Total Amount: PHP ${totalCustomerAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, 36, 120);

                  autoTable(doc, {
                    startY: 138,
                    head: [['Date', 'Ref #', 'Type', 'Item / Service', 'Status', 'Amount']],
                    body: customerRecords.map((r) => [
                      r.date,
                      r.refNo,
                      r.category,
                      r.description,
                      r.status,
                      r.amount > 0 ? `PHP ${r.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '—',
                    ]),
                    theme: 'striped',
                    headStyles: { fillColor: [5, 46, 128], textColor: [255, 255, 255], fontSize: 8.5 },
                    styles: { fontSize: 8, cellPadding: 5 },
                    margin: { left: 36, right: 36 },
                  });

                  doc.save(`FrostTech_Statement_${customerReportName.replace(/\s+/g, '_')}_${customerReportMonth || 'All'}.pdf`);
                };

                return (
                  <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '16px', padding: '1.25rem 1.4rem', marginBottom: '1.5rem', boxShadow: '0 2px 10px rgba(15,23,42,0.04)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: customerReportName ? '1rem' : 0 }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <i className="fa-solid fa-user-check" style={{ color: '#0284c7' }}></i>
                          Customer Monthly Transactions &amp; Services
                        </h3>
                        <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                          Select a customer and month to view or print all their purchases, invoices, and services.
                        </p>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '10px', color: '#64748b', fontSize: '0.82rem', pointerEvents: 'none' }}></i>
                          <input
                            type="text"
                            list="customer-statement-list"
                            value={customerReportName}
                            onChange={(e) => setCustomerReportName(e.target.value)}
                            placeholder="Search customer name..."
                            style={{ padding: '0.5rem 2rem 0.5rem 2rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.84rem', fontWeight: 600, color: '#0f172a', minWidth: '220px' }}
                          />
                          {customerReportName && (
                            <button
                              type="button"
                              onClick={() => setCustomerReportName('')}
                              title="Clear search"
                              style={{ position: 'absolute', right: '8px', border: 'none', background: 'none', color: '#64748b', cursor: 'pointer', fontSize: '0.85rem' }}
                            >
                              <i className="fa-solid fa-xmark"></i>
                            </button>
                          )}
                          <datalist id="customer-statement-list">
                            {customerNames.map((name) => (
                              <option key={name} value={name} />
                            ))}
                          </datalist>
                        </div>
                        <input
                          type="month"
                          value={customerReportMonth}
                          onChange={(e) => setCustomerReportMonth(e.target.value)}
                          style={{ padding: '0.46rem 0.75rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.84rem', fontWeight: 600, color: '#0f172a' }}
                        />
                        {customerReportMonth && (
                          <button
                            type="button"
                            onClick={() => setCustomerReportMonth('')}
                            style={{ padding: '0.48rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                          >
                            All Months
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!customerReportName || customerRecords.length === 0}
                          onClick={handleDownloadCustomerStatementPdf}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '0.5rem 0.95rem',
                            borderRadius: '8px',
                            border: 'none',
                            background: '#052e80',
                            color: '#ffffff',
                            fontSize: '0.83rem',
                            fontWeight: 700,
                            cursor: !customerReportName || customerRecords.length === 0 ? 'not-allowed' : 'pointer',
                            opacity: !customerReportName || customerRecords.length === 0 ? 0.5 : 1,
                          }}
                        >
                          <i className="fa-solid fa-print"></i> Print / PDF Statement
                        </button>
                      </div>
                    </div>

                    {customerReportName && (
                      <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.9rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem', fontSize: '0.84rem' }}>
                          <span style={{ fontWeight: 700, color: '#0f172a' }}>
                            Showing {customerRecords.length} record{customerRecords.length === 1 ? '' : 's'} for <span style={{ color: '#0284c7' }}>{customerReportName}</span> ({customerReportMonth || 'All Months'})
                          </span>
                          <span style={{ fontWeight: 800, color: '#15803d', background: '#dcfce7', padding: '3px 10px', borderRadius: '999px' }}>
                            Total: ₱{totalCustomerAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        {customerRecords.length === 0 ? (
                          <div style={{ padding: '1.25rem', textAlign: 'center', color: '#64748b', background: '#f8fafc', borderRadius: '10px', fontSize: '0.85rem' }}>
                            No transactions or services found for {customerReportName} in {customerReportMonth || 'this period'}.
                          </div>
                        ) : (
                          <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.83rem' }}>
                              <thead>
                                <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Date</th>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Ref #</th>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Type</th>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Item / Service</th>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Status</th>
                                  <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Amount</th>
                                </tr>
                              </thead>
                              <tbody>
                                {customerRecords.map((rec) => (
                                  <tr key={rec.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: '0.6rem 0.75rem', whiteSpace: 'nowrap', color: '#475569' }}>{rec.date}</td>
                                    <td style={{ padding: '0.6rem 0.75rem', fontWeight: 700, color: '#0f172a' }}>{rec.refNo}</td>
                                    <td style={{ padding: '0.6rem 0.75rem' }}>
                                      <span style={{ padding: '2px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, background: rec.category === 'Order / Sale' ? '#e0f2fe' : '#f3e8ff', color: rec.category === 'Order / Sale' ? '#0369a1' : '#7e22ce' }}>
                                        {rec.category}
                                      </span>
                                    </td>
                                    <td style={{ padding: '0.6rem 0.75rem', color: '#1e293b' }}>{rec.description}</td>
                                    <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600, color: '#475569' }}>{rec.status}</td>
                                    <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                                      {rec.amount > 0 ? `₱${rec.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* 5 CORE HIGHLIGHT KPI CARDS (Units Sold, Units Cleaned, Units Repaired, Spare Parts, Total Revenue) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1.15rem', marginBottom: '1.75rem' }}>
                {/* 1. Units Sold Card */}
                <div
                  onClick={() => setReportBreakdownTab('unitsSold')}
                  style={{
                    background: 'linear-gradient(135deg, #ffffff 0%, #f0f9ff 100%)',
                    border: reportBreakdownTab === 'unitsSold' ? '2px solid #0284c7' : '1px solid #bae6fd',
                    borderRadius: '16px',
                    padding: '1.35rem',
                    boxShadow: '0 4px 12px rgba(2, 132, 199, 0.08)',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <div>
                      <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        How many Units Sold?
                      </span>
                      <h3 style={{ margin: '6px 0 0', fontSize: '2rem', fontWeight: 900, color: '#052e80' }}>
                        {reportsData?.metrics?.unitsSold?.count ?? 0}{' '}
                        <span style={{ fontSize: '1rem', fontWeight: 700, color: '#0284c7' }}>Units</span>
                      </h3>
                    </div>
                    <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7', fontSize: '1.3rem' }}>
                      <i className="fa-solid fa-snowflake"></i>
                    </div>
                  </div>
                  <div style={{ borderTop: '1px solid #e0f2fe', paddingTop: '0.65rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', color: '#475569' }}>Total Sales:</span>
                    <strong style={{ fontSize: '0.92rem', color: '#052e80' }}>
                      ₱{Number(reportsData?.metrics?.unitsSold?.revenue ?? 0).toLocaleString()}
                    </strong>
                  </div>
                  <div style={{ marginTop: '5px', fontSize: '0.74rem', color: '#64748b' }}>
                    Split ({reportsData?.metrics?.unitsSold?.typeBreakdown?.['Split Type'] ?? 0}) • Window ({reportsData?.metrics?.unitsSold?.typeBreakdown?.['Window Type'] ?? 0}) • Floor ({reportsData?.metrics?.unitsSold?.typeBreakdown?.['Floor Standing'] ?? 0})
                  </div>
                </div>

                {/* 2. Units Cleaned Card (NEW!) */}
                <div
                  onClick={() => setReportBreakdownTab('unitsCleaned')}
                  style={{
                    background: 'linear-gradient(135deg, #ffffff 0%, #ecfeff 100%)',
                    border: reportBreakdownTab === 'unitsCleaned' ? '2px solid #0891b2' : '1px solid #a5f3fc',
                    borderRadius: '16px',
                    padding: '1.35rem',
                    boxShadow: '0 4px 12px rgba(8, 145, 178, 0.08)',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <div>
                      <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#0e7490', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        How many Units Cleaned?
                      </span>
                      <h3 style={{ margin: '6px 0 0', fontSize: '2rem', fontWeight: 900, color: '#164e63' }}>
                        {reportsData?.metrics?.unitsCleaned?.count ?? 0}{' '}
                        <span style={{ fontSize: '1rem', fontWeight: 700, color: '#0891b2' }}>Units</span>
                      </h3>
                    </div>
                    <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#cffafe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0891b2', fontSize: '1.3rem' }}>
                      <i className="fa-solid fa-droplet"></i>
                    </div>
                  </div>
                  <div style={{ borderTop: '1px solid #cffafe', paddingTop: '0.65rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', color: '#475569' }}>Cleaning Revenue:</span>
                    <strong style={{ fontSize: '0.92rem', color: '#0e7490' }}>
                      ₱{Number(reportsData?.metrics?.unitsCleaned?.revenue ?? 0).toLocaleString()}
                    </strong>
                  </div>
                  <div style={{ marginTop: '5px', fontSize: '0.74rem', color: '#64748b' }}>
                    Standard General, Chemical Wash, Routine &amp; Preventive
                  </div>
                </div>

                {/* 3. Units Repaired Card */}
                <div
                  onClick={() => setReportBreakdownTab('unitsRepaired')}
                  style={{
                    background: 'linear-gradient(135deg, #ffffff 0%, #f0fdf4 100%)',
                    border: reportBreakdownTab === 'unitsRepaired' ? '2px solid #16a34a' : '1px solid #bbf7d0',
                    borderRadius: '16px',
                    padding: '1.35rem',
                    boxShadow: '0 4px 12px rgba(22, 163, 74, 0.08)',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <div>
                      <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#15803d', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        How many Units Repaired?
                      </span>
                      <h3 style={{ margin: '6px 0 0', fontSize: '2rem', fontWeight: 900, color: '#14532d' }}>
                        {reportsData?.metrics?.unitsRepaired?.count ?? 0}{' '}
                        <span style={{ fontSize: '1rem', fontWeight: 700, color: '#16a34a' }}>Units</span>
                      </h3>
                    </div>
                    <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a', fontSize: '1.3rem' }}>
                      <i className="fa-solid fa-screwdriver-wrench"></i>
                    </div>
                  </div>
                  <div style={{ borderTop: '1px solid #dcfce7', paddingTop: '0.65rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', color: '#475569' }}>Repair Revenue:</span>
                    <strong style={{ fontSize: '0.92rem', color: '#15803d' }}>
                      ₱{Number(reportsData?.metrics?.unitsRepaired?.revenue ?? 0).toLocaleString()}
                    </strong>
                  </div>
                  <div style={{ marginTop: '5px', fontSize: '0.74rem', color: '#64748b' }}>
                    Freon Leak Recharges, PCB Board, Motor &amp; Capacitor
                  </div>
                </div>

                {/* 4. Spare Parts Purchased Card */}
                <div
                  onClick={() => setReportBreakdownTab('spareParts')}
                  style={{
                    background: 'linear-gradient(135deg, #ffffff 0%, #fffbeb 100%)',
                    border: reportBreakdownTab === 'spareParts' ? '2px solid #d97706' : '1px solid #fde68a',
                    borderRadius: '16px',
                    padding: '1.35rem',
                    boxShadow: '0 4px 12px rgba(217, 119, 6, 0.08)',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <div>
                      <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Spare Parts Purchased?
                      </span>
                      <h3 style={{ margin: '6px 0 0', fontSize: '2rem', fontWeight: 900, color: '#78350f' }}>
                        {reportsData?.metrics?.sparePartsPurchased?.count ?? 0}{' '}
                        <span style={{ fontSize: '1rem', fontWeight: 700, color: '#d97706' }}>Parts</span>
                      </h3>
                    </div>
                    <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d97706', fontSize: '1.3rem' }}>
                      <i className="fa-solid fa-gears"></i>
                    </div>
                  </div>
                  <div style={{ borderTop: '1px solid #fef3c7', paddingTop: '0.65rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', color: '#475569' }}>Parts Revenue:</span>
                    <strong style={{ fontSize: '0.92rem', color: '#b45309' }}>
                      ₱{Number(reportsData?.metrics?.sparePartsPurchased?.revenue ?? 0).toLocaleString()}
                    </strong>
                  </div>
                  <div style={{ marginTop: '5px', fontSize: '0.74rem', color: '#64748b' }}>
                    Refrigerants (R32/R410A), Capacitors, Copper Tubes &amp; Brackets
                  </div>
                </div>

                {/* 5. Total Gross Revenue Card */}
                <div
                  onClick={() => setReportBreakdownTab('all')}
                  style={{
                    background: 'linear-gradient(135deg, #052e80 0%, #0284c7 100%)',
                    borderRadius: '16px',
                    padding: '1.35rem',
                    color: '#ffffff',
                    boxShadow: '0 8px 24px -4px rgba(5, 46, 128, 0.3)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                    <div>
                      <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#93c5fd', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Total Gross Revenue
                      </span>
                      <h3 style={{ margin: '6px 0 0', fontSize: '1.9rem', fontWeight: 900, color: '#ffffff' }}>
                        ₱{Number(reportsData?.metrics?.totalRevenue ?? 0).toLocaleString()}
                      </h3>
                    </div>
                    <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff', fontSize: '1.3rem' }}>
                      <i className="fa-solid fa-sack-dollar"></i>
                    </div>
                  </div>
                  <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: '0.65rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.8rem', color: '#e0f2fe' }}>Combined Operations:</span>
                    <strong style={{ fontSize: '0.88rem', color: '#ffffff' }}>100% Live Tracked</strong>
                  </div>
                  <div style={{ marginTop: '5px', fontSize: '0.74rem', color: '#bae6fd' }}>
                    Includes Sold + Cleaned + Repaired + Spare Parts
                  </div>
                </div>
              </div>

              {/* Sub-Tabs Selector */}
              <div style={{ display: 'flex', gap: '0.6rem', borderBottom: '2px solid #e2e8f0', marginBottom: '1.5rem', overflowX: 'auto', paddingBottom: '2px' }}>
                {[
                  { key: 'all', label: 'Overview & All Breakdown' },
                  { key: 'unitsSold', label: `AC Units Sold (${reportsData?.metrics?.unitsSold?.count ?? 0})` },
                  { key: 'unitsCleaned', label: `Units Cleaned (${reportsData?.metrics?.unitsCleaned?.count ?? 0})` },
                  { key: 'unitsRepaired', label: `Units Repaired (${reportsData?.metrics?.unitsRepaired?.count ?? 0})` },
                  { key: 'spareParts', label: `Spare Parts (${reportsData?.metrics?.sparePartsPurchased?.count ?? 0})` },
                  { key: 'transactions', label: 'Sales Journal & Receipts' },
                ].map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setReportBreakdownTab(t.key as any)}
                    style={{
                      background: 'none',
                      border: 'none',
                      borderBottom: reportBreakdownTab === t.key ? '3px solid #052e80' : '3px solid transparent',
                      color: reportBreakdownTab === t.key ? '#052e80' : '#64748b',
                      fontWeight: reportBreakdownTab === t.key ? 800 : 600,
                      fontSize: '0.9rem',
                      padding: '0.6rem 1rem',
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Breakdown 1: AC Units Sold Breakdown */}
              {(reportBreakdownTab === 'all' || reportBreakdownTab === 'unitsSold') && (
                <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem', marginBottom: '1.75rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <h4 style={{ margin: 0, fontSize: '1.15rem', color: '#052e80', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <i className="fa-solid fa-snowflake" style={{ color: '#0284c7' }}></i> Air Conditioner Units Sold — Brand &amp; Type Breakdown
                    </h4>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Total AC Sales: <strong>₱{Number(reportsData?.metrics?.unitsSold?.revenue ?? 0).toLocaleString()}</strong>
                    </span>
                  </div>

                  {(!reportsData?.metrics?.unitsSold?.brandBreakdown || reportsData.metrics.unitsSold.brandBreakdown.length === 0) ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                      <i className="fa-solid fa-snowflake" style={{ fontSize: '2rem', marginBottom: '8px', opacity: 0.5, display: 'block' }}></i>
                      No air conditioner units sold found for this period.
                    </div>
                  ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700 }}>Brand / Manufacturer</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700 }}>Popular Models Sold</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'center' }}>Units Sold</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>Total Revenue (₱)</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>Share</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportsData.metrics.unitsSold.brandBreakdown.map((b: any, idx: number) => {
                          const totalRev = Number(reportsData?.metrics?.unitsSold?.revenue ?? 0);
                          const sharePct = totalRev > 0 ? ((b.revenue / totalRev) * 100).toFixed(1) : '0';
                          return (
                            <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#052e80' }}>
                                <i className="fa-solid fa-tag" style={{ marginRight: '6px', color: '#0284c7', fontSize: '0.75rem' }}></i>
                                {b.brand}
                              </td>
                              <td style={{ padding: '0.8rem 1rem', color: '#475569', fontSize: '0.84rem' }}>
                                {b.models?.join(', ') || 'Standard Units'}
                              </td>
                              <td style={{ padding: '0.8rem 1rem', textAlign: 'center', fontWeight: 800, color: '#0f172a' }}>
                                <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '3px 10px', borderRadius: '999px', fontSize: '0.82rem' }}>
                                  {b.count} units
                                </span>
                              </td>
                              <td style={{ padding: '0.8rem 1rem', textAlign: 'right', fontWeight: 700, color: '#052e80' }}>
                                ₱{Number(b.revenue).toLocaleString()}
                              </td>
                              <td style={{ padding: '0.8rem 1rem', textAlign: 'right', color: '#64748b', fontWeight: 600 }}>
                                {sharePct}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* Breakdown 2: Units Cleaned Breakdown (NEW!) */}
              {(reportBreakdownTab === 'all' || reportBreakdownTab === 'unitsCleaned') && (
                <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem', marginBottom: '1.75rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <h4 style={{ margin: 0, fontSize: '1.15rem', color: '#0e7490', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <i className="fa-solid fa-droplet" style={{ color: '#0891b2' }}></i> Units Cleaned &amp; Preventive Maintenance — Service Classification
                    </h4>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Total Cleaning Revenue: <strong>₱{Number(reportsData?.metrics?.unitsCleaned?.revenue ?? 0).toLocaleString()}</strong>
                    </span>
                  </div>

                  {(!reportsData?.metrics?.unitsCleaned?.serviceBreakdown || reportsData.metrics.unitsCleaned.serviceBreakdown.length === 0) ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                      <i className="fa-solid fa-droplet" style={{ fontSize: '2rem', marginBottom: '8px', opacity: 0.5, display: 'block' }}></i>
                      No cleaning services recorded for this period.
                    </div>
                  ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700 }}>Cleaning Service Classification</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'center' }}>Units Cleaned</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>Cleaning Earnings (₱)</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'center' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportsData.metrics.unitsCleaned.serviceBreakdown.map((s: any, idx: number) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                              <i className="fa-solid fa-soap" style={{ marginRight: '6px', color: '#0891b2', fontSize: '0.75rem' }}></i>
                              {s.service}
                            </td>
                            <td style={{ padding: '0.8rem 1rem', textAlign: 'center', fontWeight: 800 }}>
                              <span style={{ background: '#cffafe', color: '#0e7490', padding: '3px 10px', borderRadius: '999px', fontSize: '0.82rem' }}>
                                {s.count} units cleaned
                              </span>
                            </td>
                            <td style={{ padding: '0.8rem 1rem', textAlign: 'right', fontWeight: 700, color: '#0e7490' }}>
                              ₱{Number(s.revenue).toLocaleString()}
                            </td>
                            <td style={{ padding: '0.8rem 1rem', textAlign: 'center' }}>
                              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0891b2', background: '#ecfeff', border: '1px solid #a5f3fc', padding: '2px 8px', borderRadius: '4px' }}>
                                100% Certified Cleaned
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* Breakdown 3: Units Repaired Breakdown */}
              {(reportBreakdownTab === 'all' || reportBreakdownTab === 'unitsRepaired') && (
                <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem', marginBottom: '1.75rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <h4 style={{ margin: 0, fontSize: '1.15rem', color: '#15803d', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <i className="fa-solid fa-screwdriver-wrench" style={{ color: '#16a34a' }}></i> Units Repaired &amp; Serviced — Service Classification
                    </h4>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Total Repair Revenue: <strong>₱{Number(reportsData?.metrics?.unitsRepaired?.revenue ?? 0).toLocaleString()}</strong>
                    </span>
                  </div>

                  {(!reportsData?.metrics?.unitsRepaired?.serviceBreakdown || reportsData.metrics.unitsRepaired.serviceBreakdown.length === 0) ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                      <i className="fa-solid fa-screwdriver-wrench" style={{ fontSize: '2rem', marginBottom: '8px', opacity: 0.5, display: 'block' }}></i>
                      No repair services recorded for this period.
                    </div>
                  ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700 }}>Service Description</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'center' }}>Units Repaired</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>Labor &amp; Service Earnings (₱)</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'center' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportsData.metrics.unitsRepaired.serviceBreakdown.map((s: any, idx: number) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                              <i className="fa-solid fa-wrench" style={{ marginRight: '6px', color: '#16a34a', fontSize: '0.75rem' }}></i>
                              {s.service}
                            </td>
                            <td style={{ padding: '0.8rem 1rem', textAlign: 'center', fontWeight: 800 }}>
                              <span style={{ background: '#dcfce7', color: '#15803d', padding: '3px 10px', borderRadius: '999px', fontSize: '0.82rem' }}>
                                {s.count} units repaired
                              </span>
                            </td>
                            <td style={{ padding: '0.8rem 1rem', textAlign: 'right', fontWeight: 700, color: '#15803d' }}>
                              ₱{Number(s.revenue).toLocaleString()}
                            </td>
                            <td style={{ padding: '0.8rem 1rem', textAlign: 'center' }}>
                              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#16a34a', background: '#f0fdf4', border: '1px solid #bbf7d0', padding: '2px 8px', borderRadius: '4px' }}>
                                100% Certified Complete
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* Breakdown 4: Spare Parts Purchased Breakdown */}
              {(reportBreakdownTab === 'all' || reportBreakdownTab === 'spareParts') && (
                <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem', marginBottom: '1.75rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <h4 style={{ margin: 0, fontSize: '1.15rem', color: '#b45309', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <i className="fa-solid fa-gears" style={{ color: '#d97706' }}></i> Genuine Spare Parts Purchased &amp; Utilized
                    </h4>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                      Total Spare Parts Sales: <strong>₱{Number(reportsData?.metrics?.sparePartsPurchased?.revenue ?? 0).toLocaleString()}</strong>
                    </span>
                  </div>

                  {(!reportsData?.metrics?.sparePartsPurchased?.partsBreakdown || reportsData.metrics.sparePartsPurchased.partsBreakdown.length === 0) ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                      <i className="fa-solid fa-gears" style={{ fontSize: '2rem', marginBottom: '8px', opacity: 0.5, display: 'block' }}></i>
                      No spare parts purchased for this period.
                    </div>
                  ) : (
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700 }}>Spare Part Description</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'center' }}>Units Purchased</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>Unit Price (₱)</th>
                          <th style={{ padding: '0.75rem 1rem', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>Total Revenue (₱)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportsData.metrics.sparePartsPurchased.partsBreakdown.map((p: any, idx: number) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                              <i className="fa-solid fa-box" style={{ marginRight: '6px', color: '#d97706', fontSize: '0.75rem' }}></i>
                              {p.part}
                            </td>
                            <td style={{ padding: '0.8rem 1rem', textAlign: 'center', fontWeight: 800 }}>
                              <span style={{ background: '#fef3c7', color: '#b45309', padding: '3px 10px', borderRadius: '999px', fontSize: '0.82rem' }}>
                                {p.quantity} pcs
                              </span>
                            </td>
                            <td style={{ padding: '0.8rem 1rem', textAlign: 'right', color: '#475569' }}>
                              ₱{Number(p.unitPrice).toLocaleString()}
                            </td>
                            <td style={{ padding: '0.8rem 1rem', textAlign: 'right', fontWeight: 700, color: '#b45309' }}>
                              ₱{Number(p.revenue).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}

              {/* Transactions Journal & Official Customer Receipts */}
              {(reportBreakdownTab === 'all' || reportBreakdownTab === 'transactions') && (
                <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.5rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '1.2rem', color: '#052e80', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <i className="fa-solid fa-receipt" style={{ color: '#0284c7' }}></i> Sales Journal &amp; Official Customer Receipts
                      </h4>
                      <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                        Review transaction logs and generate or print official electronic receipts.
                      </p>
                    </div>

                    <div style={{ position: 'relative', minWidth: '260px' }}>
                      <input
                        type="text"
                        placeholder="Search customer, item, ref #..."
                        value={reportSearchQuery}
                        onChange={(e) => setReportSearchQuery(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '0.55rem 1rem 0.55rem 2.2rem',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.84rem',
                          outline: 'none',
                        }}
                      />
                      <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '0.85rem' }}></i>
                    </div>
                  </div>

                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
                      <thead>
                        <tr style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                          <th style={{ padding: '0.75rem 0.9rem', color: '#0f172a', fontWeight: 700 }}>Ref #</th>
                          <th style={{ padding: '0.75rem 0.9rem', color: '#0f172a', fontWeight: 700 }}>Date</th>
                          <th style={{ padding: '0.75rem 0.9rem', color: '#0f172a', fontWeight: 700 }}>Customer</th>
                          <th style={{ padding: '0.75rem 0.9rem', color: '#0f172a', fontWeight: 700 }}>Category</th>
                          <th style={{ padding: '0.75rem 0.9rem', color: '#0f172a', fontWeight: 700 }}>Item Description</th>
                          <th style={{ padding: '0.75rem 0.9rem', color: '#0f172a', fontWeight: 700, textAlign: 'right' }}>Amount</th>
                          <th style={{ padding: '0.75rem 0.9rem', color: '#0f172a', fontWeight: 700, textAlign: 'center' }}>Status</th>
                          <th style={{ padding: '0.75rem 0.9rem', color: '#0f172a', fontWeight: 700, textAlign: 'center' }}>Official Receipt</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(reportsData?.recentTransactions || []).filter((tx: any) => {
                          if (!reportSearchQuery.trim()) return true;
                          const q = reportSearchQuery.toLowerCase();
                          return (
                            (tx.referenceNo || '').toLowerCase().includes(q) ||
                            (tx.customerName || '').toLowerCase().includes(q) ||
                            (tx.item || '').toLowerCase().includes(q)
                          );
                        }).map((tx: any, idx: number) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '0.8rem 0.9rem', fontWeight: 700, color: '#052e80' }}>
                              {tx.referenceNo}
                            </td>
                            <td style={{ padding: '0.8rem 0.9rem', color: '#64748b', fontSize: '0.8rem' }}>
                              {tx.date}
                            </td>
                            <td style={{ padding: '0.8rem 0.9rem', fontWeight: 600, color: '#0f172a' }}>
                              {tx.customerName}
                            </td>
                            <td style={{ padding: '0.8rem 0.9rem' }}>
                              <span
                                style={{
                                  fontSize: '0.72rem',
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  fontWeight: 700,
                                  background:
                                    tx.typeBadge === 'AC Sold'
                                      ? '#e0f2fe'
                                      : tx.typeBadge === 'Unit Cleaned'
                                      ? '#cffafe'
                                      : tx.typeBadge === 'Unit Repaired'
                                      ? '#dcfce7'
                                      : '#fef3c7',
                                  color:
                                    tx.typeBadge === 'AC Sold'
                                      ? '#0369a1'
                                      : tx.typeBadge === 'Unit Cleaned'
                                      ? '#0e7490'
                                      : tx.typeBadge === 'Unit Repaired'
                                      ? '#15803d'
                                      : '#b45309',
                                }}
                              >
                                {tx.typeBadge}
                              </span>
                            </td>
                            <td style={{ padding: '0.8rem 0.9rem', color: '#334155', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {tx.item}
                            </td>
                            <td style={{ padding: '0.8rem 0.9rem', textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>
                              ₱{Number(tx.amount).toLocaleString()}
                            </td>
                            <td style={{ padding: '0.8rem 0.9rem', textAlign: 'center' }}>
                              <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#16a34a', background: '#f0fdf4', padding: '2px 8px', borderRadius: '4px' }}>
                                {tx.status}
                              </span>
                            </td>
                            <td style={{ padding: '0.8rem 0.9rem', textAlign: 'center' }}>
                              <button
                                onClick={() => openAdminReceipt(tx)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  background: '#e0f2fe',
                                  color: '#0369a1',
                                  border: '1px solid #bae6fd',
                                  borderRadius: '6px',
                                  padding: '0.35rem 0.75rem',
                                  fontSize: '0.78rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  transition: 'all 0.15s',
                                }}
                              >
                                <i className="fa-solid fa-receipt"></i> View Receipt
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
              )}
            </div>
          )}
          {activeTab === 'tab-audit-logs' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: '#0f172a' }}>
                    <i className="fa-solid fa-clock-rotate-left" style={{ color: '#0284c7', marginRight: '10px' }}></i>
                    System Audit Logs
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    Track authentication, inventory, order, dispatch, and user management activity ({auditTotal} total events).
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '0.65rem' }}>
                  <button
                    type="button"
                    onClick={fetchAuditLogs}
                    disabled={auditLoading}
                    style={{
                      padding: '0.6rem 1rem',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#0f172a',
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className={`fa-solid fa-rotate-right ${auditLoading ? 'fa-spin' : ''}`}></i>
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (auditLogs.length === 0) return;
                      const headers = ['Timestamp', 'Actor', 'Email', 'Role', 'Action', 'Entity', 'Entity ID', 'Details', 'IP'];
                      const rows = auditLogs.map((l) => [
                        new Date(l.createdAt).toISOString(),
                        l.actorName || '',
                        l.actorEmail || '',
                        l.actorRole || '',
                        l.action || '',
                        l.entity || '',
                        l.entityId || '',
                        (l.details || '').replace(/"/g, '""'),
                        l.ipAddress || '',
                      ]);
                      const csv = [headers.join(','), ...rows.map((r) => r.map((c) => `"${c}"`).join(','))].join('\n');
                      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `frosttech-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    style={{
                      padding: '0.6rem 1rem',
                      borderRadius: '10px',
                      border: 'none',
                      background: '#0284c7',
                      color: '#ffffff',
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-file-csv"></i>
                    Export CSV
                  </button>
                </div>
              </div>

              {/* Filters */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem', background: '#ffffff', padding: '1rem', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <div style={{ flex: '1 1 240px', display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="text"
                    placeholder="Search actor, details, entity ID..."
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') fetchAuditLogs(); }}
                    style={{
                      flex: 1,
                      padding: '0.55rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      color: '#0f172a',
                    }}
                  />
                  <button
                    type="button"
                    onClick={fetchAuditLogs}
                    style={{
                      padding: '0.55rem 0.9rem',
                      borderRadius: '8px',
                      border: 'none',
                      background: '#0f172a',
                      color: '#ffffff',
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                    }}
                  >
                    Search
                  </button>
                </div>

                <select
                  value={auditEntityFilter}
                  onChange={(e) => setAuditEntityFilter(e.target.value)}
                  style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', color: '#0f172a', background: '#ffffff' }}
                >
                  <option value="">All Entities</option>
                  <option value="User">User / Auth</option>
                  <option value="Product">Product / Inventory</option>
                  <option value="Order">Order</option>
                  <option value="Dispatch">Dispatch</option>
                </select>

                <select
                  value={auditActionFilter}
                  onChange={(e) => setAuditActionFilter(e.target.value)}
                  style={{ padding: '0.55rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', color: '#0f172a', background: '#ffffff' }}
                >
                  <option value="">All Actions</option>
                  <option value="LOGIN">LOGIN</option>
                  <option value="LOGIN_FAILED">LOGIN_FAILED</option>
                  <option value="SIGNUP">SIGNUP</option>
                  <option value="LOGOUT">LOGOUT</option>
                  <option value="CREATE">CREATE</option>
                  <option value="UPDATE">UPDATE</option>
                  <option value="DELETE">DELETE</option>
                </select>
              </div>

              {/* Logs Table */}
              <div style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                        <th style={{ padding: '0.85rem 1rem', fontWeight: 700 }}>Timestamp</th>
                        <th style={{ padding: '0.85rem 1rem', fontWeight: 700 }}>Actor</th>
                        <th style={{ padding: '0.85rem 1rem', fontWeight: 700 }}>Action</th>
                        <th style={{ padding: '0.85rem 1rem', fontWeight: 700 }}>Entity</th>
                        <th style={{ padding: '0.85rem 1rem', fontWeight: 700 }}>Details</th>
                        <th style={{ padding: '0.85rem 1rem', fontWeight: 700 }}>IP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLoading ? (
                        <tr>
                          <td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                            <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: '8px' }}></i>
                            Loading audit logs...
                          </td>
                        </tr>
                      ) : auditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                            No audit log entries found yet.
                          </td>
                        </tr>
                      ) : (
                        auditLogs.map((log) => {
                          const actionColor =
                            log.action === 'CREATE' || log.action === 'SIGNUP'
                              ? { bg: '#dcfce7', text: '#166534' }
                              : log.action === 'DELETE' || log.action === 'LOGIN_FAILED'
                              ? { bg: '#fee2e2', text: '#991b1b' }
                              : log.action === 'UPDATE'
                              ? { bg: '#fef3c7', text: '#92400e' }
                              : log.action === 'LOGIN'
                              ? { bg: '#e0f2fe', text: '#075985' }
                              : { bg: '#f1f5f9', text: '#334155' };
                          return (
                            <tr key={log.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '0.8rem 1rem', color: '#475569', whiteSpace: 'nowrap' }}>
                                {new Date(log.createdAt).toLocaleString()}
                              </td>
                              <td style={{ padding: '0.8rem 1rem' }}>
                                <div style={{ fontWeight: 600, color: '#0f172a' }}>{log.actorName}</div>
                                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                                  {log.actorRole}{log.actorEmail ? ` • ${log.actorEmail}` : ''}
                                </div>
                              </td>
                              <td style={{ padding: '0.8rem 1rem' }}>
                                <span style={{
                                  display: 'inline-block',
                                  padding: '0.22rem 0.6rem',
                                  borderRadius: '999px',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  background: actionColor.bg,
                                  color: actionColor.text,
                                }}>
                                  {log.action}
                                </span>
                              </td>
                              <td style={{ padding: '0.8rem 1rem', color: '#0f172a', fontWeight: 600 }}>
                                {log.entity}
                                {log.entityId && (
                                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontFamily: 'monospace' }}>
                                    {String(log.entityId).slice(0, 12)}
                                  </div>
                                )}
                              </td>
                              <td style={{ padding: '0.8rem 1rem', color: '#334155', maxWidth: '360px' }}>
                                {log.details}
                              </td>
                              <td style={{ padding: '0.8rem 1rem', color: '#64748b', fontFamily: 'monospace', fontSize: '0.78rem' }}>
                                {log.ipAddress || '—'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tab-complaints' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: '#0f172a' }}>
                    <i className="fa-solid fa-circle-exclamation" style={{ color: '#f59e0b', marginRight: '10px' }}></i>
                    Customer Complaints
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: '#64748b' }}>
                    Review customer complaints, post admin responses, and mark issues resolved.
                  </p>
                </div>
              </div>

              {adminComplaintsLoading ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>Loading complaints...</div>
              ) : adminComplaints.length === 0 ? (
                <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                  No customer complaints submitted yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {adminComplaints.map((c) => {
                    const replyVal = complaintReplyDrafts[c.id] ?? c.adminReply ?? '';
                    const badge =
                      c.status === 'Resolved'
                        ? { bg: '#dcfce7', color: '#166534' }
                        : c.status === 'In Review'
                        ? { bg: '#e0f2fe', color: '#075985' }
                        : { bg: '#fef3c7', color: '#92400e' };
                    return (
                      <div key={c.id} style={{ background: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 800, color: '#0f172a' }}>{c.complaintNo}</span>
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, background: '#e0f2fe', color: '#0284c7', padding: '2px 8px', borderRadius: '999px' }}>{c.category}</span>
                            <span style={{ fontSize: '0.82rem', color: '#475569', fontWeight: 600 }}>
                              {c.customerName}{c.customerEmail ? ` (${c.customerEmail})` : ''}
                            </span>
                            {c.referenceNo && <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Ref: {c.referenceNo}</span>}
                          </div>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '3px 10px', borderRadius: '999px', background: badge.bg, color: badge.color }}>
                            {c.status}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>{c.subject}</div>
                        <p style={{ margin: '0 0 0.75rem', fontSize: '0.88rem', color: '#334155', lineHeight: 1.5 }}>{c.message}</p>
                        {(c.assignedTechName || c.scheduledDate) && (
                          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                            {c.assignedTechName && (
                              <span style={{ fontSize: '0.78rem', fontWeight: 700, background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', padding: '3px 10px', borderRadius: '999px' }}>
                                <i className="fa-solid fa-user-gear" style={{ marginRight: '5px' }}></i>
                                Assigned Tech: {c.assignedTechName}
                              </span>
                            )}
                            {c.scheduledDate && (
                              <span style={{ fontSize: '0.78rem', fontWeight: 700, background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', padding: '3px 10px', borderRadius: '999px' }}>
                                <i className="fa-solid fa-calendar-day" style={{ marginRight: '5px' }}></i>
                                Inspection Date: {c.scheduledDate}
                              </span>
                            )}
                          </div>
                        )}
                        {c.imageUrl && (
                          <div style={{ marginBottom: '0.75rem' }}>
                            <a href={c.imageUrl} target="_blank" rel="noopener noreferrer">
                              <img
                                src={c.imageUrl}
                                alt={`Complaint ${c.complaintNo}`}
                                style={{ maxHeight: '160px', borderRadius: '10px', border: '1px solid #cbd5e1', objectFit: 'cover' }}
                              />
                            </a>
                          </div>
                        )}

                        {(!c.adminReply || complaintEditingReply[c.id]) ? (
                          <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
                            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0284c7', marginBottom: '0.45rem' }}>
                              Step 1: Send Reply to Customer (unlocks Technician Assignment &amp; Scheduling)
                            </div>
                            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
                              <input
                                type="text"
                                placeholder="Write an admin response to the customer..."
                                value={replyVal}
                                onChange={(e) => setComplaintReplyDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                                style={{ flex: '1 1 260px', padding: '0.5rem 0.8rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.86rem', color: '#0f172a' }}
                              />
                              <select
                                value={c.status}
                                onChange={async (e) => {
                                  const nextStatus = e.target.value;
                                  const res = await fetch('/api/complaints', {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ id: c.id, status: nextStatus, adminReply: replyVal }),
                                  });
                                  if (res.ok) {
                                    const updated = await res.json();
                                    setAdminComplaints((prev) => prev.map((item) => (item.id === c.id ? updated : item)));
                                  } else {
                                    const err = await res.json().catch(() => ({}));
                                    showAlert({ title: 'Update Failed', message: err.error || 'Could not update status.', type: 'error' });
                                  }
                                }}
                                style={{ padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', color: '#0f172a', background: '#ffffff' }}
                              >
                                <option value="Pending">Pending</option>
                                <option value="In Review">In Review</option>
                                <option value="Resolved">Resolved</option>
                              </select>
                              <button
                                type="button"
                                disabled={complaintSavingId === c.id}
                                onClick={async () => {
                                  if (!replyVal.trim()) {
                                    showAlert({ title: 'Reply Required', message: 'Please type a reply message before proceeding to technician assignment.', type: 'warning' });
                                    return;
                                  }
                                  setComplaintSavingId(c.id);
                                  try {
                                    const res = await fetch('/api/complaints', {
                                      method: 'PATCH',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({
                                        id: c.id,
                                        status: c.status === 'Pending' ? 'In Review' : c.status,
                                        adminReply: replyVal.trim(),
                                      }),
                                    });
                                    if (res.ok) {
                                      const updated = await res.json();
                                      setAdminComplaints((prev) => prev.map((item) => (item.id === c.id ? updated : item)));
                                      setComplaintEditingReply((prev) => ({ ...prev, [c.id]: false }));
                                      showAlert({ title: 'Reply Sent', message: 'Now assign a technician and schedule an inspection date.', type: 'success' });
                                    } else {
                                      const err = await res.json().catch(() => ({}));
                                      showAlert({ title: 'Save Failed', message: err.error || 'Could not save reply.', type: 'error' });
                                    }
                                  } finally {
                                    setComplaintSavingId(null);
                                  }
                                }}
                                style={{ padding: '0.5rem 0.95rem', borderRadius: '8px', border: 'none', background: '#0284c7', color: '#ffffff', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer' }}
                              >
                                {complaintSavingId === c.id ? 'Sending...' : 'Send Reply & Assign Tech'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.75rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.6rem 0.85rem', marginBottom: '0.75rem' }}>
                              <div style={{ fontSize: '0.84rem', color: '#334155' }}>
                                <strong style={{ color: '#0284c7', marginRight: '6px' }}>Admin Reply:</strong>
                                {c.adminReply}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <select
                                  value={c.status}
                                  onChange={async (e) => {
                                    const nextStatus = e.target.value;
                                    const res = await fetch('/api/complaints', {
                                      method: 'PATCH',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({ id: c.id, status: nextStatus }),
                                    });
                                    if (res.ok) {
                                      const updated = await res.json();
                                      setAdminComplaints((prev) => prev.map((item) => (item.id === c.id ? updated : item)));
                                    } else {
                                      const err = await res.json().catch(() => ({}));
                                      showAlert({ title: 'Update Failed', message: err.error || 'Could not update status.', type: 'error' });
                                    }
                                  }}
                                  style={{ padding: '0.35rem 0.6rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem', color: '#0f172a', background: '#ffffff' }}
                                >
                                  <option value="Pending">Pending</option>
                                  <option value="In Review">In Review</option>
                                  <option value="Resolved">Resolved</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => setComplaintEditingReply((prev) => ({ ...prev, [c.id]: true }))}
                                  style={{ padding: '0.35rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontWeight: 600, fontSize: '0.78rem', cursor: 'pointer' }}
                                >
                                  Edit Reply
                                </button>
                              </div>
                            </div>

                            {/* Step 2: Assign Technician & Schedule Inspection Date */}
                            {(c.assignedTechName || c.scheduledDate) && !complaintEditingAssign[c.id] ? (
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '0.65rem 0.85rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', fontSize: '0.84rem', color: '#166534' }}>
                                  <span style={{ fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                                    <i className="fa-solid fa-circle-check"></i> Assigned &amp; Scheduled:
                                  </span>
                                  {c.assignedTechName && <strong>{c.assignedTechName}</strong>}
                                  {c.scheduledDate && <span>• Inspection Date: <strong>{c.scheduledDate}</strong></span>}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setComplaintEditingAssign((prev) => ({ ...prev, [c.id]: true }))}
                                  style={{ padding: '0.35rem 0.75rem', borderRadius: '8px', border: '1px solid #86efac', background: '#ffffff', color: '#166534', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
                                >
                                  Reassign / Reschedule
                                </button>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '10px', padding: '0.7rem 0.85rem' }}>
                                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0369a1' }}>
                                  <i className="fa-solid fa-user-gear" style={{ marginRight: '6px' }}></i>
                                  Step 2 — Assign Tech &amp; Schedule:
                                </span>
                                <select
                                  value={complaintTechDrafts[c.id] ?? c.assignedTechId ?? ''}
                                  onChange={(e) => setComplaintTechDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                                  style={{ padding: '0.45rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.83rem', color: '#0f172a', background: '#ffffff', minWidth: '190px' }}
                                >
                                  <option value="">-- Select Technician --</option>
                                  {technicians.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.firstName} {t.lastName}{t.techRank ? ` (${t.techRank})` : ''}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="date"
                                  value={complaintDateDrafts[c.id] ?? c.scheduledDate ?? ''}
                                  onChange={(e) => setComplaintDateDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                                  style={{ padding: '0.42rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.83rem', color: '#0f172a', background: '#ffffff' }}
                                />
                                <button
                                  type="button"
                                  disabled={complaintSavingId === c.id}
                                  onClick={async () => {
                                    const techId = complaintTechDrafts[c.id] ?? c.assignedTechId ?? '';
                                    const schedDate = complaintDateDrafts[c.id] ?? c.scheduledDate ?? '';
                                    const techObj = technicians.find((t) => String(t.id) === String(techId));
                                    const techName = techObj ? `${techObj.firstName} ${techObj.lastName}`.trim() : (c.assignedTechName || '');
                                    if (!techId && !schedDate) {
                                      showAlert({ title: 'Select Details', message: 'Please choose a technician and/or inspection date.', type: 'warning' });
                                      return;
                                    }
                                    setComplaintSavingId(c.id);
                                    try {
                                      const res = await fetch('/api/complaints', {
                                        method: 'PATCH',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({
                                          id: c.id,
                                          assignedTechId: techId || null,
                                          assignedTechName: techName || null,
                                          scheduledDate: schedDate || null,
                                          status: c.status === 'Pending' ? 'In Review' : c.status,
                                        }),
                                      });
                                      if (res.ok) {
                                        const updated = await res.json();
                                        setAdminComplaints((prev) => prev.map((item) => (item.id === c.id ? updated : item)));
                                        setComplaintEditingAssign((prev) => ({ ...prev, [c.id]: false }));
                                        showAlert({ title: 'Technician Assigned', message: `${techName || 'Technician'} scheduled for ${schedDate || 'inspection'}.`, type: 'success' });
                                      } else {
                                        const err = await res.json().catch(() => ({}));
                                        showAlert({ title: 'Assignment Failed', message: err.error || 'Could not assign technician.', type: 'error' });
                                      }
                                    } catch (err) {
                                      console.error('Complaint assign error:', err);
                                      showAlert({ title: 'Assignment Failed', message: 'Network error while assigning technician. Please try again.', type: 'error' });
                                    } finally {
                                      setComplaintSavingId(null);
                                    }
                                  }}
                                  style={{ padding: '0.45rem 0.95rem', borderRadius: '8px', border: 'none', background: '#052e80', color: '#ffffff', fontWeight: 700, fontSize: '0.83rem', cursor: 'pointer' }}
                                >
                                  {complaintSavingId === c.id ? 'Saving...' : 'Assign & Schedule'}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* OFFICIAL RECEIPT MODAL */}
      <ReceiptModal
        isOpen={isAdminReceiptOpen}
        onClose={() => setIsAdminReceiptOpen(false)}
        receipt={adminReceiptData}
      />

      {/* MODAL: GCASH PAYMENT QR SETTINGS */}
      {isGcashSettingsOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div style={{ background: '#ffffff', borderRadius: '18px', width: '100%', maxWidth: '480px', padding: '1.5rem', boxShadow: '0 24px 48px rgba(0,0,0,0.2)', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#052e80', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-qrcode" style={{ color: '#0284c7' }}></i>
                GCash Payment QR Settings
              </h3>
              <button type="button" onClick={() => setIsGcashSettingsOpen(false)} style={{ background: 'none', border: 'none', fontSize: '1.4rem', cursor: 'pointer', color: '#94a3b8' }}>&times;</button>
            </div>

            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '1rem', background: '#f8fafc', padding: '0.9rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <img
                src={gcashSettingsDraft.gcashQrUrl || '/gcash-qr.svg'}
                alt="Current GCash QR"
                style={{ width: '110px', height: '110px', objectFit: 'contain', background: '#ffffff', borderRadius: '10px', border: '1px solid #cbd5e1', padding: '6px', flexShrink: 0 }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>QR Code Image</div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '0.5rem 0.85rem', borderRadius: '8px', border: '1.5px dashed #0284c7', background: '#ffffff', color: '#0369a1', fontSize: '0.8rem', fontWeight: 700, cursor: uploadingGcashQr ? 'wait' : 'pointer' }}>
                  <i className={`fa-solid ${uploadingGcashQr ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`}></i>
                  {uploadingGcashQr ? 'Uploading...' : 'Upload New QR Image'}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingGcashQr}
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingGcashQr(true);
                      try {
                        const url = await compressAndUploadImage(file, 'general');
                        setGcashSettingsDraft((prev) => ({ ...prev, gcashQrUrl: url }));
                      } catch (err: any) {
                        showAlert({ title: 'Upload Failed', message: err?.message || 'Could not upload QR image.', type: 'error' });
                      } finally {
                        setUploadingGcashQr(false);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
                <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '6px' }}>
                  Shown on Buy Now, Service Booking, and Installment payment screens.
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>GCash Account Name</label>
                <input
                  type="text"
                  value={gcashSettingsDraft.gcashAccountName}
                  onChange={(e) => setGcashSettingsDraft((prev) => ({ ...prev, gcashAccountName: e.target.value }))}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.86rem', color: '#0f172a' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>GCash Mobile Number</label>
                <input
                  type="text"
                  value={gcashSettingsDraft.gcashMobile}
                  onChange={(e) => setGcashSettingsDraft((prev) => ({ ...prev, gcashMobile: e.target.value }))}
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.86rem', color: '#0f172a' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setIsGcashSettingsOpen(false)}
                style={{ padding: '0.55rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#334155', fontWeight: 600, fontSize: '0.84rem', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingGcashSettings || uploadingGcashQr}
                onClick={async () => {
                  setSavingGcashSettings(true);
                  try {
                    const res = await fetch('/api/payment-settings', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(gcashSettingsDraft),
                    });
                    if (res.ok) {
                      const updated = await res.json();
                      setGcashSettingsDraft({
                        gcashQrUrl: updated.gcashQrUrl,
                        gcashAccountName: updated.gcashAccountName,
                        gcashMobile: updated.gcashMobile,
                      });
                      setIsGcashSettingsOpen(false);
                      showAlert({ title: 'Saved', message: 'GCash QR code and account details updated across customer checkout and installment portals.', type: 'success' });
                    } else {
                      const err = await res.json().catch(() => ({}));
                      showAlert({ title: 'Save Failed', message: err.error || 'Could not save GCash settings.', type: 'error' });
                    }
                  } finally {
                    setSavingGcashSettings(false);
                  }
                }}
                style={{ padding: '0.55rem 1.15rem', borderRadius: '8px', border: 'none', background: '#052e80', color: '#ffffff', fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer' }}
              >
                {savingGcashSettings ? 'Saving...' : 'Save GCash Settings'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD PRODUCT (WITH 3-4 IMAGES, HP, SEPARATED MODEL & DESCRIPTION, AUTO BRAND NEW) */}
      {isAddProductModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setIsAddProductModalOpen(false)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '620px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '2rem',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.8rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a', fontWeight: 800 }}>
                <i className="fa-solid fa-plus-circle" style={{ color: '#0284c7', marginRight: '8px' }}></i> Add New Inventory Item
              </h3>
              <button onClick={() => setIsAddProductModalOpen(false)} style={{ background: 'none', border: 'none', fontSize: '1.4rem', cursor: 'pointer', color: '#94a3b8' }}>&times;</button>
            </div>

            {/* CATEGORIZE BUTTONS: AIR CONDITIONERS VS SPARE PARTS */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                Item Classification *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', background: '#f1f5f9', padding: '5px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <button
                  type="button"
                  onClick={() => setAddItemType('AC')}
                  style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '9px',
                    border: addItemType === 'AC' ? '2px solid #0284c7' : '1px solid transparent',
                    background: addItemType === 'AC' ? '#ffffff' : 'transparent',
                    color: addItemType === 'AC' ? '#0284c7' : '#64748b',
                    fontWeight: 800,
                    fontSize: '0.92rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: addItemType === 'AC' ? '0 2px 8px rgba(2, 132, 199, 0.18)' : 'none',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <i className="fa-solid fa-snowflake" style={{ fontSize: '1.05rem', color: addItemType === 'AC' ? '#0284c7' : '#94a3b8' }}></i>
                  Air Conditioners (AC)
                </button>
                <button
                  type="button"
                  onClick={() => setAddItemType('SparePart')}
                  style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '9px',
                    border: addItemType === 'SparePart' ? '2px solid #0284c7' : '1px solid transparent',
                    background: addItemType === 'SparePart' ? '#ffffff' : 'transparent',
                    color: addItemType === 'SparePart' ? '#0284c7' : '#64748b',
                    fontWeight: 800,
                    fontSize: '0.92rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: addItemType === 'SparePart' ? '0 2px 8px rgba(2, 132, 199, 0.18)' : 'none',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <i className="fa-solid fa-screwdriver-wrench" style={{ fontSize: '1.05rem', color: addItemType === 'SparePart' ? '#0284c7' : '#94a3b8' }}></i>
                  Spare Parts & Materials
                </button>
              </div>
            </div>

            <form onSubmit={handleAddProductSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600, color: '#334155' }}>SKU Code *</label>
                    <button
                      type="button"
                      onClick={() => {
                        const prefix = addItemType === 'AC' ? 'AC' : 'PRT';
                        let candidate = '';
                        do {
                          candidate = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
                        } while (inventory.some((i) => i.sku?.toUpperCase() === candidate));
                        setNewProductSku(candidate);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#0284c7',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      <i className="fa-solid fa-wand-magic-sparkles" style={{ marginRight: '3px' }}></i> Auto-generate
                    </button>
                  </div>
                  <input
                    type="text"
                    name="sku"
                    required
                    value={newProductSku}
                    onChange={(e) => setNewProductSku(e.target.value)}
                    placeholder={addItemType === 'AC' ? "e.g. AC-PAN-15" : "e.g. PART-CAP-45UF"}
                    style={{
                      width: '100%',
                      padding: '0.75rem 0.9rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#0f172a',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      outline: 'none',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Brand *</label>
                  <input
                    type="text"
                    name="brand"
                    list="admin-brand-list"
                    required
                    placeholder={addItemType === 'AC' ? "e.g. Carrier, Panasonic, Daikin" : "e.g. Carrier Genuine, Copeland"}
                    style={{
                      width: '100%',
                      padding: '0.75rem 0.9rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#0f172a',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      outline: 'none',
                    }}
                  />
                  <datalist id="admin-brand-list">
                    {brands.map((b) => (
                      <option key={b.id} value={b.name} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                  {addItemType === 'AC' ? 'Model Name (AC Unit) *' : 'Part Name / Model *'}
                </label>
                <input
                  type="text"
                  name="model"
                  required
                  placeholder={addItemType === 'AC' ? "e.g. Aura Inverter 1.5 HP Split Type" : "e.g. Dual Run Capacitor 45+5uF 450V"}
                  style={{
                    width: '100%',
                    padding: '0.75rem 0.9rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    {addItemType === 'AC' ? 'AC Category *' : 'Spare Part Category *'}
                  </label>
                  <select
                    name="category"
                    required
                    style={{
                      width: '100%',
                      padding: '0.75rem 0.9rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#0f172a',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      outline: 'none',
                    }}
                  >
                    {addItemType === 'AC' ? (
                      <>
                        <option value="Split Type Inverter" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Split Type Inverter</option>
                        <option value="Window Type" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Window Type</option>
                        <option value="Floor Standing" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Floor Standing</option>
                        <option value="Cassette / Ceiling" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Cassette / Ceiling</option>
                        <option value="Portable AC" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Portable AC</option>
                      </>
                    ) : (
                      <>
                        <option value="Spare Parts" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>General Spare Parts</option>
                        <option value="Compressor" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Compressor</option>
                        <option value="Capacitor" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Capacitor</option>
                        <option value="Fan Motor & Blade" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Fan Motor & Blade</option>
                        <option value="Copper Tube & Insulation" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Copper Tube & Insulation</option>
                        <option value="Refrigerant & Freon" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Refrigerant & Freon</option>
                        <option value="Filter & Accessories" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Filter & Accessories</option>
                        <option value="Parts & Accessories" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>Other Parts & Accessories</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
                    {addItemType === 'AC' ? 'Cooling Capacity (HP) *' : 'Capacity / HP'}
                  </label>
                  {addItemType === 'AC' ? (
                    <select
                      name="horsepower"
                      style={{
                        width: '100%',
                        padding: '0.75rem 0.9rem',
                        borderRadius: '8px',
                        border: '1.5px solid #cbd5e1',
                        backgroundColor: '#ffffff',
                        color: '#0f172a',
                        fontWeight: 600,
                        fontSize: '0.9rem',
                        outline: 'none',
                      }}
                    >
                      <option value="0.75 HP" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>0.75 HP</option>
                      <option value="1.0 HP" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>1.0 HP</option>
                      <option value="1.5 HP" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>1.5 HP</option>
                      <option value="2.0 HP" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>2.0 HP</option>
                      <option value="2.5 HP" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>2.5 HP</option>
                      <option value="3.0 HP" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>3.0 HP</option>
                      <option value="4.0 HP" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>4.0 HP</option>
                      <option value="5.0 HP" style={{ color: '#0f172a', backgroundColor: '#ffffff' }}>5.0 HP</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      name="horsepower"
                      readOnly
                      value="N/A - Spare Part"
                      style={{
                        width: '100%',
                        padding: '0.75rem 0.9rem',
                        borderRadius: '8px',
                        border: '1.5px solid #e2e8f0',
                        backgroundColor: '#f8fafc',
                        color: '#64748b',
                        fontWeight: 600,
                        fontSize: '0.9rem',
                        cursor: 'not-allowed',
                        outline: 'none',
                      }}
                    />
                  )}
                </div>
              </div>

              {addItemType === 'AC' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>Unit Condition *</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    {(['Brand New', 'Second Hand'] as const).map((cond) => (
                      <button
                        key={cond}
                        type="button"
                        onClick={() => setAddAcCondition(cond)}
                        style={{
                          padding: '0.65rem 0.9rem',
                          borderRadius: '8px',
                          border: addAcCondition === cond ? '2px solid #0284c7' : '1.5px solid #cbd5e1',
                          background: addAcCondition === cond ? '#e0f2fe' : '#ffffff',
                          color: addAcCondition === cond ? '#0284c7' : '#475569',
                          fontWeight: 700,
                          fontSize: '0.88rem',
                          cursor: 'pointer',
                        }}
                      >
                        {cond === 'Brand New' ? '✨ Brand New' : '♻️ Second Hand'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Item Description *</label>
                <textarea
                  name="description"
                  required
                  placeholder={addItemType === 'AC' ? "Detailed specifications, energy rating, inverter technology, and features..." : "Part compatibility, voltage, specs, and materials..."}
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '0.75rem 0.9rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    fontWeight: 500,
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Stock Quantity</label>
                  <input
                    type="number"
                    name="stock"
                    defaultValue={10}
                    min={0}
                    style={{
                      width: '100%',
                      padding: '0.75rem 0.9rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#0f172a',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      outline: 'none',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>Price (₱) *</label>
                  <input
                    type="number"
                    name="price"
                    step="0.01"
                    required
                    placeholder={addItemType === 'AC' ? "e.g. 25,000" : "e.g. 1,500"}
                    style={{
                      width: '100%',
                      padding: '0.75rem 0.9rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      backgroundColor: '#ffffff',
                      color: '#0f172a',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>

              {/* 3 to 4 Images Upload Section */}
              <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                    <i className="fa-solid fa-images" style={{ color: '#0284c7', marginRight: '6px' }}></i> Product Images (3 - 4 photos)
                  </label>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{newProductImages.length} of 4 selected</span>
                </div>

                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleImageUpload}
                  disabled={newProductImages.length >= 4 || isUploadingImages}
                  style={{ marginBottom: '10px' }}
                />

                {isUploadingImages && <p style={{ fontSize: '0.8rem', color: '#0284c7' }}>Processing image compression...</p>}

                {/* Thumbnails preview */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                  {newProductImages.map((imgSrc, idx) => (
                    <div key={idx} style={{ position: 'relative', width: '100%', height: '80px', borderRadius: '8px', overflow: 'hidden', border: '1px solid #cbd5e1' }}>
                      <img src={imgSrc} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        style={{
                          position: 'absolute',
                          top: '3px',
                          right: '3px',
                          background: 'rgba(239, 68, 68, 0.9)',
                          color: 'white',
                          border: 'none',
                          borderRadius: '50%',
                          width: '20px',
                          height: '20px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.7rem',
                        }}
                      >
                        &times;
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.8rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setIsAddProductModalOpen(false)} className="btn btn-secondary" style={{ flex: 1, padding: '0.75rem' }}>
                  Cancel
                </button>
                <button type="submit" disabled={isUploadingImages} className="btn" style={{ flex: 1, padding: '0.75rem', fontWeight: 800, opacity: isUploadingImages ? 0.5 : 1 }}>
                  {addItemType === 'AC' ? `Save & Publish ${addAcCondition} AC` : 'Save & Add Spare Part'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VIEW ITEM DESCRIPTION (EYE ICON) */}
      {viewingItem && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setViewingItem(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '550px',
              padding: '2rem',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.8rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a', fontWeight: 800 }}>
                {viewingItem.brand} {viewingItem.model}
              </h3>
              <button onClick={() => setViewingItem(null)} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}>&times;</button>
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              {(() => {
                const allImages: string[] = (
                  viewingItem.images && viewingItem.images.length > 0
                    ? viewingItem.images
                    : [viewingItem.image || '/hero-bg.png']
                ).filter((img): img is string => Boolean(img));
                const currentImg: string = allImages[viewingImageIndex] || allImages[0] || '/hero-bg.png';
                return (
                  <div>
                    <img
                      src={currentImg}
                      alt={viewingItem.model}
                      style={{ width: '100%', height: '180px', objectFit: 'contain', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}
                    />
                    {allImages.length > 1 && (
                      <div style={{ display: 'flex', gap: '8px', marginTop: '8px', justifyContent: 'center' }}>
                        {allImages.map((img: string, idx: number) => (
                          <img
                            key={idx}
                            src={img}
                            alt=""
                            onClick={() => setViewingImageIndex(idx)}
                            style={{
                              width: '45px',
                              height: '45px',
                              objectFit: 'cover',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              border: viewingImageIndex === idx ? '2px solid #0284c7' : '1px solid #cbd5e1',
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem', background: '#f8fafc', padding: '1rem', borderRadius: '10px', marginBottom: '1.25rem', fontSize: '0.88rem' }}>
              <div><strong>SKU:</strong> {viewingItem.sku}</div>
              <div><strong>Category:</strong> {viewingItem.category}</div>
              <div><strong>Horsepower:</strong> {viewingItem.horsepower || 'N/A'}</div>
              <div><strong>Price:</strong> ₱{viewingItem.price.toLocaleString()}</div>
              <div><strong>Stock On Hand:</strong> {viewingItem.stock}</div>
              <div><strong>Condition:</strong> Brand New</div>
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>Description</label>
              <p style={{ margin: 0, fontSize: '0.9rem', color: '#334155', lineHeight: 1.5, background: '#ffffff', padding: '0.8rem', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                {viewingItem.description || 'Brand new genuine cooling unit equipped with inverter technology for quiet, energy-saving performance.'}
              </p>
            </div>

            {/* Apply Discount Section */}
            <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 800, color: '#072a6b', marginBottom: '0.5rem' }}>
                <i className="fa-solid fa-tags" style={{ color: '#0284c7', marginRight: '6px' }}></i>
                Apply Discount (Inventory &amp; Storefront)
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="number"
                  min={1}
                  max={99}
                  placeholder="Discount % (e.g. 10)"
                  value={discountPercentInput}
                  onChange={(e) => setDiscountPercentInput(e.target.value)}
                  style={{
                    flex: '1 1 130px',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.86rem',
                    color: '#0f172a',
                    background: '#ffffff',
                  }}
                />
                <button
                  type="button"
                  disabled={isApplyingDiscount || !discountPercentInput}
                  onClick={async () => {
                    const pct = Number(discountPercentInput);
                    if (isNaN(pct) || pct <= 0 || pct >= 100) {
                      showAlert({ title: 'Invalid Discount', message: 'Enter a discount percentage between 1 and 99.', type: 'warning' });
                      return;
                    }
                    setIsApplyingDiscount(true);
                    try {
                      const res = await fetch('/api/inventory', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: viewingItem.id, discountPercent: pct }),
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error || 'Failed to apply discount');
                      setViewingItem(data);
                      setInventory((prev) => prev.map((it) => (it.id === data.id ? data : it)));
                      setDiscountPercentInput('');
                      showAlert({ title: 'Discount Applied', message: `${pct}% discount applied! New price: ₱${Number(data.price).toLocaleString()}`, type: 'success' });
                    } catch (err: any) {
                      showAlert({ title: 'Error', message: err.message || 'Failed to apply discount.', type: 'error' });
                    } finally {
                      setIsApplyingDiscount(false);
                    }
                  }}
                  style={{
                    padding: '0.55rem 0.9rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#0284c7',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                    opacity: isApplyingDiscount || !discountPercentInput ? 0.6 : 1,
                  }}
                >
                  Apply Discount
                </button>
                <button
                  type="button"
                  disabled={isApplyingDiscount}
                  onClick={async () => {
                    setIsApplyingDiscount(true);
                    try {
                      const res = await fetch('/api/inventory', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: viewingItem.id, removeDiscount: true }),
                      });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data.error || 'Failed to remove discount');
                      setViewingItem(data);
                      setInventory((prev) => prev.map((it) => (it.id === data.id ? data : it)));
                      showAlert({ title: 'Discount Removed', message: `Restored price to ₱${Number(data.price).toLocaleString()}.`, type: 'success' });
                    } catch (err: any) {
                      showAlert({ title: 'Error', message: err.message || 'Failed to remove discount.', type: 'error' });
                    } finally {
                      setIsApplyingDiscount(false);
                    }
                  }}
                  style={{
                    padding: '0.55rem 0.8rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#475569',
                    fontWeight: 600,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  Reset Price
                </button>
              </div>
              {discountPercentInput && Number(discountPercentInput) > 0 && Number(discountPercentInput) < 100 && (
                <div style={{ marginTop: '6px', fontSize: '0.78rem', color: '#0369a1', fontWeight: 600 }}>
                  Preview discounted price: ₱{(Math.round(viewingItem.price * (1 - Number(discountPercentInput) / 100) * 100) / 100).toLocaleString()}
                </div>
              )}
            </div>

            {/* Item Actions: Restock & Delete */}
            <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <button
                type="button"
                onClick={() => handleRestock(viewingItem)}
                style={{
                  flex: 1,
                  padding: '0.65rem 1rem',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  color: '#0f172a',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <i className="fa-solid fa-plus" style={{ color: '#0284c7' }}></i> Restock ({viewingItem.stock} in stock)
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = viewingItem;
                  const proceed = await confirm({ title: 'Delete Item', message: `Delete ${target.brand} ${target.model}?`, type: 'warning', confirmText: 'Delete' });
                  if (proceed) {
                    const res = await fetch(`/api/inventory?id=${target.id}`, { method: 'DELETE' });
                    if (res.ok) {
                      setInventory((prev) => prev.filter((i) => i.id !== target.id));
                      setViewingItem(null);
                      showAlert({ title: 'Deleted', message: `${target.brand} ${target.model} has been removed from inventory.`, type: 'success' });
                    }
                  }
                }}
                style={{
                  padding: '0.65rem 1rem',
                  borderRadius: '10px',
                  border: '1px solid #fecaca',
                  background: '#fee2e2',
                  color: '#dc2626',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <i className="fa-solid fa-trash"></i> Delete
              </button>
            </div>

            <button onClick={() => setViewingItem(null)} className="btn btn-secondary" style={{ width: '100%' }}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* MODAL: MANAGE BRANDS (DYNAMIC STOREFRONT & INVENTORY BRANDS) */}
      {isBrandsModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setIsBrandsModalOpen(false); }}
        >
          <div style={{ background: '#ffffff', borderRadius: '18px', maxWidth: '560px', width: '100%', maxHeight: '88vh', overflowY: 'auto', padding: '1.75rem', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>Manage Storefront Brands</h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                  Brands added here appear dynamically in Shop by Top Brands, Filters, and Add Product.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBrandsModalOpen(false)}
                style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', width: '32px', height: '32px', cursor: 'pointer', color: '#475569' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Add New Brand Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newBrandName.trim()) return;
                setIsSavingBrand(true);
                try {
                  const res = await fetch('/api/brands', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      name: newBrandName.trim(),
                      displayName: newBrandName.trim().toUpperCase(),
                      logo: newBrandLogo || null,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data.error || 'Failed to add brand');
                  setBrands((prev) => [...prev, data]);
                  setNewBrandName('');
                  setNewBrandLogo('');
                  showAlert({ title: 'Brand Added', message: `"${data.name}" is now live on the storefront!`, type: 'success' });
                } catch (err: any) {
                  showAlert({ title: 'Error', message: err.message || 'Failed to add brand.', type: 'error' });
                } finally {
                  setIsSavingBrand(false);
                }
              }}
              style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem' }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '0.75rem', alignItems: 'end' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>New Brand Name *</label>
                  <input
                    type="text"
                    required
                    value={newBrandName}
                    onChange={(e) => setNewBrandName(e.target.value)}
                    placeholder="e.g. Daikin, Panasonic, LG"
                    style={{ width: '100%', padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.9rem', fontWeight: 600 }}
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSavingBrand || isUploadingBrandLogo || !newBrandName.trim()}
                  style={{
                    padding: '0.65rem 1.1rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#052e80',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                    opacity: isSavingBrand || isUploadingBrandLogo ? 0.6 : 1,
                  }}
                >
                  {isSavingBrand ? 'Saving...' : 'Add Brand'}
                </button>
              </div>

              <div style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '0.45rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px dashed #94a3b8',
                    background: '#ffffff',
                    color: '#334155',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <i className="fa-solid fa-image" style={{ color: '#0284c7' }}></i>
                  {isUploadingBrandLogo ? 'Uploading logo...' : newBrandLogo ? 'Change Logo' : 'Upload Logo (Optional)'}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    disabled={isUploadingBrandLogo}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setIsUploadingBrandLogo(true);
                      try {
                        const url = await compressAndUploadImage(file, 'products', 400);
                        setNewBrandLogo(url);
                      } catch (err: any) {
                        showAlert({ title: 'Upload Failed', message: err.message || 'Could not upload logo.', type: 'error' });
                      } finally {
                        setIsUploadingBrandLogo(false);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
                {newBrandLogo && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <img src={newBrandLogo} alt="Preview" style={{ height: '32px', borderRadius: '6px', border: '1px solid #cbd5e1', objectFit: 'contain', background: '#fff', padding: '2px' }} />
                    <button type="button" onClick={() => setNewBrandLogo('')} style={{ border: 'none', background: 'none', color: '#ef4444', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>Remove</button>
                  </div>
                )}
              </div>
            </form>

            {/* Existing Brands List */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '0.75rem' }}>
              {brands.map((b) => (
                <div key={b.id} style={{ border: '1px solid #e2e8f0', borderRadius: '10px', padding: '0.75rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', background: '#ffffff', position: 'relative' }}>
                  {b.logo ? (
                    <img src={b.logo} alt={b.name} style={{ height: '38px', maxWidth: '110px', objectFit: 'contain' }} />
                  ) : (
                    <div style={{ height: '38px', display: 'flex', alignItems: 'center', fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>{b.displayName || b.name}</div>
                  )}
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569' }}>{b.name}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirm({
                        title: 'Delete Brand',
                        message: `Remove "${b.name}" from Shop by Top Brands?`,
                        type: 'warning',
                        confirmText: 'Remove',
                      });
                      if (!ok) return;
                      try {
                        const res = await fetch(`/api/brands?id=${encodeURIComponent(b.id)}`, { method: 'DELETE' });
                        if (!res.ok) throw new Error('Failed to delete brand');
                        setBrands((prev) => prev.filter((item) => item.id !== b.id));
                      } catch (err: any) {
                        showAlert({ title: 'Error', message: err.message || 'Could not remove brand.', type: 'error' });
                      }
                    }}
                    style={{ fontSize: '0.72rem', color: '#ef4444', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', padding: '2px 8px', cursor: 'pointer', fontWeight: 600 }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: MANAGE SERVICE PRICES */}
      {isServicePricesModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setIsServicePricesModalOpen(false); }}
        >
          <div style={{ background: '#ffffff', borderRadius: '18px', maxWidth: '640px', width: '100%', maxHeight: '88vh', overflowY: 'auto', padding: '1.75rem', boxShadow: '0 25px 60px rgba(0,0,0,0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>Manage Service Prices</h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                  Changes sync live to Customer Service Booking and Technician Invoicing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsServicePricesModalOpen(false)}
                style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', width: '32px', height: '32px', cursor: 'pointer', color: '#475569' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Add New Service Form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const parsedPrice = Number(newServicePrice);
                if (!newServiceName.trim() || isNaN(parsedPrice) || parsedPrice < 0) return;
                setIsSavingServicePrice(true);
                try {
                  const res = await fetch('/api/service-prices', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      name: newServiceName.trim(),
                      price: parsedPrice,
                      category: newServiceCategory,
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data.error || 'Failed to add service');
                  setServicePrices((prev) => [...prev, data]);
                  setServicePriceDrafts((prev) => ({ ...prev, [data.id]: String(data.price) }));
                  setNewServiceName('');
                  setNewServicePrice('');
                  showAlert({ title: 'Service Added', message: `"${data.name}" (₱${Number(data.price).toLocaleString()}) added!`, type: 'success' });
                } catch (err: any) {
                  showAlert({ title: 'Error', message: err.message || 'Failed to add service.', type: 'error' });
                } finally {
                  setIsSavingServicePrice(false);
                }
              }}
              style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem', display: 'grid', gridTemplateColumns: '1fr 120px 120px auto', gap: '0.6rem', alignItems: 'end' }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>New Service Name *</label>
                <input
                  type="text"
                  required
                  value={newServiceName}
                  onChange={(e) => setNewServiceName(e.target.value)}
                  placeholder="e.g. Split AC Installation"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', fontWeight: 600 }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Price (₱) *</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  required
                  value={newServicePrice}
                  onChange={(e) => setNewServicePrice(e.target.value)}
                  placeholder="1500"
                  style={{ width: '100%', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', fontWeight: 600 }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Visible To</label>
                <select
                  value={newServiceCategory}
                  onChange={(e) => setNewServiceCategory(e.target.value as any)}
                  style={{ width: '100%', padding: '0.55rem 0.6rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem', fontWeight: 600 }}
                >
                  <option value="BOTH">Customer &amp; Tech</option>
                  <option value="CUSTOMER">Customer Only</option>
                  <option value="TECH">Technician Only</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={isSavingServicePrice}
                style={{ padding: '0.58rem 1rem', borderRadius: '8px', border: 'none', background: '#052e80', color: '#ffffff', fontWeight: 700, fontSize: '0.84rem', cursor: 'pointer' }}
              >
                Add
              </button>
            </form>

            {/* Editable Service Prices List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {servicePrices.map((sp) => (
                <div key={sp.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.65rem 0.9rem', border: '1px solid #e2e8f0', borderRadius: '10px', background: '#ffffff', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: '180px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a' }}>{sp.name}</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                      {sp.category === 'BOTH' ? 'Customer & Technician' : sp.category === 'CUSTOMER' ? 'Customer Portal' : 'Technician Portal'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontWeight: 700, color: '#475569' }}>₱</span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={servicePriceDrafts[sp.id] ?? String(sp.price)}
                      onChange={(e) => setServicePriceDrafts((prev) => ({ ...prev, [sp.id]: e.target.value }))}
                      style={{ width: '105px', padding: '0.45rem 0.6rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontWeight: 700, fontSize: '0.86rem', color: '#0f172a' }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const nextVal = Number(servicePriceDrafts[sp.id] ?? sp.price);
                      if (isNaN(nextVal) || nextVal < 0) return;
                      try {
                        const res = await fetch('/api/service-prices', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ id: sp.id, price: nextVal }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || 'Failed to update price');
                        setServicePrices((prev) => prev.map((item) => (item.id === sp.id ? { ...item, price: nextVal } : item)));
                        showAlert({ title: 'Price Updated', message: `"${sp.name}" is now ₱${nextVal.toLocaleString()}.`, type: 'success' });
                      } catch (err: any) {
                        showAlert({ title: 'Error', message: err.message || 'Could not update price.', type: 'error' });
                      }
                    }}
                    style={{ padding: '0.45rem 0.85rem', borderRadius: '8px', border: 'none', background: '#0284c7', color: '#ffffff', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirm({ title: 'Remove Service', message: `Delete "${sp.name}" from service prices?`, type: 'warning', confirmText: 'Delete' });
                      if (!ok) return;
                      const res = await fetch(`/api/service-prices?id=${encodeURIComponent(sp.id)}`, { method: 'DELETE' });
                      if (res.ok) {
                        setServicePrices((prev) => prev.filter((item) => item.id !== sp.id));
                      }
                    }}
                    style={{ padding: '0.45rem 0.65rem', borderRadius: '8px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
                  >
                    <i className="fa-solid fa-trash"></i>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ORDER DETAILS (EYE ICON) */}
      {selectedOrderDetails && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setSelectedOrderDetails(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '520px',
              padding: '2rem',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.8rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a', fontWeight: 800 }}>
                Order #{selectedOrderDetails.orderNo} Details
              </h3>
              <button onClick={() => setSelectedOrderDetails(null)} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}>&times;</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', fontSize: '0.9rem' }}>
              <div><strong>Customer Name:</strong> {selectedOrderDetails.name}</div>
              <div><strong>Item & Unit:</strong> {selectedOrderDetails.item}</div>
              <div><strong>Horsepower:</strong> {selectedOrderDetails.hp || '1.5 HP'}</div>
              <div><strong>Price:</strong> ₱{(selectedOrderDetails.price || 30000).toLocaleString()}</div>
              <div><strong>Payment Type:</strong> {selectedOrderDetails.payment}</div>
              <div><strong>Payment Status:</strong> {selectedOrderDetails.status === 'Completed' || selectedOrderDetails.hasDownpayment ? (selectedOrderDetails.payment?.toLowerCase().includes('cash') ? 'Paid on Delivery (Completed)' : 'Paid / Verified') : selectedOrderDetails.payment?.toLowerCase().includes('cash') ? 'Cash on Arrival (Upon Delivery)' : 'Pending Verification'}</div>
              <div><strong>Full Location:</strong> {selectedOrderDetails.location}</div>
            </div>

            <button onClick={() => setSelectedOrderDetails(null)} className="btn btn-secondary" style={{ width: '100%', marginTop: '1.5rem' }}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* MODAL: ADD USER (TECHNICIAN, CUSTOMER, ADMIN) */}
      {showAddUserModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setShowAddUserModal(false)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '540px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '2rem',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.8rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a', fontWeight: 800 }}>
                <i className="fa-solid fa-user-plus" style={{ color: '#0284c7', marginRight: '8px' }}></i> Add New User
              </h3>
              <button onClick={() => setShowAddUserModal(false)} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}>&times;</button>
            </div>

            <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>First Name *</label>
                  <input type="text" required value={newFirstName} onChange={(e) => setNewFirstName(e.target.value.replace(/[^A-Za-z\s'-]/g, ''))} placeholder="Letters only" style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Last Name *</label>
                  <input type="text" required value={newLastName} onChange={(e) => setNewLastName(e.target.value.replace(/[^A-Za-z\s'-]/g, ''))} placeholder="Letters only" style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: (newRole === 'TECHNICIAN' || isCustomRole) ? '1fr 1fr' : '1fr', gap: '0.8rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Role *</label>
                  <select value={newRole} onChange={(e) => { setNewRole(e.target.value as any); setIsCustomRole(false); }} style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                    <option value="CUSTOMER">Customer</option>
                    <option value="TECHNICIAN">Technician</option>
                    <option value="CLERK">Clerk / Staff</option>
                    <option value="ADMIN">Administrator</option>
                  </select>
                </div>
                {newRole === 'TECHNICIAN' && !isCustomRole && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Tech Rank</label>
                    <select value={newTechRank} onChange={(e) => setNewTechRank(e.target.value)} style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                      {TECH_RANKS.map((rank) => (
                        <option key={rank} value={rank}>{rank}</option>
                      ))}
                    </select>
                  </div>
                )}
                {isCustomRole && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Custom Role Title *</label>
                    <input
                      type="text"
                      value={newCustomRoleTitle}
                      onChange={(e) => setNewCustomRoleTitle(e.target.value)}
                      placeholder="e.g. Warehouse Manager"
                      style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                    />
                  </div>
                )}
              </div>
              {/* Custom Role Toggle */}
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.82rem', color: '#475569' }}>
                <input type="checkbox" checked={isCustomRole} onChange={(e) => setIsCustomRole(e.target.checked)} />
                <span>Assign a custom role title (overrides tech rank)</span>
              </label>

              {/* CI Officer Authorization Toggle for Technicians */}
              {newRole === 'TECHNICIAN' && (
                <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '10px', padding: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#166534', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-id-card-clip"></i> Credit Investigation (CI Officer) Feature
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#15803d', marginTop: '2px' }}>
                      Authorize technician to verify customer residence, KYC, &amp; installment applications
                    </div>
                  </div>
                  <label style={{ position: 'relative', display: 'inline-block', width: '40px', height: '22px', margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={newPermissions.includes('ci')}
                      onChange={() => setNewPermissions(togglePermission(newPermissions, 'ci'))}
                      style={{ opacity: 0, width: 0, height: 0 }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        cursor: 'pointer',
                        inset: 0,
                        backgroundColor: newPermissions.includes('ci') ? '#16a34a' : '#cbd5e1',
                        transition: '0.2s',
                        borderRadius: '22px',
                      }}
                    >
                      <span
                        style={{
                          position: 'absolute',
                          content: "''",
                          height: '16px',
                          width: '16px',
                          left: newPermissions.includes('ci') ? '21px' : '3px',
                          bottom: '3px',
                          backgroundColor: 'white',
                          transition: '0.2s',
                          borderRadius: '50%',
                        }}
                      />
                    </span>
                  </label>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Email Address *</label>
                <input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="user@frosttech.com" style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Phone Number</label>
                <input type="tel" inputMode="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value.replace(/[^0-9+\-\s()]/g, ''))} placeholder="+63 9XX XXX XXXX" style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Password *</label>
                <input type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimum 6 characters" style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1' }} />
              </div>

              {/* Feature Permissions */}
              {(newRole === 'TECHNICIAN' || newRole === 'ADMIN') && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '8px' }}>
                    <i className="fa-solid fa-key" style={{ color: '#0284c7', marginRight: '6px' }}></i>Feature Permissions
                  </label>
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.75rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    {FEATURE_PERMISSIONS.map((perm) => (
                      <label
                        key={perm.key}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 8px',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '0.8rem',
                          color: newPermissions.includes(perm.key) ? '#0f172a' : '#64748b',
                          background: newPermissions.includes(perm.key) ? '#e0f2fe' : 'transparent',
                          fontWeight: newPermissions.includes(perm.key) ? 600 : 400,
                          transition: 'all 0.15s',
                          border: newPermissions.includes(perm.key) ? '1px solid #7dd3fc' : '1px solid transparent',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={newPermissions.includes(perm.key)}
                          onChange={() => setNewPermissions(togglePermission(newPermissions, perm.key))}
                          style={{ accentColor: '#0284c7' }}
                        />
                        <i className={`fa-solid ${perm.icon}`} style={{ fontSize: '0.75rem', color: '#0284c7', width: '14px', textAlign: 'center' }}></i>
                        {perm.label}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.8rem', marginTop: '0.5rem' }}>
                <button type="button" onClick={() => setShowAddUserModal(false)} className="btn btn-secondary" style={{ flex: 1 }}>Cancel</button>
                <button type="submit" className="btn" style={{ flex: 1 }}>Create Account</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT USER (Role, Tech Rank, Permissions) */}
      {editingUser && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setEditingUser(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '540px',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '2rem',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.8rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a', fontWeight: 800 }}>
                  <i className="fa-solid fa-user-pen" style={{ color: '#0284c7', marginRight: '8px' }}></i> Edit User
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  {editingUser.firstName} {editingUser.lastName} &bull; {editingUser.email}
                </p>
              </div>
              <button onClick={() => setEditingUser(null)} style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: '#94a3b8' }}>&times;</button>
            </div>

            {/* User Info Card */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.85rem 1rem', marginBottom: '1.2rem', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '50%', background: 'linear-gradient(135deg, #052e80, #0b3080)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 800, fontSize: '1rem', flexShrink: 0 }}>
                {editingUser.firstName[0]}{editingUser.lastName[0]}
              </div>
              <div>
                <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.95rem' }}>{editingUser.firstName} {editingUser.lastName}</div>
                <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Joined {new Date(editingUser.createdAt).toLocaleDateString()}
                  {editingUser.phone ? ` • ${editingUser.phone}` : ''}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Role */}
              <div style={{ display: 'grid', gridTemplateColumns: (editRole === 'TECHNICIAN' || isEditCustomRole) ? '1fr 1fr' : '1fr', gap: '0.8rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                    <i className="fa-solid fa-shield-halved" style={{ color: '#0284c7', marginRight: '6px' }}></i>Role
                  </label>
                  <select value={editRole} onChange={(e) => { setEditRole(e.target.value as any); setIsEditCustomRole(false); }} style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                    <option value="CUSTOMER">Customer</option>
                    <option value="TECHNICIAN">Technician</option>
                    <option value="CLERK">Clerk / Staff</option>
                    <option value="ADMIN">Administrator</option>
                  </select>
                </div>

                {/* Tech Rank (only for technician) */}
                {editRole === 'TECHNICIAN' && !isEditCustomRole && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      <i className="fa-solid fa-ranking-star" style={{ color: '#0284c7', marginRight: '6px' }}></i>Tech Rank
                    </label>
                    <select value={editTechRank} onChange={(e) => setEditTechRank(e.target.value)} style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 600 }}>
                      {TECH_RANKS.map((rank) => (
                        <option key={rank} value={rank}>{rank}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Custom Role Title */}
                {isEditCustomRole && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                      <i className="fa-solid fa-user-tag" style={{ color: '#0284c7', marginRight: '6px' }}></i>Custom Role Title *
                    </label>
                    <input
                      type="text"
                      value={editCustomRoleTitle}
                      onChange={(e) => setEditCustomRoleTitle(e.target.value)}
                      placeholder="e.g. Warehouse Manager"
                      style={{ width: '100%', padding: '0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontWeight: 600 }}
                    />
                  </div>
                )}
              </div>

              {/* Custom Role Toggle */}
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.82rem', color: '#475569' }}>
                <input type="checkbox" checked={isEditCustomRole} onChange={(e) => setIsEditCustomRole(e.target.checked)} />
                <span>Assign a custom role title (overrides tech rank)</span>
              </label>

              {/* CI Officer Authorization Toggle for Technicians */}
              {editRole === 'TECHNICIAN' && (
                <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '10px', padding: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#166534', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <i className="fa-solid fa-id-card-clip"></i> Credit Investigation (CI Officer) Feature
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#15803d', marginTop: '2px' }}>
                      Authorize technician to verify customer residence, KYC, &amp; installment applications
                    </div>
                  </div>
                  <label style={{ position: 'relative', display: 'inline-block', width: '40px', height: '22px', margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={editPermissions.includes('ci')}
                      onChange={() => setEditPermissions(togglePermission(editPermissions, 'ci'))}
                      style={{ opacity: 0, width: 0, height: 0 }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        cursor: 'pointer',
                        inset: 0,
                        backgroundColor: editPermissions.includes('ci') ? '#16a34a' : '#cbd5e1',
                        transition: '0.2s',
                        borderRadius: '22px',
                      }}
                    >
                      <span
                        style={{
                          position: 'absolute',
                          content: "''",
                          height: '16px',
                          width: '16px',
                          left: editPermissions.includes('ci') ? '21px' : '3px',
                          bottom: '3px',
                          backgroundColor: 'white',
                          transition: '0.2s',
                          borderRadius: '50%',
                        }}
                      />
                    </span>
                  </label>
                </div>
              )}

              {/* Feature Permissions */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '8px' }}>
                  <i className="fa-solid fa-key" style={{ color: '#0284c7', marginRight: '6px' }}></i>Feature Permissions
                  <span style={{ fontWeight: 400, color: '#94a3b8', marginLeft: '8px', fontSize: '0.75rem' }}>
                    ({editPermissions.length} of {FEATURE_PERMISSIONS.length} enabled)
                  </span>
                </label>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.75rem' }}>
                  {/* Select All / Deselect All */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '6px', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setEditPermissions(FEATURE_PERMISSIONS.map((p) => p.key))}
                      style={{ background: 'none', border: 'none', color: '#0284c7', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditPermissions([])}
                      style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Deselect All
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    {FEATURE_PERMISSIONS.map((perm) => (
                      <label
                        key={perm.key}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '0.8rem',
                          color: editPermissions.includes(perm.key) ? '#0f172a' : '#64748b',
                          background: editPermissions.includes(perm.key) ? '#e0f2fe' : 'transparent',
                          fontWeight: editPermissions.includes(perm.key) ? 600 : 400,
                          transition: 'all 0.15s',
                          border: editPermissions.includes(perm.key) ? '1px solid #7dd3fc' : '1px solid transparent',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={editPermissions.includes(perm.key)}
                          onChange={() => setEditPermissions(togglePermission(editPermissions, perm.key))}
                          style={{ accentColor: '#0284c7' }}
                        />
                        <i className={`fa-solid ${perm.icon}`} style={{ fontSize: '0.75rem', color: editPermissions.includes(perm.key) ? '#0284c7' : '#94a3b8', width: '14px', textAlign: 'center' }}></i>
                        {perm.label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '0.8rem', marginTop: '1.5rem' }}>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                style={{
                  flex: 1,
                  padding: '0.7rem',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#475569',
                  fontWeight: 600,
                  fontSize: '0.88rem',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEditUser}
                disabled={isSavingEdit}
                style={{
                  flex: 2,
                  padding: '0.7rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: isSavingEdit ? '#94a3b8' : 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                  color: 'white',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  cursor: isSavingEdit ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 10px rgba(2, 132, 199, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                }}
              >
                <i className={`fa-solid ${isSavingEdit ? 'fa-spinner fa-spin' : 'fa-floppy-disk'}`}></i>
                {isSavingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN TECHNICIAN & SCHEDULE ORDER DELIVERY */}
      {selectedOrderToSchedule && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
          onClick={() => setSelectedOrderToSchedule(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              padding: '1.75rem',
              maxWidth: '540px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              border: '1px solid #e2e8f0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.8rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-box-archive" style={{ color: '#0284c7' }}></i>
                  Schedule Pick Up & Assign Staff
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Assign staff/technician and set customer pick-up date for Order #{selectedOrderToSchedule.orderNo}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderToSchedule(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.3rem', color: '#94a3b8', cursor: 'pointer' }}
              >
                &times;
              </button>
            </div>

            {/* Order Summary Card */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.9rem 1.1rem', marginBottom: '1.2rem', fontSize: '0.84rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.92rem' }}>
                  Order #{selectedOrderToSchedule.orderNo}
                </span>
                <span style={{ background: '#e0f2fe', color: '#0284c7', padding: '3px 8px', borderRadius: '6px', fontWeight: 700, fontSize: '0.75rem' }}>
                  {selectedOrderToSchedule.payment}
                </span>
              </div>
              <div><strong>Customer:</strong> {selectedOrderToSchedule.name}</div>
              <div><strong>Item:</strong> {selectedOrderToSchedule.item} {selectedOrderToSchedule.hp ? `(${selectedOrderToSchedule.hp})` : ''}</div>
              <div><strong>Delivery Location:</strong> {selectedOrderToSchedule.location?.split('| COORDS:')[0].trim()}</div>
            </div>

            {/* Downpayment Status Banner */}
            <div
              style={{
                borderRadius: '12px',
                padding: '0.85rem 1rem',
                marginBottom: '1.2rem',
                border: selectedOrderToSchedule.hasDownpayment ? '1px solid #bbf7d0' : '1px solid #fed7aa',
                background: selectedOrderToSchedule.hasDownpayment ? '#f0fdf4' : '#fffbeb',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i
                    className={`fa-solid ${selectedOrderToSchedule.hasDownpayment ? 'fa-circle-check' : 'fa-triangle-exclamation'}`}
                    style={{ color: selectedOrderToSchedule.hasDownpayment ? '#16a34a' : '#d97706', fontSize: '1.1rem' }}
                  ></i>
                  <div>
                    <strong style={{ fontSize: '0.85rem', color: selectedOrderToSchedule.hasDownpayment ? '#15803d' : '#b45309', display: 'block' }}>
                      {selectedOrderToSchedule.hasDownpayment ? 'Downpayment Verified' : 'Downpayment Not Recorded'}
                    </strong>
                    <span style={{ fontSize: '0.76rem', color: selectedOrderToSchedule.hasDownpayment ? '#166534' : '#92400e' }}>
                      {selectedOrderToSchedule.hasDownpayment
                        ? '15% downpayment verified. Unit is eligible for delivery dispatch.'
                        : 'First-time AC buyer policy requires a 15% downpayment before scheduling delivery.'}
                    </span>
                  </div>
                </div>

                {selectedOrderToSchedule.downpaymentProof && (
                  <button
                    type="button"
                    onClick={() => {
                      const win = window.open('', '_blank');
                      if (win) {
                        win.document.write(`<img src="${selectedOrderToSchedule.downpaymentProof}" style="max-width:100%;height:auto;display:block;margin:auto;" />`);
                      }
                    }}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      padding: '4px 9px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#0369a1',
                      cursor: 'pointer',
                    }}
                  >
                    <i className="fa-solid fa-receipt" style={{ marginRight: '4px' }}></i>
                    View Receipt
                  </button>
                )}
              </div>

              {!selectedOrderToSchedule.hasDownpayment && (
                <div style={{ marginTop: '0.75rem', paddingTop: '0.65rem', borderTop: '1px dashed #fde68a' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.8rem', color: '#78350f', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={overrideDownpayment}
                      onChange={(e) => setOverrideDownpayment(e.target.checked)}
                      style={{ cursor: 'pointer', width: '16px', height: '16px', accentColor: '#0284c7' }}
                    />
                    <span>
                      <strong>Admin Override:</strong> Downpayment paid in-store or approved without downpayment
                    </span>
                  </label>
                </div>
              )}
            </div>

            {/* Form */}
            <form onSubmit={handleConfirmScheduleOrder} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Select Technician */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  <i className="fa-solid fa-user-gear" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                  Assign Staff / Technician In-Charge *
                </label>
                <select
                  value={orderScheduleTechId}
                  onChange={(e) => setOrderScheduleTechId(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.9rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.88rem',
                    color: '#0f172a',
                    fontWeight: 600,
                    background: '#ffffff',
                  }}
                >
                  {technicians.length === 0 ? (
                    <option value="">No technicians registered yet</option>
                  ) : (
                    technicians.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.firstName} {t.lastName} {t.techRank ? `(${t.techRank})` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Scheduled Date & Time Slot */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                    <i className="fa-solid fa-calendar-day" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                    Target Pick Up Date *
                  </label>
                  <input
                    type="date"
                    value={orderScheduleDate}
                    onChange={(e) => setOrderScheduleDate(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.8rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '0.88rem',
                      color: '#0f172a',
                      fontWeight: 600,
                      background: '#ffffff',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                    <i className="fa-solid fa-clock" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                    Available Pick Up Window *
                  </label>
                  <select
                    value={orderScheduleTimeSlot}
                    onChange={(e) => setOrderScheduleTimeSlot(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.8rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '0.88rem',
                      color: '#0f172a',
                      fontWeight: 600,
                      background: '#ffffff',
                    }}
                  >
                    <option value="Morning (08:00 AM - 12:00 PM)">Morning (08:00 AM - 12:00 PM)</option>
                    <option value="Afternoon (01:00 PM - 05:00 PM)">Afternoon (01:00 PM - 05:00 PM)</option>
                    <option value="Evening (05:00 PM - 08:00 PM)">Evening (05:00 PM - 08:00 PM)</option>
                  </select>
                </div>
              </div>

              {/* Work Notes */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  <i className="fa-solid fa-clipboard-list" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                  Dispatch Instructions / Checklist Notes (Optional)
                </label>
                <textarea
                  value={orderScheduleNotes}
                  onChange={(e) => setOrderScheduleNotes(e.target.value)}
                  placeholder="e.g. Call customer 30 mins before arrival. Inspect 2nd-floor breaker box for 220V."
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.8rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.85rem',
                    color: '#0f172a',
                    fontFamily: 'inherit',
                    resize: 'vertical',
                  }}
                />
              </div>

              {/* Modal Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.8rem', marginTop: '0.5rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                <button
                  type="button"
                  onClick={() => setSelectedOrderToSchedule(null)}
                  style={{
                    padding: '0.65rem 1.25rem',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#475569',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmittingOrderSchedule || (!selectedOrderToSchedule.hasDownpayment && !overrideDownpayment)}
                  style={{
                    padding: '0.65rem 1.4rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: (!selectedOrderToSchedule.hasDownpayment && !overrideDownpayment)
                      ? '#94a3b8'
                      : 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                    color: '#ffffff',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: (!selectedOrderToSchedule.hasDownpayment && !overrideDownpayment) ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: (!selectedOrderToSchedule.hasDownpayment && !overrideDownpayment)
                      ? 'none'
                      : '0 4px 12px rgba(2, 132, 199, 0.3)',
                    opacity: isSubmittingOrderSchedule ? 0.7 : 1,
                  }}
                >
                  <i className={`fa-solid ${isSubmittingOrderSchedule ? 'fa-spinner fa-spin' : 'fa-check'}`}></i>
                  {isSubmittingOrderSchedule ? 'Scheduling...' : 'Confirm & Set Ready for Pick Up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CUSTOMER INSTALLMENT MONITORING & PAYMENT LEDGER DOSSIER (TAB 4) */}
      {selectedInstallment && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
          onClick={() => setSelectedInstallment(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '24px',
              maxWidth: '920px',
              width: '100%',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.35)',
              border: '1px solid #cbd5e1',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            {(() => {
              const fin = getInstallmentFinancials(selectedInstallment);
              const meta = parseInstallmentMeta(selectedInstallment.issue);
              const paidCount = Array.isArray(meta.paidMonths) ? meta.paidMonths.length : 0;
              const phone = selectedInstallment.user?.phone || '0917-123-4567';
              const cleanIncome = Number((selectedInstallment.income || '').split(/[^0-9]/).join('')) || 35000;
              const dtiRatio = Math.min(25, Math.round((fin.monthlyAmortization / cleanIncome) * 100));

              return (
                <>
                  <div style={{ padding: '1.25rem 1.75rem', background: 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)', color: '#ffffff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', color: '#ffffff', fontWeight: 800 }}>
                        {selectedInstallment.name.charAt(0)}
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#ffffff' }}>
                            {selectedInstallment.name}
                          </h3>
                          <span style={{ background: '#0284c7', color: '#ffffff', padding: '2px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 800 }}>
                            #{selectedInstallment.appId}
                          </span>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '6px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              background:
                                selectedInstallment.status === 'COMPLETED'
                                  ? '#dcfce7'
                                  : selectedInstallment.status === 'CI_ACCEPTED'
                                    ? '#e0f2fe'
                                    : selectedInstallment.status === 'REJECTED'
                                      ? '#fee2e2'
                                      : '#fef3c7',
                              color:
                                selectedInstallment.status === 'COMPLETED'
                                  ? '#15803d'
                                  : selectedInstallment.status === 'CI_ACCEPTED'
                                    ? '#0369a1'
                                    : selectedInstallment.status === 'REJECTED'
                                      ? '#dc2626'
                                      : '#b45309',
                            }}
                          >
                            {selectedInstallment.status === 'CI_ACCEPTED' ? 'Under CI' : selectedInstallment.status}
                          </span>
                        </div>
                        <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#bae6fd' }}>
                          Financing: <strong>{selectedInstallment.item}</strong> • {selectedInstallment.term} Months Term
                        </p>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          generateInstallmentApplicationPdf({
                            appId: selectedInstallment.appId,
                            fullName:
                              selectedInstallment.user?.firstName || selectedInstallment.user?.lastName
                                ? `${selectedInstallment.user?.firstName || ''} ${selectedInstallment.user?.lastName || ''}`.trim()
                                : selectedInstallment.name,
                            address: selectedInstallment.location || '',
                            phone: selectedInstallment.user?.phone || '',
                            email: selectedInstallment.user?.email || '',
                            employer: selectedInstallment.employer || '',
                            income: selectedInstallment.income || '',
                            acUnit: selectedInstallment.item || '',
                            totalContractPrice: fin.totalPrice,
                            downpayment: fin.downpayment,
                            term: fin.term,
                            startDate: selectedInstallment.date,
                          });
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          background: '#ffffff',
                          color: '#052e80',
                          border: 'none',
                          borderRadius: '8px',
                          padding: '0.45rem 0.85rem',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <i className="fa-solid fa-file-pdf" style={{ color: '#dc2626' }}></i> Print Application Form
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedInstallment(null)}
                        style={{
                          background: 'rgba(255,255,255,0.15)',
                          border: 'none',
                          color: '#ffffff',
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          cursor: 'pointer',
                          fontSize: '1rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <i className="fa-solid fa-xmark"></i>
                      </button>
                    </div>
                  </div>

                  {/* Internal Sub-Tabs Navigation */}
                  <div style={{ display: 'flex', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', padding: '0 1.75rem' }}>
                    {[
                      { key: 'DOSSIER', label: 'KYC & Credit Investigation (CI)', icon: 'fa-user-shield' },
                      { key: 'SCHEDULE', label: `Payment Schedule & Ledger (${paidCount}/${selectedInstallment.term})`, icon: 'fa-calendar-days' },
                      { key: 'COMMUNICATION', label: 'Customer Reminders & SMS', icon: 'fa-paper-plane' },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        onClick={() => setInstallmentMonitoringTab(tab.key as any)}
                        style={{
                          background: 'none',
                          border: 'none',
                          borderBottom: installmentMonitoringTab === tab.key ? '3px solid #052e80' : '3px solid transparent',
                          color: installmentMonitoringTab === tab.key ? '#052e80' : '#64748b',
                          fontWeight: installmentMonitoringTab === tab.key ? 800 : 600,
                          fontSize: '0.86rem',
                          padding: '0.85rem 1.1rem',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <i className={`fa-solid ${tab.icon}`}></i>
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Modal Body Container */}
                  <div style={{ padding: '1.5rem 1.75rem', overflowY: 'auto', flex: 1 }}>
                    {/* TAB 1: KYC & CREDIT INVESTIGATION */}
                    {installmentMonitoringTab === 'DOSSIER' && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.5rem' }}>
                        {/* Left Card: Customer & Financial Profile */}
                        <div style={{ background: '#f8fafc', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                          <h4 style={{ margin: '0 0 1rem', fontSize: '0.98rem', color: '#052e80', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <i className="fa-solid fa-address-book" style={{ color: '#0284c7' }}></i>
                            Applicant Dossier &amp; Income Profile
                          </h4>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.86rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.45rem' }}>
                              <span style={{ color: '#64748b' }}>Full Name:</span>
                              <strong style={{ color: '#0f172a' }}>{selectedInstallment.name}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.45rem' }}>
                              <span style={{ color: '#64748b' }}>Contact Phone:</span>
                              <strong style={{ color: '#0284c7' }}>{phone}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.45rem' }}>
                              <span style={{ color: '#64748b' }}>Email:</span>
                              <strong style={{ color: '#0f172a' }}>{selectedInstallment.user?.email || 'customer@gmail.com'}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.45rem' }}>
                              <span style={{ color: '#64748b' }}>Delivery Location:</span>
                              <strong style={{ color: '#0f172a', textAlign: 'right', maxWidth: '200px' }}>{selectedInstallment.location || 'Metro Manila'}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.45rem' }}>
                              <span style={{ color: '#64748b' }}>Employer / Business:</span>
                              <strong style={{ color: '#0f172a' }}>{selectedInstallment.employer}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.45rem' }}>
                              <span style={{ color: '#64748b' }}>Reported Monthly Income:</span>
                              <strong style={{ color: '#16a34a', fontSize: '0.95rem' }}>₱{selectedInstallment.income}/mo</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.45rem' }}>
                              <span style={{ color: '#64748b' }}>Valid Government ID:</span>
                              <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '4px', fontWeight: 700, fontSize: '0.8rem' }}>
                                {selectedInstallment.idType}
                              </span>
                            </div>

                            {/* Capacity to pay evaluation */}
                            <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #cbd5e1', padding: '0.85rem', marginTop: '0.5rem' }}>
                              <div style={{ fontSize: '0.76rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 800 }}>Capacity to Pay &amp; Debt Ratio</div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                                <span style={{ fontSize: '0.82rem', color: '#0f172a' }}>Monthly Amortization:</span>
                                <strong style={{ color: '#16a34a' }}>₱{fin.monthlyAmortization.toLocaleString()}/mo</strong>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px' }}>
                                <span style={{ fontSize: '0.82rem', color: '#0f172a' }}>Income Ratio (DTI):</span>
                                <span style={{ color: '#16a34a', fontWeight: 800, fontSize: '0.82rem' }}>
                                  ~{dtiRatio}% (Healthy)
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Right Card: Credit Investigation (CI) Field Checklist & Notes */}
                        <div style={{ background: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                            <h4 style={{ margin: 0, fontSize: '0.98rem', color: '#0f172a', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <i className="fa-solid fa-clipboard-check" style={{ color: '#16a34a' }}></i>
                              Credit Investigation (CI) Verification
                            </h4>
                            <span
                              style={{
                                fontSize: '0.75rem',
                                padding: '2px 8px',
                                borderRadius: '999px',
                                fontWeight: 800,
                                background: meta.riskLevel === 'HIGH' ? '#fee2e2' : meta.riskLevel === 'MEDIUM' ? '#fef3c7' : '#dcfce7',
                                color: meta.riskLevel === 'HIGH' ? '#dc2626' : meta.riskLevel === 'MEDIUM' ? '#d97706' : '#15803d',
                              }}
                            >
                              {meta.riskLevel || 'LOW'} RISK RATING
                            </span>
                          </div>

                          {/* CI Checklist */}
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
                            {[
                              { key: 'address', label: 'Residence & Delivery Address physically verified' },
                              { key: 'employer', label: 'Employer HR confirmed & monthly income validated' },
                              { key: 'id', label: 'Proof of Billing & Government ID genuine' },
                              { key: 'reference', label: 'Character References / Co-maker contacted' },
                            ].map((item) => {
                              const checked = meta.checklist ? !!meta.checklist[item.key] : false;
                              return (
                                <label
                                  key={item.key}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    handleToggleChecklist(selectedInstallment, item.key);
                                  }}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '10px',
                                    padding: '0.55rem 0.75rem',
                                    borderRadius: '8px',
                                    background: checked ? '#f0fdf4' : '#f8fafc',
                                    border: checked ? '1px solid #bbf7d0' : '1px solid #e2e8f0',
                                    cursor: 'pointer',
                                    fontSize: '0.82rem',
                                    color: checked ? '#15803d' : '#475569',
                                    fontWeight: checked ? 700 : 500,
                                  }}
                                >
                                  <i className={`fa-solid ${checked ? 'fa-square-check' : 'fa-square'}`} style={{ fontSize: '1rem', color: checked ? '#16a34a' : '#cbd5e1' }}></i>
                                  {item.label}
                                </label>
                              );
                            })}
                          </div>

                          {/* CI Officer Notes */}
                          <div>
                            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                              CI Officer Findings &amp; Assessment Notes:
                            </label>
                            <textarea
                              rows={3}
                              value={ciNotesInput}
                              onChange={(e) => setCiNotesInput(e.target.value)}
                              placeholder="Enter credit investigation findings, verification remarks, or special instructions..."
                              style={{
                                width: '100%',
                                padding: '0.65rem 0.75rem',
                                borderRadius: '8px',
                                border: '1px solid #cbd5e1',
                                fontSize: '0.84rem',
                                outline: 'none',
                                resize: 'vertical',
                              }}
                            />
                            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                              <button
                                onClick={() => handleSaveCiNotes(selectedInstallment)}
                                disabled={isSavingCiNotes}
                                style={{
                                  background: '#052e80',
                                  color: 'white',
                                  border: 'none',
                                  borderRadius: '6px',
                                  padding: '0.45rem 0.9rem',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                }}
                              >
                                <i className="fa-solid fa-floppy-disk"></i>
                                {isSavingCiNotes ? 'Saving...' : 'Save CI Notes'}
                              </button>
                            </div>
                          </div>

                          {/* Quick Workflow Action */}
                          <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '1rem', marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Application Workflow Status:</span>
                            {selectedInstallment.status === 'PENDING' ? (
                              <button
                                onClick={() => {
                                  handleAcceptCI(selectedInstallment);
                                  setSelectedInstallment({ ...selectedInstallment, status: 'CI_ACCEPTED' });
                                }}
                                style={{
                                  padding: '6px 14px',
                                  borderRadius: '8px',
                                  background: '#0284c7',
                                  color: 'white',
                                  border: 'none',
                                  fontWeight: 700,
                                  fontSize: '0.82rem',
                                  cursor: 'pointer',
                                }}
                              >
                                <i className="fa-solid fa-user-check" style={{ marginRight: '5px' }}></i>
                                Accept for CI Now
                              </button>
                            ) : selectedInstallment.status === 'CI_ACCEPTED' ? (
                              <button
                                onClick={() => {
                                  setSelectedInstallment(null);
                                  handleOpenScheduleInstallmentModal(selectedInstallment);
                                }}
                                style={{
                                  padding: '6px 14px',
                                  borderRadius: '8px',
                                  background: '#16a34a',
                                  color: 'white',
                                  border: 'none',
                                  fontWeight: 700,
                                  fontSize: '0.82rem',
                                  cursor: 'pointer',
                                }}
                              >
                                <i className="fa-solid fa-calendar-check" style={{ marginRight: '5px' }}></i>
                                Proceed to Schedule Installation
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.82rem', color: '#16a34a', fontWeight: 800 }}>
                                <i className="fa-solid fa-circle-check"></i> {selectedInstallment.status}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* TAB 2: PAYMENT SCHEDULE & MONTHLY LEDGER */}
                    {installmentMonitoringTab === 'SCHEDULE' && (
                      <div>
                        {/* Summary Header Cards */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.9rem' }}>
                            <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>Retail Cash Price</span>
                            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                              ₱{fin.totalPrice.toLocaleString()}
                            </div>
                          </div>
                          <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '0.9rem' }}>
                            <span style={{ fontSize: '0.72rem', color: '#15803d', fontWeight: 700, textTransform: 'uppercase' }}>Downpayment (15%)</span>
                            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#16a34a', marginTop: '2px' }}>
                              ₱{fin.downpayment.toLocaleString()}
                            </div>
                            <span style={{ fontSize: '0.7rem', color: '#15803d' }}>Paid at Purchase</span>
                          </div>
                          <div style={{ background: '#e0f2fe', border: '1px solid #bae6fd', borderRadius: '12px', padding: '0.9rem' }}>
                            <span style={{ fontSize: '0.72rem', color: '#0369a1', fontWeight: 700, textTransform: 'uppercase' }}>Financed Balance</span>
                            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0284c7', marginTop: '2px' }}>
                              ₱{fin.financedAmount.toLocaleString()}
                            </div>
                            <span style={{ fontSize: '0.7rem', color: '#0369a1' }}>{fin.term} Months Duration</span>
                          </div>
                          <div style={{ background: '#fef3c7', border: '1px solid #fde68a', borderRadius: '12px', padding: '0.9rem' }}>
                            <span style={{ fontSize: '0.72rem', color: '#b45309', fontWeight: 700, textTransform: 'uppercase' }}>Monthly Due</span>
                            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#d97706', marginTop: '2px' }}>
                              ₱{fin.monthlyAmortization.toLocaleString()}
                            </div>
                            <span style={{ fontSize: '0.7rem', color: '#b45309' }}>Fixed Monthly Rate</span>
                          </div>
                        </div>

                        {/* Payment Method Selector for Recording */}
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.85rem 1.1rem', marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
                            Payment Method to Record:
                          </span>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            {(['GCash', 'Cash', 'Bank Transfer'] as const).map((method) => (
                              <button
                                key={method}
                                type="button"
                                onClick={() => setRecordingPaymentMethod(method)}
                                style={{
                                  background: recordingPaymentMethod === method ? '#052e80' : '#ffffff',
                                  color: recordingPaymentMethod === method ? '#ffffff' : '#334155',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '6px',
                                  padding: '0.35rem 0.75rem',
                                  fontSize: '0.8rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {method}
                              </button>
                            ))}
                          </div>
                          {(recordingPaymentMethod === 'GCash' || recordingPaymentMethod === 'Bank Transfer') && (
                            <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '8px', marginTop: '0.25rem' }}>
                              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                                {recordingPaymentMethod === 'GCash' ? 'GCash Ref No. *:' : 'Bank Ref No.:'}
                              </label>
                              <input
                                type="text"
                                value={recordingPaymentRef}
                                onChange={(e) => setRecordingPaymentRef(e.target.value)}
                                placeholder={
                                  recordingPaymentMethod === 'GCash'
                                    ? 'Enter GCash Reference Number (Required)'
                                    : 'Enter Bank Transfer Reference Number (Optional)'
                                }
                                style={{
                                  flex: 1,
                                  padding: '0.42rem 0.75rem',
                                  borderRadius: '8px',
                                  border: recordingPaymentMethod === 'GCash' && !recordingPaymentRef.trim() ? '1.5px solid #f59e0b' : '1px solid #cbd5e1',
                                  fontSize: '0.82rem',
                                  color: '#0f172a',
                                  background: '#ffffff',
                                }}
                              />
                            </div>
                          )}
                        </div>

                        {/* Banner if customer has submitted pending payments */}
                        {(() => {
                          const pendingCustomerPayments = Array.isArray(meta.payments)
                            ? meta.payments.filter((p: any) => p.status === 'PENDING_VERIFICATION')
                            : [];
                          if (pendingCustomerPayments.length === 0) return null;
                          return (
                            <div
                              style={{
                                background: '#eff6ff',
                                border: '1.5px solid #93c5fd',
                                borderRadius: '12px',
                                padding: '0.85rem 1.25rem',
                                marginBottom: '1rem',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: '0.75rem',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <i className="fa-solid fa-bell" style={{ color: '#0284c7', fontSize: '1.25rem' }}></i>
                                <div>
                                  <strong style={{ color: '#1e40af', fontSize: '0.88rem', display: 'block' }}>
                                    Customer Submitted {pendingCustomerPayments.length} Payment Reference(s)
                                  </strong>
                                  <span style={{ color: '#3b82f6', fontSize: '0.78rem' }}>
                                    Customer entered GCash reference number(s). Click &ldquo;Accept Payment&rdquo; to verify and deduct balance.
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Amortization Table */}
                        <div style={{ border: '1px solid #e2e8f0', borderRadius: '14px', overflow: 'hidden' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                            <thead>
                              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#334155' }}>
                                <th style={{ padding: '0.75rem 1rem' }}>Amortization Month</th>
                                <th style={{ padding: '0.75rem 1rem' }}>Due Date</th>
                                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Amount Due (₱)</th>
                                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Customer Ref No.</th>
                                <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Payment Status</th>
                                <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Action / Official Receipt</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(() => {
                                const baseDate = selectedInstallment.date ? new Date(selectedInstallment.date) : new Date();
                                const validDate = isNaN(baseDate.getTime()) ? new Date() : baseDate;
                                const paidMonths: number[] = Array.isArray(meta.paidMonths) ? meta.paidMonths : [];

                                return Array.from({ length: fin.term }, (_, idx) => {
                                  const monthNum = idx + 1;
                                  const dueDate = new Date(validDate);
                                  dueDate.setMonth(dueDate.getMonth() + monthNum);
                                  const dueDateStr = dueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                                  const isPaid = paidMonths.includes(monthNum);
                                  const submittedPay = Array.isArray(meta.payments) ? meta.payments.find((p: any) => p.month === monthNum) : null;

                                  return (
                                    <tr key={monthNum} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                      <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: '#0f172a' }}>
                                        Month #{monthNum} of {fin.term}
                                      </td>
                                      <td style={{ padding: '0.75rem 1rem', color: '#475569' }}>
                                        {dueDateStr}
                                      </td>
                                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: 800, color: '#0f172a' }}>
                                        ₱{fin.monthlyAmortization.toLocaleString()}
                                      </td>

                                      {/* Customer Ref No. Column */}
                                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                        {submittedPay?.refNo ? (
                                          <div>
                                            <span
                                              style={{
                                                background: isPaid ? '#f0fdf4' : '#eff6ff',
                                                color: isPaid ? '#15803d' : '#0369a1',
                                                border: isPaid ? '1px solid #bbf7d0' : '1px solid #bfdbfe',
                                                padding: '4px 10px',
                                                borderRadius: '6px',
                                                fontWeight: 800,
                                                fontSize: '0.82rem',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '5px',
                                                fontFamily: 'monospace',
                                                letterSpacing: '0.5px',
                                                boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                                              }}
                                            >
                                              <i className="fa-solid fa-receipt"></i>
                                              #{submittedPay.refNo}
                                            </span>
                                            <div style={{ fontSize: '0.71rem', color: isPaid ? '#16a34a' : '#b45309', fontWeight: 700, marginTop: '3px' }}>
                                              {isPaid ? (
                                                <span><i className="fa-solid fa-circle-check"></i> Verified ({submittedPay.method || 'GCash'})</span>
                                              ) : (
                                                <span><i className="fa-solid fa-clock"></i> Pending Review</span>
                                              )}
                                            </div>
                                            {submittedPay.submittedAt && (
                                              <div style={{ fontSize: '0.67rem', color: '#94a3b8', marginTop: '1px' }}>
                                                {new Date(submittedPay.submittedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                              </div>
                                            )}
                                          </div>
                                        ) : isPaid ? (
                                          <span style={{ fontSize: '0.78rem', color: '#334155', fontWeight: 600 }}>
                                            {submittedPay?.method ? `Direct / ${submittedPay.method}` : 'Direct / Cash'}
                                          </span>
                                        ) : (
                                          <span style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>
                                            —
                                          </span>
                                        )}
                                      </td>

                                      {/* Payment Status Column */}
                                      <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                        <span
                                          style={{
                                            padding: '4px 10px',
                                            borderRadius: '999px',
                                            fontSize: '0.74rem',
                                            fontWeight: 800,
                                            background: isPaid ? '#dcfce7' : submittedPay ? '#fef3c7' : '#f1f5f9',
                                            color: isPaid ? '#15803d' : submittedPay ? '#b45309' : '#64748b',
                                          }}
                                        >
                                          {isPaid ? 'PAID' : submittedPay ? 'REF SUBMITTED' : 'DUE / PENDING'}
                                        </span>
                                      </td>

                                      {/* Action / Official Receipt Column */}
                                      <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                                        {isPaid ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const rData: ReceiptData = {
                                                receiptNo: `FT-INST-${selectedInstallment.appId}-M${monthNum}`,
                                                orderNo: selectedInstallment.appId,
                                                date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
                                                customerName: selectedInstallment.name,
                                                customerPhone: selectedInstallment.user?.phone || undefined,
                                                location: selectedInstallment.location || 'Customer Address',
                                                paymentMethod: submittedPay?.method || (submittedPay?.refNo ? 'GCash' : 'Cash'),
                                                status: 'Paid',
                                                items: [
                                                  {
                                                    name: `${selectedInstallment.item} — Month #${monthNum} Installment Amortization`,
                                                    category: 'AC Unit',
                                                    quantity: 1,
                                                    price: fin.monthlyAmortization,
                                                  },
                                                ],
                                                subtotal: fin.monthlyAmortization,
                                                totalAmount: fin.monthlyAmortization,
                                                notes: `Official electronic payment voucher for Installment Amortization Month ${monthNum} of ${fin.term}.`,
                                              };
                                              setAdminReceiptData(rData);
                                              setIsAdminReceiptOpen(true);
                                            }}
                                            style={{
                                              padding: '4px 10px',
                                              borderRadius: '6px',
                                              background: '#e0f2fe',
                                              color: '#0369a1',
                                              border: '1px solid #bae6fd',
                                              fontSize: '0.78rem',
                                              fontWeight: 700,
                                              cursor: 'pointer',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '4px',
                                            }}
                                          >
                                            <i className="fa-solid fa-receipt"></i> View Receipt
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => handleRecordInstallmentPayment(selectedInstallment, monthNum)}
                                            style={{
                                              padding: '6px 14px',
                                              borderRadius: '6px',
                                              background: submittedPay ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' : '#16a34a',
                                              color: 'white',
                                              border: 'none',
                                              fontSize: '0.78rem',
                                              fontWeight: 800,
                                              cursor: 'pointer',
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '5px',
                                              boxShadow: submittedPay ? '0 2px 6px rgba(2, 132, 199, 0.3)' : '0 2px 4px rgba(22, 163, 74, 0.2)',
                                            }}
                                            title={submittedPay ? `Verify GCash Ref #${submittedPay.refNo} and accept payment` : 'Record payment manually'}
                                          >
                                            <i className={`fa-solid ${submittedPay ? 'fa-check-double' : 'fa-cash-register'}`}></i>
                                            {submittedPay ? 'Accept Payment' : 'Record Payment'}
                                          </button>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                });
                              })()}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* TAB 3: CUSTOMER REMINDERS & DIRECT SMS */}
                    {installmentMonitoringTab === 'COMMUNICATION' && (
                      <div style={{ maxWidth: '650px', margin: '0 auto' }}>
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1.5rem' }}>
                          <h4 style={{ margin: '0 0 0.5rem', fontSize: '1.05rem', color: '#052e80', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <i className="fa-solid fa-paper-plane" style={{ color: '#0284c7' }}></i>
                            Direct Customer SMS Reminders (PhilSMS)
                          </h4>
                          <p style={{ margin: '0 0 1rem', fontSize: '0.82rem', color: '#64748b' }}>
                            Send real-time SMS alerts to customer <strong>{selectedInstallment.name}</strong> at <strong>{phone}</strong>.
                          </p>

                          {/* Quick Template Buttons */}
                          <div style={{ marginBottom: '1rem' }}>
                            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '6px' }}>
                              Quick Message Templates:
                            </label>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                onClick={() =>
                                  setInstallmentSmsMessage(
                                    `Reminder: Hi ${selectedInstallment.name}, your monthly FrostTech installment of ₱${fin.monthlyAmortization.toLocaleString()} for "${selectedInstallment.item}" is due soon. Please settle to maintain your active account. Thank you!`
                                  )
                                }
                                style={{
                                  background: '#ffffff',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '6px',
                                  padding: '4px 9px',
                                  fontSize: '0.76rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                🔔 Due Date Reminder
                              </button>
                            </div>
                          </div>

                          {/* Message Editor */}
                          <div style={{ marginBottom: '1rem' }}>
                            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                              SMS Message Body:
                            </label>
                            <textarea
                              rows={4}
                              value={installmentSmsMessage}
                              onChange={(e) => setInstallmentSmsMessage(e.target.value)}
                              placeholder="Type your SMS message to the customer..."
                              style={{
                                width: '100%',
                                padding: '0.65rem 0.75rem',
                                borderRadius: '8px',
                                border: '1px solid #cbd5e1',
                                fontSize: '0.84rem',
                                outline: 'none',
                                resize: 'vertical',
                              }}
                            />
                            <div style={{ fontSize: '0.72rem', color: '#64748b', textAlign: 'right', marginTop: '2px' }}>
                              {installmentSmsMessage.length} characters
                            </div>
                          </div>

                          {/* Send Button */}
                          <button
                            type="button"
                            onClick={() => handleSendInstallmentSms(selectedInstallment)}
                            disabled={isSendingInstallmentSms || !installmentSmsMessage.trim()}
                            style={{
                              width: '100%',
                              padding: '0.75rem',
                              borderRadius: '10px',
                              background: '#0284c7',
                              color: 'white',
                              border: 'none',
                              fontWeight: 800,
                              fontSize: '0.9rem',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '8px',
                              boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)',
                              opacity: isSendingInstallmentSms || !installmentSmsMessage.trim() ? 0.6 : 1,
                            }}
                          >
                            <i className={`fa-solid ${isSendingInstallmentSms ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>
                            {isSendingInstallmentSms ? 'Sending SMS Notification...' : `Send PhilSMS to ${phone}`}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      
      {/* MODAL: ASSIGN TECHNICIAN & SCHEDULE INSTALLMENT (TAB 4) */}
      {selectedInstallmentToSchedule && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
          onClick={() => setSelectedInstallmentToSchedule(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              padding: '1.75rem',
              maxWidth: '540px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              border: '1px solid #e2e8f0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.8rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-calendar-check" style={{ color: '#0284c7' }}></i>
                  Assign & Schedule Installment
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Assign technician, set installation schedule, and dispatch Application #{selectedInstallmentToSchedule.appId}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInstallmentToSchedule(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.3rem', color: '#94a3b8', cursor: 'pointer' }}
              >
                &times;
              </button>
            </div>

            {/* Installment Summary Card */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.9rem 1.1rem', marginBottom: '1.2rem', fontSize: '0.84rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.92rem' }}>
                  {selectedInstallmentToSchedule.appId}
                </span>
                <span style={{ background: '#e0f2fe', color: '#0284c7', padding: '3px 8px', borderRadius: '6px', fontWeight: 700, fontSize: '0.75rem' }}>
                  {selectedInstallmentToSchedule.term} Months Installment
                </span>
              </div>
              <div><strong>Customer:</strong> {selectedInstallmentToSchedule.name}</div>
              <div><strong>AC Item:</strong> <span style={{ color: '#0284c7', fontWeight: 700 }}>{selectedInstallmentToSchedule.item}</span></div>
              <div><strong>Delivery / Installation Address:</strong> {selectedInstallmentToSchedule.location || 'Customer Address'}</div>
              <div><strong>Employer / Income:</strong> {selectedInstallmentToSchedule.employer} • <span style={{ color: '#16a34a', fontWeight: 700 }}>₱{selectedInstallmentToSchedule.income}/mo</span></div>
            </div>

            {/* Form */}
            <form onSubmit={handleConfirmScheduleInstallment} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Select Technician */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  <i className="fa-solid fa-user-gear" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                  Assign Certified Technician *
                </label>
                <select
                  value={installmentScheduleTechId}
                  onChange={(e) => setInstallmentScheduleTechId(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.9rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.88rem',
                    color: '#0f172a',
                    fontWeight: 600,
                    background: '#ffffff',
                  }}
                >
                  {technicians.length === 0 ? (
                    <option value="">No technicians registered yet</option>
                  ) : (
                    technicians.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.firstName} {t.lastName} {t.techRank ? `(${t.techRank})` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Scheduled Date & Time Slot */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                    <i className="fa-solid fa-calendar-day" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                    Installation Date *
                  </label>
                  <input
                    type="date"
                    value={installmentScheduleDate}
                    onChange={(e) => setInstallmentScheduleDate(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.8rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '0.88rem',
                      color: '#0f172a',
                      fontWeight: 600,
                      background: '#ffffff',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                    <i className="fa-solid fa-clock" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                    Preferred Time Slot *
                  </label>
                  <select
                    value={installmentScheduleTimeSlot}
                    onChange={(e) => setInstallmentScheduleTimeSlot(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.8rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '0.88rem',
                      color: '#0f172a',
                      fontWeight: 600,
                      background: '#ffffff',
                    }}
                  >
                    <option value="Morning (08:00 AM - 12:00 PM)">Morning (08:00 AM - 12:00 PM)</option>
                    <option value="Afternoon (01:00 PM - 05:00 PM)">Afternoon (01:00 PM - 05:00 PM)</option>
                    <option value="Evening (05:00 PM - 08:00 PM)">Evening (05:00 PM - 08:00 PM)</option>
                  </select>
                </div>
              </div>

              {/* Work Notes */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  <i className="fa-solid fa-clipboard-list" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                  Dispatch Instructions / Checklist Notes (Optional)
                </label>
                <textarea
                  value={installmentScheduleNotes}
                  onChange={(e) => setInstallmentScheduleNotes(e.target.value)}
                  placeholder="e.g. Deliver unit and complete split-type bracket installation. Bring 220V testing equipment."
                  rows={3}
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.8rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.85rem',
                    color: '#0f172a',
                    fontFamily: 'inherit',
                    resize: 'vertical',
                  }}
                />
              </div>

              {/* Route info callout */}
              <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '0.75rem 0.9rem', fontSize: '0.78rem', color: '#1e40af', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="fa-solid fa-circle-info" style={{ fontSize: '1rem', flexShrink: 0 }}></i>
                <span>Confirming will approve the installment application and automatically route the job to <strong>Dispatch & Schedule</strong> under <strong>New Installation</strong>.</span>
              </div>

              {/* Modal Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.8rem', marginTop: '0.5rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                <button
                  type="button"
                  onClick={() => setSelectedInstallmentToSchedule(null)}
                  style={{
                    padding: '0.65rem 1.25rem',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#475569',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isSubmittingInstallmentSchedule}
                  style={{
                    padding: '0.65rem 1.4rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #16a34a 0%, #22c55e 100%)',
                    color: '#ffffff',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 12px rgba(22, 163, 74, 0.3)',
                    opacity: isSubmittingInstallmentSchedule ? 0.7 : 1,
                  }}
                >
                  <i className={`fa-solid ${isSubmittingInstallmentSchedule ? 'fa-spinner fa-spin' : 'fa-check'}`}></i>
                  {isSubmittingInstallmentSchedule ? 'Dispatching...' : 'Confirm & Dispatch to Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ACCEPT INSTALLMENT FOR CREDIT INVESTIGATION (CI) & DISPATCH */}
      {selectedInstallmentForCi && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1050,
            padding: '1rem',
          }}
          onClick={() => setSelectedInstallmentForCi(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              padding: '1.75rem',
              maxWidth: '560px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              border: '1px solid #e2e8f0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.85rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#052e80', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-user-shield" style={{ color: '#0284c7' }}></i>
                  Accept for Credit Investigation (CI)
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Assign a CI Officer &amp; specify field inspection notes for AC delivery clearance.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInstallmentForCi(null)}
                style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Application Summary Card */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem', fontSize: '0.86rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.95rem' }}>{selectedInstallmentForCi.name}</span>
                <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 800 }}>
                  #{selectedInstallmentForCi.appId}
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', color: '#475569', fontSize: '0.82rem' }}>
                <div><strong>Financing AC:</strong> {selectedInstallmentForCi.item}</div>
                <div><strong>Term:</strong> {selectedInstallmentForCi.term} Months</div>
                <div><strong>Employer:</strong> {selectedInstallmentForCi.employer || 'Not specified'}</div>
                <div><strong>Monthly Income:</strong> {selectedInstallmentForCi.income || 'Not specified'}</div>
              </div>
              <div style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px dashed #cbd5e1', color: '#334155', fontSize: '0.82rem' }}>
                <i className="fa-solid fa-location-dot" style={{ color: '#ef4444', marginRight: '6px' }}></i>
                <strong>Delivery Address:</strong> {(selectedInstallmentForCi.location || selectedInstallmentForCi.user?.phone || 'Customer Address').split('| COORDS:')[0].trim()}
              </div>
            </div>

            <form onSubmit={handleConfirmAcceptCi} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              {/* Select CI Officer */}
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  <i className="fa-solid fa-id-card-clip" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                  Assign CI Officer / Field Technician:
                </label>
                <select
                  value={ciAssignTechId}
                  onChange={(e) => setCiAssignTechId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.85rem',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.88rem',
                    color: '#0f172a',
                    fontWeight: 600,
                    outline: 'none',
                    background: '#ffffff',
                  }}
                >
                  {technicians.map((tech) => {
                    const isCi = (tech.techRank && (tech.techRank.toLowerCase().includes('ci') || tech.techRank.toLowerCase().includes('investigat'))) ||
                      ((tech as any).permissions && String((tech as any).permissions).toLowerCase().includes('ci'));
                    return (
                      <option key={tech.id} value={tech.id}>
                        {tech.firstName} {tech.lastName} {isCi ? '★ (Authorized CI Officer)' : `(${tech.techRank || 'Technician'})`}
                      </option>
                    );
                  })}
                </select>
                <small style={{ color: '#64748b', fontSize: '0.74rem', marginTop: '4px', display: 'block' }}>
                  Technicians marked with ★ have official Credit Investigator authorization.
                </small>
              </div>

              {/* CI Inspection Instructions & Delivery Notes */}
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  <i className="fa-solid fa-clipboard-list" style={{ color: '#052e80', marginRight: '5px' }}></i>
                  CI Inspection Notes &amp; Delivery Instructions for Technician:
                </label>
                <textarea
                  rows={4}
                  value={ciInspectionNotes}
                  onChange={(e) => setCiInspectionNotes(e.target.value)}
                  placeholder="Enter specific verification requirements, electrical load notes, or delivery inspection points..."
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.85rem',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    color: '#0f172a',
                    outline: 'none',
                    resize: 'vertical',
                    lineHeight: '1.45',
                  }}
                />
                <small style={{ color: '#0369a1', fontSize: '0.74rem', marginTop: '4px', display: 'block' }}>
                  This note will appear prominently in the assigned technician&apos;s CI page so they know what to check when delivering the AC.
                </small>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem', paddingTop: '1rem', borderTop: '1px solid #f1f5f9' }}>
                <button
                  type="button"
                  onClick={() => setSelectedInstallmentForCi(null)}
                  style={{
                    padding: '0.65rem 1.25rem',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#475569',
                    fontSize: '0.86rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCiAccept}
                  style={{
                    padding: '0.65rem 1.4rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #052e80 0%, #0284c7 100%)',
                    color: '#ffffff',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: isSubmittingCiAccept ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
                    opacity: isSubmittingCiAccept ? 0.7 : 1,
                  }}
                >
                  <i className={`fa-solid ${isSubmittingCiAccept ? 'fa-spinner fa-spin' : 'fa-user-check'}`}></i>
                  {isSubmittingCiAccept ? 'Dispatching to CI...' : 'Confirm & Dispatch to CI'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: POST INSTALLMENT PROOF SHOWCASE */}
      {showPostProofModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '16px',
              maxWidth: '750px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              border: '1px solid #e2e8f0',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                padding: '1.25rem 1.5rem',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
                color: '#ffffff',
                borderTopLeftRadius: '15px',
                borderTopRightRadius: '15px',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-camera-retro" style={{ color: '#38bdf8', fontSize: '1.2rem' }}></i>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#ffffff' }}>
                    Publish Installment Proof Showcase
                  </h3>
                </div>
                <p style={{ margin: '4px 0 0 0', color: '#94a3b8', fontSize: '0.8rem' }}>
                  Add this completed installment installation to the public Customer Feedback page as verified proof.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPostProofModal(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '1.4rem',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '4px 8px',
                }}
              >
                &times;
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handlePostInstallmentProof} style={{ padding: '1.5rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
                {/* Customer Details */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                    Customer Full Name <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={proofCustomerName}
                    onChange={(e) => setProofCustomerName(e.target.value)}
                    placeholder="e.g. Maria Clara Santos"
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      outline: 'none',
                      marginBottom: '12px',
                    }}
                  />

                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                    Installation Location / Address
                  </label>
                  <input
                    type="text"
                    value={proofCustomerLocation}
                    onChange={(e) => setProofCustomerLocation(e.target.value)}
                    placeholder="e.g. BGC, Taguig City"
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      outline: 'none',
                      marginBottom: '12px',
                    }}
                  />

                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                    AC Unit Model <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={proofUnitModel}
                    onChange={(e) => setProofUnitModel(e.target.value)}
                    placeholder="e.g. Carrier Aura Inverter 1.5 HP Split Type"
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      outline: 'none',
                      marginBottom: '12px',
                    }}
                  />

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                        Unit Type
                      </label>
                      <select
                        value={proofUnitType}
                        onChange={(e: any) => setProofUnitType(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.85rem',
                          background: '#ffffff',
                        }}
                      >
                        <option value="Split">Split Type</option>
                        <option value="Window">Window Type</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                        Horsepower
                      </label>
                      <select
                        value={proofHorsepower}
                        onChange={(e) => setProofHorsepower(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.85rem',
                          background: '#ffffff',
                        }}
                      >
                        <option value="0.75 HP">0.75 HP</option>
                        <option value="1.0 HP">1.0 HP</option>
                        <option value="1.5 HP">1.5 HP</option>
                        <option value="2.0 HP">2.0 HP</option>
                        <option value="2.5 HP">2.5 HP</option>
                        <option value="3.0 HP">3.0 HP</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Job & Tech Details */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                    Job Order / App Reference No.
                  </label>
                  <input
                    type="text"
                    value={proofJobOrderNo}
                    onChange={(e) => setProofJobOrderNo(e.target.value)}
                    placeholder="e.g. JO-2026-4891"
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      outline: 'none',
                      marginBottom: '12px',
                    }}
                  />

                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                    Lead Installer / Technician
                  </label>
                  <input
                    type="text"
                    value={proofTechnicianName}
                    onChange={(e) => setProofTechnicianName(e.target.value)}
                    placeholder="e.g. Carlos Rivera"
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      outline: 'none',
                      marginBottom: '12px',
                    }}
                  />

                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                    Installation Date
                  </label>
                  <input
                    type="text"
                    value={proofInstallDate}
                    onChange={(e) => setProofInstallDate(e.target.value)}
                    placeholder="e.g. November 2, 2026"
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.88rem',
                      outline: 'none',
                      marginBottom: '12px',
                    }}
                  />

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                        Installation Scope
                      </label>
                      <select
                        value={proofInstallType}
                        onChange={(e) => setProofInstallType(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.85rem',
                          background: '#ffffff',
                        }}
                      >
                        <option value="Standard Back-to-Back Installation">Back-to-Back</option>
                        <option value="High-Rise Bracket Mount">Bracket Mount</option>
                        <option value="Window Wall Opening Standard">Window Opening</option>
                        <option value="Commercial Concealed Line">Concealed Line</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                        Rating Stars
                      </label>
                      <select
                        value={proofRating}
                        onChange={(e) => setProofRating(Number(e.target.value))}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.85rem',
                          background: '#ffffff',
                        }}
                      >
                        <option value={5}>⭐⭐⭐⭐⭐ (5 Stars)</option>
                        <option value={4}>⭐⭐⭐⭐ (4 Stars)</option>
                        <option value={3}>⭐⭐⭐ (3 Stars)</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Paired Photo URLs & Quick Select */}
              <div style={{ marginTop: '4px', marginBottom: '14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
                    <i className="fa-solid fa-camera-retro" style={{ color: '#0284c7', marginRight: '6px' }}></i>
                    Installation Photos (Paired Set)
                  </label>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Upload 2 Photos (Indoor &amp; Outdoor / Angles)</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '5px' }}>Photo 1 (Primary/Indoor)</label>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <label
                        style={{
                          flex: 1,
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1.5px dashed #94a3b8',
                          background: '#ffffff',
                          color: '#0369a1',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: uploadingProofSlot === 1 ? 'wait' : 'pointer',
                          textAlign: 'center',
                        }}
                      >
                        <i className={`fa-solid ${uploadingProofSlot === 1 ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`} style={{ marginRight: '6px' }}></i>
                        {uploadingProofSlot === 1 ? 'Uploading...' : 'Add Photo 1'}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingProofSlot === 1}
                          style={{ display: 'none' }}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingProofSlot(1);
                            try {
                              const url = await compressAndUploadImage(file, 'proofs');
                              setProofPhotoUrl(url);
                            } catch (err: any) {
                              showAlert({ title: 'Upload Failed', message: err?.message || 'Could not upload Photo 1.', type: 'error' });
                            } finally {
                              setUploadingProofSlot(null);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                      <div style={{ width: '48px', height: '48px', borderRadius: '8px', overflow: 'hidden', border: '1px solid #cbd5e1', background: '#0f172a', flexShrink: 0 }}>
                        <img src={proofPhotoUrl || '/hero-bg.png'} alt="P1" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(e: any) => { e.currentTarget.src = '/hero-bg.png'; }} />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '5px' }}>Photo 2 (Paired/Outdoor)</label>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <label
                        style={{
                          flex: 1,
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1.5px dashed #94a3b8',
                          background: '#ffffff',
                          color: '#0369a1',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: uploadingProofSlot === 2 ? 'wait' : 'pointer',
                          textAlign: 'center',
                        }}
                      >
                        <i className={`fa-solid ${uploadingProofSlot === 2 ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}`} style={{ marginRight: '6px' }}></i>
                        {uploadingProofSlot === 2 ? 'Uploading...' : 'Add Photo 2'}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingProofSlot === 2}
                          style={{ display: 'none' }}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingProofSlot(2);
                            try {
                              const url = await compressAndUploadImage(file, 'proofs');
                              setProofPhotoUrl2(url);
                            } catch (err: any) {
                              showAlert({ title: 'Upload Failed', message: err?.message || 'Could not upload Photo 2.', type: 'error' });
                            } finally {
                              setUploadingProofSlot(null);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                      <div style={{ width: '48px', height: '48px', borderRadius: '8px', overflow: 'hidden', border: '1px solid #cbd5e1', background: '#0f172a', flexShrink: 0 }}>
                        <img src={proofPhotoUrl2 || '/hero-bg.png'} alt="P2" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={(e: any) => { e.currentTarget.src = '/hero-bg.png'; }} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Commissioning Remarks / Review Text */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                  Technician Sign-off & Commissioning Notes / Customer Feedback Excerpt
                </label>
                <textarea
                  rows={3}
                  value={proofReview}
                  onChange={(e) => setProofReview(e.target.value)}
                  placeholder="e.g. Unit mounted on anti-vibration rubber pads. Vacuum tested to -30 inHg for 20 mins. Cold airflow recorded at 15.8°C with normal operating current."
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.88rem',
                    outline: 'none',
                    resize: 'vertical',
                  }}
                />
              </div>

              {/* Quality Checklist Summary Tag */}
              <div style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '8px',
                padding: '10px 12px',
                marginBottom: '1.25rem',
                fontSize: '0.78rem',
                color: '#166534',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <i className="fa-solid fa-circle-check" style={{ color: '#16a34a', fontSize: '1rem' }}></i>
                <span>
                  <strong>Standard QA Checklist Applied:</strong> Vacuum Pressure Tested (-30 inHg), Flare Nuts Calibrated, Condensate Gravity Flow Cleared, Dedicated Breaker Verified.
                </span>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowPostProofModal(false)}
                  style={{
                    padding: '0.65rem 1.25rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#475569',
                    fontSize: '0.88rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isPostingProof}
                  style={{
                    padding: '0.65rem 1.4rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                    color: '#ffffff',
                    fontSize: '0.88rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
                    opacity: isPostingProof ? 0.7 : 1,
                  }}
                >
                  <i className={`fa-solid ${isPostingProof ? 'fa-spinner fa-spin' : 'fa-paper-plane'}`}></i>
                  {isPostingProof ? 'Publishing Proof...' : 'Publish to Showcase'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN TECHNICIAN & SCHEDULE SERVICE */}
      {selectedServiceToSchedule && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
          onClick={() => setSelectedServiceToSchedule(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              padding: '1.75rem',
              maxWidth: '520px',
              width: '100%',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
              border: '1px solid #e2e8f0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', borderBottom: '1px solid #f1f5f9', paddingBottom: '0.8rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0f172a', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <i className="fa-solid fa-calendar-check" style={{ color: '#0284c7' }}></i>
                  Assign & Schedule Service
                </h3>
                <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                  Select certified technician and service date before accepting request.
                </p>
              </div>
              <button
                onClick={() => setSelectedServiceToSchedule(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.3rem', color: '#94a3b8', cursor: 'pointer' }}
              >
                &times;
              </button>
            </div>

            {/* Service Summary Card */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '0.85rem 1rem', marginBottom: '1.2rem', fontSize: '0.83rem', color: '#334155', display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>Request #{selectedServiceToSchedule.scheduleNo}</span>
                <span style={{ background: '#fef3c7', color: '#b45309', padding: '2px 8px', borderRadius: '6px', fontWeight: 700, fontSize: '0.75rem' }}>
                  {selectedServiceToSchedule.serviceType}
                </span>
              </div>
              <div><strong>Customer:</strong> {selectedServiceToSchedule.name} ({selectedServiceToSchedule.phone})</div>
              <div><strong>AC Unit:</strong> {selectedServiceToSchedule.item}</div>
              <div><strong>Service Address:</strong> {selectedServiceToSchedule.address}</div>
            </div>

            <form onSubmit={handleConfirmScheduleService} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Select Technician */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  <i className="fa-solid fa-user-gear" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                  Assign Technician *
                </label>
                <select
                  value={scheduleTechId}
                  onChange={(e) => setScheduleTechId(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.9rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.88rem',
                    color: '#0f172a',
                    fontWeight: 600,
                    background: '#ffffff',
                  }}
                >
                  {technicians.length === 0 ? (
                    <option value="">No technicians registered yet</option>
                  ) : (
                    technicians.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.firstName} {t.lastName}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Scheduled Date */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  <i className="fa-solid fa-calendar-days" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                  Service Date *
                </label>
                <input
                  type="date"
                  value={scheduleDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setScheduleDate(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.9rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.88rem',
                    color: '#0f172a',
                    fontWeight: 600,
                  }}
                />
              </div>

              {/* Time Slot */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  <i className="fa-solid fa-clock" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                  Time Slot / Window *
                </label>
                <select
                  value={scheduleTimeSlot}
                  onChange={(e) => setScheduleTimeSlot(e.target.value)}
                  required
                  style={{
                    width: '100%',
                    padding: '0.65rem 0.9rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.88rem',
                    color: '#0f172a',
                    fontWeight: 600,
                    background: '#ffffff',
                  }}
                >
                  <option value="Morning (08:00 AM - 12:00 PM)">Morning (08:00 AM - 12:00 PM)</option>
                  <option value="Afternoon (01:00 PM - 05:00 PM)">Afternoon (01:00 PM - 05:00 PM)</option>
                  <option value="Whole Day (08:00 AM - 05:00 PM)">Whole Day (08:00 AM - 05:00 PM)</option>
                  <option value="09:00 AM Sharp">09:00 AM Sharp</option>
                  <option value="10:30 AM Sharp">10:30 AM Sharp</option>
                  <option value="02:00 PM Sharp">02:00 PM Sharp</option>
                  <option value="03:30 PM Sharp">03:30 PM Sharp</option>
                </select>
              </div>

              {/* Notes */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                  Dispatch Notes & Equipment Instructions
                </label>
                <textarea
                  value={scheduleNotes}
                  onChange={(e) => setScheduleNotes(e.target.value)}
                  rows={2}
                  placeholder="e.g. Bring pressure washer, freon R32 gauge, replacement bracket..."
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.8rem',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.83rem',
                    color: '#0f172a',
                  }}
                />
              </div>

              {/* Buttons */}
              <div style={{ display: 'flex', gap: '10px', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setSelectedServiceToSchedule(null)}
                  style={{
                    flex: 1,
                    padding: '0.65rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#475569',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    flex: 2,
                    padding: '0.65rem',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                    color: 'white',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    boxShadow: '0 4px 10px rgba(2, 132, 199, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                  }}
                >
                  <i className="fa-solid fa-truck-fast"></i>
                  Accept & Dispatch Technician
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MAINTENANCE DETAILS, AC SPECIFICATIONS & TECHNICIAN SCHEDULING */}
      {selectedMaintenanceModal && (() => {
        const customerACs = selectedMaintenanceModal.customer?.registeredACs || [];
        // Match AC by brandModel or location or horsepower
        const matchedAC =
          customerACs.find(
            (ac) =>
              (ac.brandModel && selectedMaintenanceModal.item.toLowerCase().includes(ac.brandModel.toLowerCase())) ||
              (ac.location && selectedMaintenanceModal.item.toLowerCase().includes(ac.location.toLowerCase())) ||
              (ac.horsepower && selectedMaintenanceModal.item.toLowerCase().includes(ac.horsepower.toLowerCase()))
          ) || (customerACs.length === 1 ? customerACs[0] : null);

        return (
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(15, 23, 42, 0.65)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1000,
              padding: '1rem',
            }}
            onClick={() => setSelectedMaintenanceModal(null)}
          >
            <div
              style={{
                background: '#ffffff',
                borderRadius: '20px',
                padding: '1.75rem',
                maxWidth: '640px',
                width: '100%',
                maxHeight: '92vh',
                overflowY: 'auto',
                boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
                border: '1px solid #e2e8f0',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '1.25rem',
                  borderBottom: '1px solid #f1f5f9',
                  paddingBottom: '0.8rem',
                }}
              >
                <div>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: '1.3rem',
                      color: '#0f172a',
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <i className="fa-solid fa-fan" style={{ color: '#0284c7' }}></i>
                    AC Maintenance & Schedule Details
                  </h3>
                  <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                    Schedule #{selectedMaintenanceModal.scheduleNo} • {selectedMaintenanceModal.serviceType}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedMaintenanceModal(null)}
                  style={{ background: 'none', border: 'none', fontSize: '1.3rem', color: '#94a3b8', cursor: 'pointer' }}
                >
                  &times;
                </button>
              </div>

              {/* AC DETAILS CARD */}
              <div
                style={{
                  background: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)',
                  border: '1px solid #bae6fd',
                  borderRadius: '14px',
                  padding: '1.1rem',
                  marginBottom: '1.2rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.75rem',
                    borderBottom: '1px solid #bae6fd',
                    paddingBottom: '0.5rem',
                  }}
                >
                  <span style={{ fontWeight: 800, color: '#0369a1', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-snowflake"></i> Air Conditioner Specifications
                  </span>
                  {matchedAC ? (
                    <span
                      style={{
                        background: matchedAC.purchasedFromStore ? '#dcfce7' : '#ffffff',
                        color: matchedAC.purchasedFromStore ? '#15803d' : '#0369a1',
                        border: '1px solid #bae6fd',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        fontWeight: 700,
                        fontSize: '0.72rem',
                      }}
                    >
                      {matchedAC.purchasedFromStore ? 'FrostTech Store Unit' : 'Customer Enrolled Unit'}
                    </span>
                  ) : (
                    <span style={{ background: '#ffffff', color: '#0369a1', border: '1px solid #bae6fd', padding: '2px 8px', borderRadius: '6px', fontWeight: 700, fontSize: '0.72rem' }}>
                      Unit On Record
                    </span>
                  )}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: '0.75rem',
                    fontSize: '0.83rem',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Brand & Model
                    </div>
                    <div style={{ fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                      {matchedAC?.brandModel || selectedMaintenanceModal.item}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      AC Type
                    </div>
                    <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                      {matchedAC?.acType || 'Split Type Inverter'}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Horsepower / Capacity
                    </div>
                    <div style={{ fontWeight: 700, color: '#0284c7', marginTop: '2px' }}>
                      {matchedAC?.horsepower || '1.5 HP (Standard)'}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Installation Area
                    </div>
                    <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                      {matchedAC?.location || 'Main Residence / Unit'}
                    </div>
                  </div>

                  {matchedAC?.paymentType && (
                    <div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Payment & Price
                      </div>
                      <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
                        {matchedAC.paymentType} {matchedAC.totalPrice ? `(₱${matchedAC.totalPrice.toLocaleString()})` : ''}
                      </div>
                    </div>
                  )}

                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Routine Care Plan
                    </div>
                    <div style={{ fontWeight: 700, color: '#16a34a', marginTop: '2px' }}>
                      <i className="fa-solid fa-circle-check" style={{ marginRight: '4px' }}></i>
                      6-Month Active Monitoring
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Last Maintenance
                    </div>
                    <div style={{ fontWeight: 700, color: '#0369a1', marginTop: '2px' }}>
                      <i className="fa-solid fa-clock-rotate-left" style={{ marginRight: '4px', fontSize: '0.75rem' }}></i>
                      {selectedMaintenanceModal.lastMaintenance || 'First Service (New Unit)'}
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: '0.75rem', paddingTop: '0.6rem', borderTop: '1px solid #bae6fd', fontSize: '0.8rem', color: '#334155' }}>
                  <strong>AC Service Location:</strong> {matchedAC?.fullAddress || selectedMaintenanceModal.address}
                </div>
              </div>

              {/* CUSTOMER INFO CARD */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '0.85rem 1rem',
                  marginBottom: '1.2rem',
                  fontSize: '0.83rem',
                  color: '#334155',
                }}
              >
                <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <i className="fa-solid fa-user" style={{ color: '#0284c7' }}></i> Customer Contact Details
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '6px' }}>
                  <div><strong>Customer:</strong> {selectedMaintenanceModal.name}</div>
                  <div><strong>Phone:</strong> {selectedMaintenanceModal.phone || selectedMaintenanceModal.customer?.phone || 'N/A'}</div>
                  <div><strong>Email:</strong> {selectedMaintenanceModal.customer?.email || 'N/A'}</div>
                  <div><strong>Service Address:</strong> {selectedMaintenanceModal.address}</div>
                </div>
              </div>

              {/* ASSIGN TECHNICIAN & SCHEDULE FORM */}
              <form onSubmit={handleSaveMaintenanceSchedule} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '0.9rem' }}>
                  <h4 style={{ margin: '0 0 0.8rem', fontSize: '0.98rem', color: '#0f172a', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <i className="fa-solid fa-calendar-check" style={{ color: '#0284c7' }}></i>
                    Assign Technician & Configure Schedule
                  </h4>
                </div>

                {/* Select Technician */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                    <i className="fa-solid fa-user-gear" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                    Assign Certified Technician *
                  </label>
                  <select
                    value={maintScheduleTechId}
                    onChange={(e) => setMaintScheduleTechId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.9rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '0.88rem',
                      color: '#0f172a',
                      fontWeight: 600,
                      background: '#ffffff',
                    }}
                  >
                    <option value="">-- Select Technician (or Certified Tech) --</option>
                    {technicians.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.firstName} {t.lastName} {t.techRank ? `(${t.techRank})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                  {/* Scheduled Date */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      <i className="fa-solid fa-calendar-days" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                      Scheduled Date *
                    </label>
                    <input
                      type="date"
                      value={maintScheduleDate}
                      onChange={(e) => setMaintScheduleDate(e.target.value)}
                      required
                      style={{
                        width: '100%',
                        padding: '0.65rem 0.9rem',
                        borderRadius: '8px',
                        border: '1.5px solid #cbd5e1',
                        fontSize: '0.88rem',
                        color: '#0f172a',
                        fontWeight: 600,
                      }}
                    />
                  </div>

                  {/* Time Slot */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      <i className="fa-solid fa-clock" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                      Time Slot Window *
                    </label>
                    <select
                      value={maintScheduleTimeSlot}
                      onChange={(e) => setMaintScheduleTimeSlot(e.target.value)}
                      required
                      style={{
                        width: '100%',
                        padding: '0.65rem 0.9rem',
                        borderRadius: '8px',
                        border: '1.5px solid #cbd5e1',
                        fontSize: '0.88rem',
                        color: '#0f172a',
                        fontWeight: 600,
                        background: '#ffffff',
                      }}
                    >
                      <option value="Morning (08:00 AM - 12:00 PM)">Morning (08:00 AM - 12:00 PM)</option>
                      <option value="Afternoon (01:00 PM - 05:00 PM)">Afternoon (01:00 PM - 05:00 PM)</option>
                      <option value="Whole Day (08:00 AM - 05:00 PM)">Whole Day (08:00 AM - 05:00 PM)</option>
                      <option value="09:00 AM Sharp">09:00 AM Sharp</option>
                      <option value="10:30 AM Sharp">10:30 AM Sharp</option>
                      <option value="02:00 PM Sharp">02:00 PM Sharp</option>
                      <option value="03:30 PM Sharp">03:30 PM Sharp</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.8rem' }}>
                  {/* Last Maintenance Date */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      <i className="fa-solid fa-clock-rotate-left" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                      Last Maintenance Date
                    </label>
                    <input
                      type="date"
                      value={maintLastDate}
                      onChange={(e) => setMaintLastDate(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.65rem 0.9rem',
                        borderRadius: '8px',
                        border: '1.5px solid #cbd5e1',
                        fontSize: '0.88rem',
                        color: '#0f172a',
                        fontWeight: 600,
                      }}
                    />
                    <span style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '3px', display: 'block' }}>
                      Leave blank if first service for new unit
                    </span>
                  </div>

                  {/* Maintenance Status */}
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                      <i className="fa-solid fa-chart-line" style={{ color: '#0284c7', marginRight: '5px' }}></i>
                      Maintenance Status *
                    </label>
                    <select
                      value={maintStatus}
                      onChange={(e) => setMaintStatus(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '0.65rem 0.9rem',
                        borderRadius: '8px',
                        border: '1.5px solid #cbd5e1',
                        fontSize: '0.88rem',
                        color: '#0f172a',
                        fontWeight: 600,
                        background: '#ffffff',
                      }}
                    >
                      <option value="SCHEDULED">SCHEDULED (Upcoming / Assigned)</option>
                      <option value="OVERDUE">OVERDUE (Needs Immediate Inspection)</option>
                      <option value="COMPLETED">COMPLETED (Maintenance Finished)</option>
                    </select>
                  </div>
                </div>

                {/* Special Notes & Dispatch Instructions */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#334155', marginBottom: '5px' }}>
                    Technician Notes & Equipment Checklist
                  </label>
                  <textarea
                    value={maintNotes}
                    onChange={(e) => setMaintNotes(e.target.value)}
                    rows={2}
                    placeholder="e.g. Check evaporator coils, clean indoor filters, test R32 refrigerant operating pressure..."
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.8rem',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '0.83rem',
                      color: '#0f172a',
                    }}
                  />
                </div>

                {/* Modal Action Buttons */}
                <div style={{ display: 'flex', gap: '10px', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setSelectedMaintenanceModal(null)}
                    style={{
                      flex: 1,
                      minWidth: '100px',
                      padding: '0.7rem',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      background: '#f8fafc',
                      color: '#475569',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSend6MonthReminder(selectedMaintenanceModal)}
                    style={{
                      padding: '0.7rem 1.1rem',
                      borderRadius: '10px',
                      border: '1.5px solid #d97706',
                      background: '#fffbeb',
                      color: '#b45309',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-paper-plane"></i> Send 6-Mo Notif
                  </button>

                  <button
                    type="submit"
                    disabled={isSavingMaintenance}
                    style={{
                      flex: 2,
                      minWidth: '180px',
                      padding: '0.7rem',
                      borderRadius: '10px',
                      border: 'none',
                      background: isSavingMaintenance ? '#94a3b8' : 'linear-gradient(135deg, #052e80 0%, #0b3080 100%)',
                      color: 'white',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      cursor: isSavingMaintenance ? 'not-allowed' : 'pointer',
                      boxShadow: '0 4px 10px rgba(2, 132, 199, 0.3)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className={`fa-solid ${isSavingMaintenance ? 'fa-spinner fa-spin' : 'fa-calendar-check'}`}></i>
                    {isSavingMaintenance ? 'Saving...' : 'Save & Schedule Technician'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ======================================================== */}
      {/* MODAL: SERVICE MODIFICATION REVIEW & APPROVAL */}
      {/* ======================================================== */}
      {reviewingModJob && (() => {
        const details = parseModificationDetails(reviewingModJob.notes);
        const originalService = details?.original || reviewingModJob.type || 'Regular Cleaning';
        const modifiedService = details?.modified || 'Service Modification';
        const modifiedAmount = details?.amount || '0';
        const remarks = details?.remarks || 'No remarks provided.';
        const proofImg = details?.proof;

        return (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.7)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 1100,
              padding: '1rem',
            }}
            onClick={() => setReviewingModJob(null)}
          >
            <div
              style={{
                background: '#ffffff',
                borderRadius: '20px',
                width: '100%',
                maxWidth: '640px',
                maxHeight: '92vh',
                overflowY: 'auto',
                boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.35)',
                border: '1px solid #e2e8f0',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div
                style={{
                  padding: '1.25rem 1.5rem',
                  borderBottom: '1px solid #e2e8f0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
                  borderTopLeftRadius: '20px',
                  borderTopRightRadius: '20px',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        background: '#fef3c7',
                        color: '#b45309',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        border: '1px solid #fde68a',
                      }}
                    >
                      <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: '4px' }}></i>
                      APPROVAL REQUIRED
                    </span>
                    <span style={{ color: '#64748b', fontSize: '0.8rem', fontWeight: 600 }}>
                      {reviewingModJob.dispatchNo}
                    </span>
                  </div>
                  <h3 style={{ margin: '4px 0 0', fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                    Review Service Modification
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReviewingModJob(null)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    fontSize: '1.5rem',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    lineHeight: 1,
                  }}
                >
                  &times;
                </button>
              </div>

              {/* Body */}
              <div style={{ padding: '1.5rem' }}>
                {/* Customer & Unit Info Bar */}
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.85rem' }}>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Customer</span>
                      <strong style={{ color: '#0f172a' }}>{reviewingModJob.name}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Assigned Technician</span>
                      <strong style={{ color: '#0284c7' }}>
                        <i className="fa-solid fa-user-gear" style={{ marginRight: '4px' }}></i>
                        {reviewingModJob.assignedTechName || (reviewingModJob.technicians && reviewingModJob.technicians[0] ? `${reviewingModJob.technicians[0].firstName} ${reviewingModJob.technicians[0].lastName}` : 'Senior Tech')}
                      </strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>AC Unit / Location</span>
                      <strong style={{ color: '#0f172a' }}>{reviewingModJob.item}</strong>
                      <div style={{ color: '#64748b', fontSize: '0.78rem' }}>{(reviewingModJob.location || '').split('| COORDS:')[0].trim()}</div>
                    </div>
                    <div>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.75rem' }}>Scheduled Date</span>
                      <strong style={{ color: '#0f172a' }}>{reviewingModJob.scheduledDate || 'N/A'}</strong>
                    </div>
                  </div>
                </div>

                {/* Service Upgrade Comparison Cards */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: '0.75rem', alignItems: 'center', marginBottom: '1.25rem' }}>
                  {/* Original */}
                  <div style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '1rem', textAlign: 'center' }}>
                    <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700, letterSpacing: '0.05em' }}>
                      Customer Booked
                    </span>
                    <h4 style={{ margin: '6px 0 2px', fontSize: '1rem', fontWeight: 700, color: '#334155' }}>
                      {originalService}
                    </h4>
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Original Service</span>
                  </div>

                  <div style={{ color: '#94a3b8', fontSize: '1.25rem' }}>
                    <i className="fa-solid fa-arrow-right"></i>
                  </div>

                  {/* Modified */}
                  <div style={{ background: '#eff6ff', border: '2px solid #3b82f6', borderRadius: '12px', padding: '1rem', textAlign: 'center' }}>
                    <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#1d4ed8', fontWeight: 700, letterSpacing: '0.05em' }}>
                      Technician Upgraded
                    </span>
                    <h4 style={{ margin: '6px 0 2px', fontSize: '1rem', fontWeight: 800, color: '#1d4ed8' }}>
                      {modifiedService}
                    </h4>
                    <span style={{ fontSize: '1rem', fontWeight: 800, color: '#15803d' }}>
                      ₱{Number(modifiedAmount.replace(/,/g, '')).toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Technician Assessment & Justification */}
                <div style={{ marginBottom: '1.25rem' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.35rem' }}>
                    <i className="fa-solid fa-comment-medical" style={{ marginRight: '6px', color: '#0284c7' }}></i>
                    Technician Findings &amp; Adjustment Reason
                  </label>
                  <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '0.85rem', fontSize: '0.85rem', color: '#1e293b', lineHeight: 1.5 }}>
                    {remarks}
                  </div>
                </div>

                {/* Photo Proof Uploaded by Tech */}
                <div style={{ marginBottom: '1.5rem' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.35rem' }}>
                    <i className="fa-solid fa-camera" style={{ marginRight: '6px', color: '#d97706' }}></i>
                    Photo Proof Attached by Technician
                  </label>
                  {proofImg ? (
                    <div style={{ border: '2px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden', background: '#000000', display: 'flex', justifyContent: 'center', alignItems: 'center', maxHeight: '280px' }}>
                      <img
                        src={proofImg}
                        alt="Technician Service Proof"
                        style={{ maxWidth: '100%', maxHeight: '280px', objectFit: 'contain' }}
                      />
                    </div>
                  ) : (
                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '1rem', color: '#b91c1c', fontSize: '0.85rem', textAlign: 'center' }}>
                      <i className="fa-solid fa-circle-exclamation" style={{ marginRight: '6px' }}></i>
                      No photo proof was attached to this request.
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.75rem' }}>
                  <button
                    type="button"
                    disabled={isProcessingModReview}
                    onClick={() => handleRejectModification(reviewingModJob)}
                    style={{
                      padding: '0.85rem',
                      borderRadius: '10px',
                      border: '1px solid #ef4444',
                      background: '#fff5f5',
                      color: '#dc2626',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      cursor: isProcessingModReview ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                    }}
                  >
                    <i className="fa-solid fa-xmark"></i>
                    Reject &amp; Revert
                  </button>

                  <button
                    type="button"
                    disabled={isProcessingModReview}
                    onClick={() => handleApproveModification(reviewingModJob)}
                    style={{
                      padding: '0.85rem',
                      borderRadius: '10px',
                      border: 'none',
                      background: isProcessingModReview ? '#94a3b8' : 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)',
                      color: '#ffffff',
                      fontWeight: 700,
                      fontSize: '0.92rem',
                      cursor: isProcessingModReview ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 12px rgba(22, 163, 74, 0.3)',
                    }}
                  >
                    <i className={`fa-solid ${isProcessingModReview ? 'fa-spinner fa-spin' : 'fa-check-double'}`}></i>
                    {isProcessingModReview ? 'Processing...' : 'Approve Modification & Issue Invoice'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: FLAGGED AC UNIT TAMPERING REPORT */}
      {selectedFlaggedJob && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.7)',
            backdropFilter: 'blur(6px)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setSelectedFlaggedJob(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '540px',
              padding: '2rem',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.35)',
              position: 'relative',
              border: '1px solid #fecaca',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #fee2e2', paddingBottom: '1rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.4rem', border: '1px solid #fca5a5' }}>
                  <i className="fa-solid fa-triangle-exclamation"></i>
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#991b1b' }}>
                    AC Unit Flag Report
                  </h3>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#dc2626', background: '#fef2f2', padding: '1px 7px', borderRadius: '4px', border: '1px solid #fecaca', display: 'inline-block', marginTop: '3px' }}>
                    <i className="fa-solid fa-ban" style={{ marginRight: '4px' }}></i> VOIDS STANDARD WARRANTY
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFlaggedJob(null)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.3rem', cursor: 'pointer', padding: '4px' }}
                title="Close"
              >
                &times;
              </button>
            </div>

            {/* Job Summary */}
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.85rem' }}>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.78rem', display: 'block' }}>Dispatch Number</span>
                <strong style={{ color: '#0f172a' }}>{selectedFlaggedJob.dispatchNo}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.78rem', display: 'block' }}>Customer Name</span>
                <strong style={{ color: '#0f172a' }}>{selectedFlaggedJob.name}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.78rem', display: 'block' }}>AC Unit</span>
                <strong style={{ color: '#0f172a' }}>{selectedFlaggedJob.item}</strong>
              </div>
              <div>
                <span style={{ color: '#64748b', fontSize: '0.78rem', display: 'block' }}>Service Type</span>
                <strong style={{ color: '#0f172a' }}>{selectedFlaggedJob.type || 'Service'}</strong>
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <span style={{ color: '#64748b', fontSize: '0.78rem', display: 'block' }}>Service Location</span>
                <span style={{ color: '#334155', fontWeight: 600 }}>{selectedFlaggedJob.location?.split('| COORDS:')[0].trim()}</span>
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <span style={{ color: '#64748b', fontSize: '0.78rem', display: 'block' }}>Reporting Technician</span>
                <span style={{ color: '#0284c7', fontWeight: 700 }}>
                  <i className="fa-solid fa-user-gear" style={{ marginRight: '5px' }}></i>
                  {selectedFlaggedJob.assignedTechName || (selectedFlaggedJob.technicians && selectedFlaggedJob.technicians[0] ? `${selectedFlaggedJob.technicians[0].firstName} ${selectedFlaggedJob.technicians[0].lastName}` : 'Assigned Technician')}
                </span>
              </div>
            </div>

            {/* Full Report Details */}
            <div style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                <i className="fa-solid fa-clipboard-list" style={{ color: '#dc2626', marginRight: '6px' }}></i>
                Technician's Observed Tampering / Damage Notes:
              </label>
              <div
                style={{
                  background: '#fef2f2',
                  border: '1.5px solid #fca5a5',
                  borderRadius: '10px',
                  padding: '1rem',
                  fontSize: '0.9rem',
                  color: '#7f1d1d',
                  lineHeight: 1.5,
                  fontWeight: 500,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {selectedFlaggedJob.notes || 'No description provided.'}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => setSelectedFlaggedJob(null)}
                style={{
                  padding: '0.65rem 1.4rem',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  color: '#475569',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontSize: '0.88rem',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}