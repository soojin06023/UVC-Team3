import { prisma } from '../lib/prisma.js';

export class ShipmentService {
  async getAll() {
    return prisma.shipment.findMany({
      include: { order: true },
      orderBy: { shipmentDate: 'desc' },
    });
  }

  async getById(id: number) {
    return prisma.shipment.findUnique({
      where: { id },
      include: { order: true },
    });
  }
}
