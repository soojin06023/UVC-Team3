import { prisma } from '../lib/prisma.js';
export class IssueService{

  async getAll() {
    return prisma.issue.findMany({
      include: { issueType: true, order: { select: { shipToName: true, deadline: true } } },
      orderBy: { issueTypeId: 'desc' },
    });
  }

  async getById(id: number) {
    return prisma.issue.findUnique({
      where: { id },
      include: { issueType: true, order: { select: { shipToName: true, deadline: true } } },
    });
  }

  async setActive(id: number, isActive: boolean) {
   return prisma.issue.update({
     where: { id },
     data: { isActive },
    });
  }

}
