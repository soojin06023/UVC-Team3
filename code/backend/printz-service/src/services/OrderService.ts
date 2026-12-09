import { prisma } from '../lib/prisma.js';
export class OrderService {

  async getAll() {
    return prisma.order.findMany({
      include: { status: true, details: true, shipment: true, issues: true },
      orderBy: { deadline: 'asc' },
    });
  }

  async getById(id: number) {
    return prisma.order.findUnique({
      where: { id },
      include: { status: true, details: true, shipment: true, issues: { include: { issueType: true } } },
    });
  }

  async updateStatus(id: number, statusName: string) {
    return prisma.order.update({
      where: { id },
      data: { status: { connect: { name: statusName } } },
    });
  }
}
