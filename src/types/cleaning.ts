export const POINTS_EXTERIOR = 15;
export const POINTS_INTERIOR = 10;

export interface CleaningSubmission {
  id: string;
  placa: string;
  nome: string;
  exteriorCount: number;
  interiorCount: number;
  createdAt: string;
}

export interface DriverRankingEntry {
  key: string;
  nome: string;
  ultimaPlaca: string;
  placas: string[];
  submissionsCount: number;
  exteriorPhotos: number;
  interiorPhotos: number;
  exteriorPoints: number;
  interiorPoints: number;
  totalPoints: number;
  lastSubmissionAt: string;
}

export function buildDriverRanking(
  submissions: CleaningSubmission[],
): DriverRankingEntry[] {
  const byDriver = new Map<string, DriverRankingEntry>();

  for (const item of submissions) {
    const cleanName = item.nome.trim();
    const key = cleanName.toLocaleLowerCase('pt-BR');
    const existing = byDriver.get(key);

    const extPts = item.exteriorCount * POINTS_EXTERIOR;
    const intPts = item.interiorCount * POINTS_INTERIOR;

    if (!existing) {
      byDriver.set(key, {
        key,
        nome: cleanName,
        ultimaPlaca: item.placa,
        placas: [item.placa],
        submissionsCount: 1,
        exteriorPhotos: item.exteriorCount,
        interiorPhotos: item.interiorCount,
        exteriorPoints: extPts,
        interiorPoints: intPts,
        totalPoints: extPts + intPts,
        lastSubmissionAt: item.createdAt,
      });
    } else {
      existing.submissionsCount += 1;
      existing.exteriorPhotos += item.exteriorCount;
      existing.interiorPhotos += item.interiorCount;
      existing.exteriorPoints += extPts;
      existing.interiorPoints += intPts;
      existing.totalPoints += extPts + intPts;

      if (!existing.placas.includes(item.placa)) {
        existing.placas.push(item.placa);
      }
      if (item.createdAt >= existing.lastSubmissionAt) {
        existing.lastSubmissionAt = item.createdAt;
        existing.ultimaPlaca = item.placa;
        existing.nome = cleanName;
      }
    }
  }

  return Array.from(byDriver.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.exteriorPoints !== a.exteriorPoints) {
      return b.exteriorPoints - a.exteriorPoints;
    }
    if (b.lastSubmissionAt !== a.lastSubmissionAt) {
      return b.lastSubmissionAt.localeCompare(a.lastSubmissionAt);
    }
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });
}
