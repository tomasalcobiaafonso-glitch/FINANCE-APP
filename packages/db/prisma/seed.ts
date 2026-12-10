/* Seed: agregado de demonstração + categorias de sistema (PT-PT) */
import { PrismaClient, CategoryKind } from "@prisma/client";
import { INCOME_CATEGORIES, EXPENSE_CATEGORIES } from "../../domain/src/categories";

const prisma = new PrismaClient();

async function main() {
  const household = await prisma.household.create({ data: { name: "Casa Tomás & Parceira" } });

  const [a, b] = await Promise.all([
    prisma.user.create({ data: { householdId: household.id, email: "tomas@example.pt", name: "Tomás" } }),
    prisma.user.create({ data: { householdId: household.id, email: "parceira@example.pt", name: "Parceira" } }),
  ]);

  for (const [i, c] of INCOME_CATEGORIES.entries()) {
    await prisma.category.create({
      data: { householdId: household.id, kind: CategoryKind.INCOME, name: c.name, slug: c.slug, icon: c.icon, isSystem: true, sortOrder: i },
    });
  }
  for (const [i, group] of EXPENSE_CATEGORIES.entries()) {
    const parent = await prisma.category.create({
      data: { householdId: household.id, kind: CategoryKind.EXPENSE, name: group.name, slug: group.slug, icon: group.icon, color: group.color, isSystem: true, sortOrder: i, isEssential: group.essential ?? false },
    });
    for (const [j, sub] of (group.children ?? []).entries()) {
      await prisma.category.create({
        data: { householdId: household.id, kind: CategoryKind.EXPENSE, name: sub.name, slug: sub.slug, parentId: parent.id, isSystem: true, sortOrder: j, isEssential: group.essential ?? false },
      });
    }
  }

  for (const user of [a, b]) {
    await prisma.financialAccount.create({ data: { householdId: household.id, ownerId: user.id, type: "BANK", name: "Conta à ordem", institution: "Banco", initialBalance: 1000, currentBalance: 1000 } });
    await prisma.financialAccount.create({ data: { householdId: household.id, ownerId: user.id, type: "CASH", name: "Carteira", cashKind: "WALLET" } });
  }

  await prisma.goal.create({ data: { householdId: household.id, ownerId: a.id, scope: "JOINT", name: "Entrada para casa", targetAmount: 40000, currentAmount: 12500, targetDate: new Date("2028-06-30") } });
  await prisma.goal.create({ data: { householdId: household.id, ownerId: b.id, scope: "JOINT", name: "Fundo de emergência", targetAmount: 15000, currentAmount: 9000 } });

  console.log("Seed concluído:", household.id);
}

main().finally(() => prisma.$disconnect());
