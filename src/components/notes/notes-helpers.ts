import type { ComputedUe } from "@/lib/grades-engine";
export { parseFrenchDateMs } from "@/lib/date-utils";

export interface ExtraSimNote {
  id: string;
  ueName: string;
  label: string;
  coeff: number;
  rawValue: string;
}

export interface SimDiffRow {
  id: string;
  name: string;
  from: string;
  to: string;
}

export function getUeShortCode(ueName: string, index: number): string {
  const m = ueName.trim().match(/^(UE\s*\d+)/i);
  if (m) return m[1].replace(/\s+/g, "").toUpperCase();
  return `UE${index + 1}`;
}

export function getUeDisplayName(ueName: string): string {
  const stripped = ueName.replace(/^UE\s*\d+\s*[-:·]?\s*/i, "").trim();
  return stripped || ueName;
}

export function parseDecimalInput(raw: string): number | null {
  const normalized = raw.trim().replace(",", ".");
  if (!normalized || normalized === ".") return null;
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0 || n > 20) return null;
  return n;
}

/**
 * Computes how much is needed on the remaining missing evaluations to:
 * 1) Validate the first incomplete UE (reach 10/20)
 * 2) Reach a target semester average (`goal`)
 */
export function computeTargetNeeds(ues: ComputedUe[], goal: number) {
  const incompleteUe = ues.find((u) => u.ects > 0 && !u.isComplete);
  if (!incompleteUe) return null;

  const missingEvalsInUe: {
    name: string;
    matiereName: string;
    weightInUe: number;
  }[] = [];

  let currentUeWeightedSum = 0;
  let currentUeWeight = 0;
  let missingUeWeight = 0;

  for (const m of incompleteUe.matieres) {
    const evalCoeffSum = m.evaluations.reduce((acc, ev) => acc + ev.coeff, 0);
    if (evalCoeffSum <= 0) continue;
    for (const ev of m.evaluations) {
      const effectiveWeight = (m.coeff * ev.coeff) / evalCoeffSum;
      if (ev.effectiveNote !== null) {
        currentUeWeightedSum += ev.effectiveNote * effectiveWeight;
        currentUeWeight += effectiveWeight;
      } else {
        missingUeWeight += effectiveWeight;
        missingEvalsInUe.push({
          name: ev.name,
          matiereName: m.name,
          weightInUe: effectiveWeight,
        });
      }
    }
  }

  if (missingUeWeight <= 0) return null;

  const totalUeWeight = currentUeWeight + missingUeWeight;
  const neededForUe =
    (10 * totalUeWeight - currentUeWeightedSum) / missingUeWeight;

  // Target overall semester average assuming all other UEs keep their current moyenne
  let otherEctsWeighted = 0;
  let totalCreditEcts = 0;
  for (const u of ues) {
    if (u.ects <= 0) continue;
    if (u.ue === incompleteUe.ue) {
      totalCreditEcts += u.ects;
    } else if (u.moyenne !== null) {
      otherEctsWeighted += u.moyenne * u.ects;
      totalCreditEcts += u.ects;
    }
  }

  let neededForGoal: number | null = null;
  let maxPossibleOverall: number | null = null;
  if (totalCreditEcts > 0 && incompleteUe.ects > 0) {
    const requiredUeAvg =
      (goal * totalCreditEcts - otherEctsWeighted) / incompleteUe.ects;
    neededForGoal =
      (requiredUeAvg * totalUeWeight - currentUeWeightedSum) / missingUeWeight;
    const maxUeAvg = (currentUeWeightedSum + 20 * missingUeWeight) / totalUeWeight;
    maxPossibleOverall =
      (otherEctsWeighted + maxUeAvg * incompleteUe.ects) / totalCreditEcts;
  }

  return {
    ue: incompleteUe,
    ueCode: getUeShortCode(incompleteUe.ue, ues.indexOf(incompleteUe)),
    firstMissing: missingEvalsInUe[0],
    missingCount: missingEvalsInUe.length,
    neededForUe,
    neededForGoal,
    maxPossibleOverall,
  };
}
