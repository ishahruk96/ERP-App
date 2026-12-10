import AsyncStorage from "@react-native-async-storage/async-storage";

export const BASE_URL = "http://erp.byteheart.com";
const TOKEN_KEYS = ["token", "user_token"];
export type SalesAction = { label: string; method: string; path: string; defaultBody?: unknown };
export type SalesSection = { key: string; title: string; description: string; icon: string; listPath?: string; actions?: SalesAction[] };

const blank = (body: unknown): SalesAction => ({ label: "Create", method: "POST", path: "", defaultBody: body });
const today = new Date().toISOString().slice(0, 10);
const commonLine = { lineNumber: 1, productID: 1, description: "", quantity: 1, unitPrice: 0, discountPercent: 0, discountAmount: 0, taxPercent: 0, taxAmount: 0, lineTotal: 0 };

export const SALES_SECTIONS: SalesSection[] = [
  { key: "dashboard", title: "Dashboard", description: "Sales, receivables and open document overview", icon: "speedometer-outline", listPath: "/api/sales/dashboard" },
  { key: "customers", title: "Customers", description: "Customer master, contact, credit control and addresses", icon: "people-outline", listPath: "/api/sales/customers?search=&groupId=&activeOnly=false", actions: [blank({ customerName: "", customerGroupID: null, contactPerson: "", email: "", phone: "", mobile: "", taxNumber: "", creditLimit: 0, paymentTermDays: 0, openingBalance: 0, organizationID: null, salespersonID: null, notes: "", isActive: true, addresses: [] })] },
  { key: "customer-groups", title: "Customer Groups", description: "Default discount and payment terms per group", icon: "people-circle-outline", listPath: "/api/sales/customer-groups?activeOnly=false", actions: [blank({ groupName: "", description: "", defaultDiscountPercent: 0, defaultPaymentTermDays: 0, isActive: true })] },
  { key: "products", title: "Products", description: "Goods and service catalogue with tax and pricing", icon: "cube-outline", listPath: "/api/sales/products?search=&activeOnly=false", actions: [blank({ productCode: "", productName: "", description: "", productType: "Goods", unitOfMeasure: "Pcs", unitPrice: 0, taxPercent: 0, revenueAccountID: null, isActive: true })] },
  { key: "prices", title: "Price Rules", description: "Customer, group and quantity-based price rules", icon: "pricetags-outline", listPath: "/api/sales/price-rules?productId=", actions: [blank({ productID: 1, customerGroupID: null, customerID: null, minQuantity: 0, unitPrice: null, discountPercent: 0, effectiveFrom: today, effectiveTo: null, isActive: true })] },
  { key: "salespersons", title: "Salespersons", description: "Sales targets, employees and commission settings", icon: "briefcase-outline", listPath: "/api/sales/salespersons?activeOnly=false", actions: [blank({ employeeID: 1, commissionPercent: 0, monthlyTarget: 0, isActive: true })] },
  { key: "quotations", title: "Quotations", description: "Draft, send, accept, reject and convert quotations", icon: "document-text-outline", listPath: "/api/sales/quotations?customerId=&status=&fromDate=&toDate=&search=", actions: [blank({ quotationDate: today, validUntil: null, customerID: 1, salespersonID: null, organizationID: 1, projectID: 1, headerDiscountAmount: 0, shippingCharge: 0, notes: "", terms: "", lines: [commonLine] }), { label: "Send", method: "POST", path: "/api/sales/quotations/1/send" }, { label: "Accept", method: "POST", path: "/api/sales/quotations/1/accept" }, { label: "Convert to order", method: "POST", path: "/api/sales/quotations/1/convert" }] },
  { key: "orders", title: "Orders", description: "Create, confirm, close, reopen or cancel sales orders", icon: "cart-outline", listPath: "/api/sales/orders?customerId=&status=&fromDate=&toDate=&search=", actions: [blank({ orderDate: today, expectedDeliveryDate: null, customerID: 1, salespersonID: null, organizationID: 1, projectID: 1, customerPONumber: "", shippingAddressID: null, headerDiscountAmount: 0, shippingCharge: 0, notes: "", lines: [commonLine] }), { label: "Confirm", method: "POST", path: "/api/sales/orders/1/confirm" }, { label: "Cancel", method: "POST", path: "/api/sales/orders/1/cancel" }] },
  { key: "deliveries", title: "Deliveries", description: "Fulfil orders and track carrier, vehicle and tracking data", icon: "car-outline", listPath: "/api/sales/deliveries?customerId=&status=&fromDate=&toDate=&search=", actions: [{ label: "Create for order", method: "POST", path: "/api/sales/orders/1/deliveries", defaultBody: { deliveryDate: today, shippingAddress: "", carrierName: "", vehicleNumber: "", trackingNumber: "", notes: "", lines: [{ salesOrderDetailID: 1, quantity: 1 }] } }, { label: "Cancel", method: "POST", path: "/api/sales/deliveries/1/cancel" }] },
  { key: "invoices", title: "Invoices", description: "Draft, post, cancel, delete and monitor outstanding invoices", icon: "receipt-outline", listPath: "/api/sales/invoices?customerId=&salesOrderId=&status=&fromDate=&toDate=&search=", actions: [{ label: "Create", method: "POST", path: "/api/sales/invoices", defaultBody: { invoiceDate: today, dueDate: today, customerID: 1, salesOrderID: null, salespersonID: null, organizationID: 1, projectID: 1, customerPONumber: "", billingAddress: "", headerDiscountAmount: 0, shippingCharge: 0, notes: "", lines: [commonLine] } }, { label: "Post", method: "POST", path: "/api/sales/invoices/1/post" }, { label: "Cancel", method: "POST", path: "/api/sales/invoices/1/cancel", defaultBody: { reason: "" } }, { label: "Outstanding", method: "GET", path: "/api/sales/invoices/outstanding" }] },
  { key: "payments", title: "Payments", description: "Receive, allocate and reverse customer payments", icon: "wallet-outline", listPath: "/api/sales/payments?customerId=&status=&fromDate=&toDate=&search=", actions: [{ label: "Receive payment", method: "POST", path: "/api/sales/payments", defaultBody: { paymentDate: today, customerID: 1, amount: 0, paymentMethod: "Cash", depositAccountID: 1, referenceNumber: "", organizationID: 1, projectID: 1, notes: "" } }, { label: "Allocate", method: "POST", path: "/api/sales/payments/1/allocations", defaultBody: { allocations: [] } }, { label: "Cancel", method: "POST", path: "/api/sales/payments/1/cancel", defaultBody: { reason: "" } }] },
  { key: "credit-notes", title: "Credit Notes", description: "Draft, post, cancel and apply customer credit notes", icon: "return-down-back-outline", listPath: "/api/sales/returns?customerId=&status=&fromDate=&toDate=&search=", actions: [{ label: "Create", method: "POST", path: "/api/sales/returns", defaultBody: { returnDate: today, customerID: 1, invoiceID: null, returnType: "GoodsReturn", reason: "", organizationID: 1, projectID: 1, notes: "", lines: [commonLine] } }, { label: "Post", method: "POST", path: "/api/sales/returns/1/post" }, { label: "Allocate", method: "POST", path: "/api/sales/returns/1/allocations", defaultBody: { allocations: [] } }, { label: "Cancel", method: "POST", path: "/api/sales/returns/1/cancel", defaultBody: { reason: "" } }] },
  { key: "commissions", title: "Commissions", description: "Approve commissions and transfer them to payroll", icon: "cash-outline", listPath: "/api/sales/commissions?salespersonId=&status=&fromDate=&toDate=", actions: [{ label: "Approve", method: "POST", path: "/api/sales/commissions/approve", defaultBody: { ids: [] } }, { label: "Transfer to payroll", method: "POST", path: "/api/sales/commissions/transfer", defaultBody: { ids: [], periodId: 1 } }] },
  { key: "reports", title: "Reports", description: "Sales summary, customer aging and customer statements", icon: "bar-chart-outline", listPath: "/api/sales/reports/summary?fromDate=2026-01-01&toDate=2026-12-31&groupBy=customer", actions: [{ label: "Customer aging", method: "GET", path: "/api/sales/reports/aging" }, { label: "Sales summary", method: "GET", path: "/api/sales/reports/summary?fromDate=2026-01-01&toDate=2026-12-31&groupBy=customer" }, { label: "Customer statement", method: "GET", path: "/api/sales/customers/1/statement?fromDate=2026-01-01&toDate=2026-12-31" }] },
];

