// Single source of truth for every list in the tracker.
// Add a field here and it appears in the table, the form and the CSV export.

export type FieldType =
  | "text"
  | "textarea"
  | "select"
  | "date"
  | "number"
  | "money"
  | "percent"
  | "vendor"
  | "email"
  | "phone"
  /** several options from a list */
  | "multi"
  /** free text, with the options (and values already used) offered as suggestions */
  | "suggest"
  /** uploaded files (Vercel Blob) */
  | "files";

export interface FileRef {
  name: string;
  pathname: string;
  url: string;
  size?: number;
  contentType?: string;
  uploadedAt?: string;
  by?: string;
}

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  required?: boolean;
  /** Hide from the table (still in the form and CSV). */
  hideInTable?: boolean;
  /** Column heading in the table, when it should differ from the form label. */
  tableLabel?: string;
}

export interface Rec {
  id: string;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
  [key: string]: unknown;
}

export interface Computed {
  key: string;
  label: string;
  type: "money" | "number";
  fn: (r: Rec) => number | null;
}

export interface Collection {
  key: CollectionKey;
  label: string;
  singular: string;
  icon: string;
  description: string;
  titleField: string;
  statusField?: string;
  /** Shown small and grey under the first column's value in the table. */
  subtitleField?: string;
  /** Hide the "Updated" column in the table. */
  hideUpdated?: boolean;
  /** Show priority as a coloured dot instead of a pill. */
  priorityDot?: boolean;
  /** Show file fields in the table as "Uploaded (n)" / "None" instead of file names. */
  filesAsStatus?: boolean;
  fields: Field[];
  computed?: Computed[];
}

export const TRADES = [
  "Interior Design",
  "Main Contractor",
  "Electrical",
  "Plumbing",
  "Air-Conditioning",
  "Carpentry & Joinery",
  "Ceiling & Partition",
  "Flooring",
  "Painting",
  "Glass & Aluminium",
  "IT & Network",
  "CCTV & Access Control",
  "Furniture",
  "Signage & Branding",
  "Cleaning",
  "Movers",
  "Landlord / Building Mgmt",
  "Permit & Admin",
  "Utilities",
  "Other",
];

export const AREAS = [
  "Whole Office",
  "Reception",
  "Open Office",
  "Director Room",
  "Meeting Room",
  "Studio",
  "Pantry",
  "Server / IT Room",
  "Storage",
  "Washroom",
  "Cosplay Room",
  "Entertainment Room",
  "Theatre Room",
  "Production Area",
  "Resting Room",
  "Exterior / Entrance",
];

export const PRIORITY = ["High", "Medium", "Low"];

/** Vendor status tags. A vendor can have several at once, e.g. "Advance Payment Paid" + "Pending Tenancy Agreement". */
export const VENDOR_STATUS = [
  "Pending Requirement",
  "Pending Invoice/Quotation",
  "Pending Document",
  "Invoice/Quotation Received",
  "Pending Payment",
  "Deposit Paid",
  "Advance Payment Paid",
  "Fully Paid",
  "Pending Tenancy Agreement",
  "Pending Installation",
  "Completed",
  "Cancelled",
];

export const ROLE_SUGGESTIONS = [
  "Landlord / Sales Executive",
  "Interior Design, Build",
  "Audio System & Engineer",
  "Coffee Machine",
  "Security System Supplier",
  "Signage",
  "Fibre Internet",
  "Smart Frost",
  ...TRADES,
];

/** Colour of each status pill, by label. */
export const STATUS_COLORS: Record<string, string> = {
  // generic
  "Not started": "gray",
  "In progress": "blue",
  "On hold": "orange",
  Done: "green",
  // vendors
  Shortlisted: "gray",
  Quoting: "blue",
  Engaged: "green",
  "Not selected": "red",
  // quotations
  Pending: "gray",
  "Under review": "blue",
  Approved: "green",
  Rejected: "red",
  // payments
  Paid: "green",
  Overdue: "red",
  Deposit: "purple",
  Progress: "blue",
  Final: "teal",
  Retention: "gray",
  // purchases
  "To order": "gray",
  Ordered: "blue",
  Delivered: "teal",
  Installed: "green",
  "To move": "orange",
  Moved: "green",
  // snags
  Open: "red",
  Fixed: "teal",
  Verified: "green",
  // vendor status tags
  "Pending Requirement": "yellow",
  "Pending Invoice/Quotation": "yellow",
  "Pending Document": "yellow",
  "Invoice/Quotation Received": "blue",
  "Pending Payment": "orange",
  "Deposit Paid": "teal",
  "Advance Payment Paid": "teal",
  "Fully Paid": "green",
  "Pending Tenancy Agreement": "yellow",
  "Pending Installation": "purple",
  Completed: "green",
  Cancelled: "red",
  // priority
  High: "red",
  Medium: "yellow",
  Low: "gray",
};

