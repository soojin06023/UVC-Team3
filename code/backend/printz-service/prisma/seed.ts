import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'
import { PrismaClient } from '../src/generated/prisma/client.js'

const adapter = new PrismaBetterSqlite3({ url: 'file:./database.sqlite' })
const prisma = new PrismaClient({ adapter })

// Replace these with the values from your design document
const statuses = ['Received', 'In production', 'Shipped', 'Delivered']
const issueTypes = ['mispint', 'strike', 'broken print machine']

async function main() {
  for (const name of statuses) {
    await prisma.status.upsert({ where: { name }, update: {}, create: { name } })
  }
  for (const name of issueTypes) {
    await prisma.issueType.upsert({ where: { name }, update: {}, create: { name } })
  }
}

main().finally(() => prisma.$disconnect())