export async function getStoredToken() { for (const key of TOKEN_KEYS) { const token = await AsyncStorage.getItem(key); if (token) return token; } return null; }
async function getStoredRefreshToken() { return (await AsyncStorage.getItem("refresh_token")) || (await AsyncStorage.getItem("user_refresh_token")); }
async function refreshAccessToken() {
  const refreshToken = await getStoredRefreshToken(); if (!refreshToken) return null;
  try {
    const response = await fetch(`${BASE_URL}/api/auth/refresh-token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ RefreshToken: refreshToken }) });
    const data = await response.json();
    if (!response.ok || !data?.Success || !data?.Token) return null;
    await Promise.all([AsyncStorage.setItem("token", data.Token), AsyncStorage.setItem("user_token", data.Token)]);
    if (data.RefreshToken) await Promise.all([AsyncStorage.setItem("refresh_token", data.RefreshToken), AsyncStorage.setItem("user_refresh_token", data.RefreshToken)]);
    return data.Token as string;
  } catch { return null; }
}
async function requestWithToken(path: string, options: RequestInit, token: string) {
  const headers = new Headers(options.headers); headers.set("Accept", "application/json"); headers.set("Authorization", `Bearer ${token}`); if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  return fetch(`${BASE_URL}${path}`, { ...options, headers });
}
export async function salesRequest(path: string, options: RequestInit = {}) {
  const token = await getStoredToken(); if (!token) throw new Error("No login token found. Please log in again.");
  let response = await requestWithToken(path, options, token);
  if (response.status === 401) { const refreshed = await refreshAccessToken(); if (refreshed) response = await requestWithToken(path, options, refreshed); }
  const text = await response.text(); let data: unknown = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) { const obj = data as { message?: string; Message?: string; error?: string }; throw new Error(obj?.message || obj?.Message || obj?.error || `Request failed (${response.status})`); }
  return data;
}
