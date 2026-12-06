// Shapes returned by webshop-service (see code/backend/webshop-service/README.md)

export type AccountType = 'B2B' | 'B2C';

export interface Address {
	id?: number;
	type?: 'delivery' | 'invoice';
	street: string;
	postcode: string;
	city: string;
	country: string;
}

export interface Customer {
	id: number;
	accountType: AccountType;
	name: string;
	companyName: string | null;
	email: string;
	phone: string;
	addresses?: Address[];
}

export interface Product {
	sku: string;
	name: string;
	description: string;
	productType: string;
	size: string | null;
	colour: string;
	priceCents: number;
	originalPriceCents: number | null;
	collection: string | null;
	personalisable: boolean;
	imageUrl: string | null;
	availableQty: number;
}

export interface ProductDetail extends Product {
	variants: Product[];
	limits: { maxCustomText: number; maxImageBytes: number };
}

export interface BasketItem {
	id: number;
	sku: string;
	quantity: number;
	customText: string | null;
	imageUrl: string | null;
	product: Product;
}

export interface Basket {
	id: number;
	items: BasketItem[];
	count: number;
	subtotalCents: number;
	discountCents: number;
	deliveryCents: number;
	totalCents: number;
}

export type OrderStatus = 'PLACED' | 'PICKING' | 'PRINTING' | 'SHIPPED' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED';

export interface OrderLine {
	id: number;
	sku: string;
	quantity: number;
	unitPriceCents: number;
	product: Product;
	personalisation?: {
		customText: string | null;
		imageUrl: string | null;
		checkStatus: 'pending' | 'approved' | 'rejected';
	} | null;
}

export interface Complaint {
	id: number;
	type: 'complaint' | 'return';
	message: string;
	status: 'open' | 'closed';
	createdAt: string;
}

export interface Order {
	webOrderNo: string;
	status: OrderStatus;
	priority: AccountType;
	totalCents: number;
	deliveryCents: number;
	discountCents: number;
	discountCode: string | null;
	orderedAt: string;
	promisedAt: string;
	completedAt: string | null;
	lines: OrderLine[];
	invoice: { invoiceNo: string; totalCents: number; issuedAt: string } | null;
	address?: Address;
	customer?: Pick<Customer, 'name' | 'companyName' | 'email' | 'phone' | 'accountType'>;
	payments?: { method: string; amountCents: number; status: string; paidAt: string | null }[];
	complaints?: Complaint[];
}
