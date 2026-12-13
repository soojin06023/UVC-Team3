// Types for what the PrintZ service returns, plus the fixed lists the UI needs.
// Components stay presentational: the pages load the data and hand it down.

export interface Status {
  id: number;
  name: string;
}

export interface OrderDetail {
  id: number;
  orderId: number;
  sku: string;
  picture: string;
  quantity: number;
  statusId: number;
}

export interface IssueType {
  id: number;
  name: string;
}

export interface Issue {
  id: number;
  orderId: number;
  issueTypeId: number;
  isActive: boolean;
  description: string | null;
  createdAt: string;
  issueType?: IssueType;
}

export interface Shipment {
  id: number;
  orderId: number;
  shipmentDate: string;
  returnAddress: string;
}

// Same shape as GET /printz/orders returns.
export interface Order {
  id: number;
  shipToName: string;
  shipToAddress: string;
  deadline: string; // ISO date
  statusId: number;
  status: Status;
  details: OrderDetail[];
  shipment: Shipment | null;
  issues: Issue[];
}

// The same statuses, in the same order, as prisma/seed.ts in printz-service.
export const statusSteps = ['Not received', 'Received', 'In production', 'Shipped', 'Delivered'];