export const COLLECTIONS: Collection[] = [
  {
    key: "jobs",
    label: "Jobs & Tasks",
    singular: "Job",
    icon: "🛠️",
    description: "Every piece of work for the new office: who does it, where, by when.",
    titleField: "title",
    statusField: "status",
    fields: [
      { key: "title", label: "Job / Task", type: "text", required: true },
      { key: "area", label: "Area", type: "select", options: AREAS },
      { key: "category", label: "Category", type: "select", options: TRADES },
      { key: "vendor", label: "Vendor", type: "vendor" },
      { key: "pic", label: "PIC (ARx)", type: "text" },
      { key: "start", label: "Start", type: "date", hideInTable: true },
      { key: "due", label: "Due", type: "date" },
      { key: "status", label: "Status", type: "select", options: ["Not started", "In progress", "On hold", "Done"] },
      { key: "progress", label: "Progress", type: "percent" },
      { key: "priority", label: "Priority", type: "select", options: PRIORITY },
      { key: "completed", label: "Completed", type: "date", hideInTable: true },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
  {
    key: "vendors",
    label: "Vendors",
    singular: "Vendor",
    icon: "🏢",
    description: "Contractors, suppliers and service providers, with contacts, status and their invoices or quotations.",
    titleField: "company",
    statusField: "status",
    subtitleField: "role",
    hideUpdated: true,
    priorityDot: true,
    filesAsStatus: true,
    fields: [
      { key: "contact", label: "Contact Person", type: "text" },
      { key: "role", label: "Role / Service", type: "suggest", options: ROLE_SUGGESTIONS, hideInTable: true },
      { key: "phone", label: "Phone", type: "phone", hideInTable: true },
      { key: "email", label: "Email", type: "email", hideInTable: true },
      { key: "status", label: "Status", type: "multi", options: VENDOR_STATUS },
      { key: "company", label: "Company", type: "text", required: true },
      { key: "budget", label: "Budget", type: "money" },
      { key: "cost", label: "Cost", type: "money" },
      { key: "files", label: "Invoice / Quotation", tableLabel: "Documents", type: "files" },
      { key: "priority", label: "Priority", type: "select", options: PRIORITY },
      { key: "regNo", label: "SSM / Reg. No", type: "text", hideInTable: true },
      { key: "address", label: "Address", type: "textarea", hideInTable: true },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
  {
    key: "quotations",
    label: "Quotations",
    singular: "Quotation",
    icon: "📄",
    description: "Quotes received. Approved quotes count towards committed spend.",
    titleField: "scope",
    statusField: "status",
    fields: [
      { key: "quoteNo", label: "Quote No", type: "text" },
      { key: "vendor", label: "Vendor", type: "vendor", required: true },
      { key: "scope", label: "Job / Scope", type: "text", required: true },
      { key: "category", label: "Category", type: "select", options: TRADES },
      { key: "received", label: "Received", type: "date" },
      { key: "amount", label: "Amount", type: "money", required: true },
      { key: "validUntil", label: "Valid Until", type: "date", hideInTable: true },
      { key: "status", label: "Status", type: "select", options: ["Pending", "Under review", "Approved", "Rejected"] },
      { key: "approvedBy", label: "Approved By", type: "text" },
      { key: "files", label: "Quotation file", type: "files" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
  {
    key: "payments",
    label: "Payments",
    singular: "Payment",
    icon: "💸",
    description: "Deposits, progress and final payments to vendors.",
    titleField: "scope",
    statusField: "status",
    fields: [
      { key: "vendor", label: "Vendor", type: "vendor", required: true },
      { key: "scope", label: "Job / Scope", type: "text" },
      { key: "quoteNo", label: "Quote No", type: "text", hideInTable: true },
      { key: "stage", label: "Stage", type: "select", options: ["Deposit", "Progress", "Final", "Retention"] },
      { key: "invoiceNo", label: "Invoice No", type: "text" },
      { key: "amount", label: "Amount", type: "money", required: true },
      { key: "due", label: "Due", type: "date" },
      { key: "paidOn", label: "Paid On", type: "date" },
      { key: "status", label: "Status", type: "select", options: ["Pending", "Paid", "Overdue"] },
      { key: "files", label: "Invoice / Receipt", type: "files" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
  {
    key: "purchases",
    label: "Purchases",
    singular: "Item",
    icon: "🪑",
    description: "Furniture, IT equipment, appliances and supplies to buy.",
    titleField: "item",
    statusField: "status",
    fields: [
      { key: "item", label: "Item", type: "text", required: true },
      { key: "category", label: "Category", type: "select", options: ["Furniture", "IT & Network", "Appliances", "Signage & Branding", "Pantry", "Stationery & Supplies", "Decor & Plants", "Safety & First Aid", "Other"] },
      { key: "qty", label: "Qty", type: "number" },
      { key: "unitPrice", label: "Unit Price", type: "money" },
      { key: "supplier", label: "Supplier", type: "vendor" },
      { key: "orderDate", label: "Ordered", type: "date", hideInTable: true },
      { key: "eta", label: "ETA", type: "date" },
      { key: "status", label: "Status", type: "select", options: ["To order", "Ordered", "Delivered", "Installed", "To move", "Moved"] },
      { key: "area", label: "Area", type: "select", options: AREAS },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
    computed: [
      {
        key: "total",
        label: "Total",
        type: "money",
        fn: (r) => {
          const q = Number(r.qty), p = Number(r.unitPrice);
          return Number.isFinite(q) && Number.isFinite(p) && r.qty !== "" && r.unitPrice !== "" && r.qty != null && r.unitPrice != null ? q * p : null;
        },
      },
    ],
  },
  {
    key: "snags",
    label: "Snags",
    singular: "Snag",
    icon: "🔧",
    description: "Defects and issues found during and after renovation.",
    titleField: "issue",
    statusField: "status",
    fields: [
      { key: "issue", label: "Issue / Defect", type: "text", required: true },
      { key: "area", label: "Area", type: "select", options: AREAS },
      { key: "vendor", label: "Vendor Responsible", type: "vendor" },
      { key: "raised", label: "Raised", type: "date" },
      { key: "priority", label: "Priority", type: "select", options: PRIORITY },
      { key: "status", label: "Status", type: "select", options: ["Open", "In progress", "Fixed", "Verified"] },
      { key: "fixedOn", label: "Fixed On", type: "date", hideInTable: true },
      { key: "files", label: "Photos", type: "files" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
  {
    key: "milestones",
    label: "Milestones",
    singular: "Milestone",
    icon: "🚩",
    description: "Key dates from signing the tenancy to move-in day.",
    titleField: "title",
    statusField: "status",
    fields: [
      { key: "title", label: "Milestone", type: "text", required: true },
      { key: "target", label: "Target Date", type: "date" },
      { key: "status", label: "Status", type: "select", options: ["Not started", "In progress", "Done"] },
      { key: "owner", label: "Owner", type: "text" },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
];

export type CollectionKey =
  | "jobs"
  | "vendors"
  | "quotations"
  | "payments"
  | "purchases"
  | "snags"
  | "milestones";

export const COLLECTION_KEYS = COLLECTIONS.map((c) => c.key) as CollectionKey[];

export function getCollection(key: string): Collection | undefined {
  return COLLECTIONS.find((c) => c.key === key);
}

export const SUGGESTED_MILESTONES = [
  "Tenancy agreement signed",
  "Floor plan & interior design finalised",
  "Renovation approval (building management / local council)",
  "Renovation starts",
  "Electrical, data & CCTV cabling done",
  "Air-conditioning installed",
  "Ceiling, partition & painting done",
  "Internet line activated",
  "Furniture delivered & installed",
  "Signage installed",
  "Final inspection & snag list closed",
  "Move-in day",
];

export interface Settings {
  budget?: number;
  moveInDate?: string;
  officeName?: string;
}
