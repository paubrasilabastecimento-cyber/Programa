import {useEffect, useMemo, useRef, useState} from 'react';
import {doc, getDoc} from 'firebase/firestore';
import {
  Award,
  BarChart3,
  Camera,
  Download,
  Search,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {db, handleFirestoreError, OperationType} from '../firebase';
import {DRIVERS} from '../data/drivers';
import {
  POINTS_EXTERIOR,
  POINTS_INTERIOR,
  type CleaningSubmission,
  buildDriverRanking,
} from '../types/cleaning';

interface SubmissionPhotoSet {
  exteriorPhoto: string;
  interiorPhoto: string;
}

interface ManagerDashboardProps {
  submissions: CleaningSubmission[];
  placas: string[];
  onDeleteSubmission: (id: string) => void;
  onGoToForm: () => void;
}

type PeriodFilter = 'all' | 'today' | '7d' | '30d';
type TrendMetric = 'count' | 'points';
type DriverPanelTab = 'active' | 'pending';
type FleetPanelTab = 'ranking' | 'matrix';

function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

function buildNiceAxis(rawMax: number, minCeiling: number): {
  max: number;
  ticks: number[];
} {
  const targetMax = Math.max(minCeiling, rawMax);
  if (targetMax <= 2) {
    return {max: 2, ticks: [0, 1, 2]};
  }
  if (targetMax <= 4) {
    return {max: 4, ticks: [0, 2, 4]};
  }
  if (targetMax <= 6) {
    return {max: 6, ticks: [0, 3, 6]};
  }
  const step = Math.ceil(targetMax / 3);
  const niceStep =
    step <= 5
      ? step
      : step <= 10
        ? Math.ceil(step / 5) * 5
        : Math.ceil(step / 10) * 10;
  const max = niceStep * 3;
  return {
    max,
    ticks: [0, niceStep, niceStep * 2, max],
  };
}

export function ManagerDashboard({
  submissions,
  placas,
  onDeleteSubmission,
  onGoToForm,
}: ManagerDashboardProps) {
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [query, setQuery] = useState('');
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('count');
  const [driverTab, setDriverTab] = useState<DriverPanelTab>('active');
  const [fleetTab, setFleetTab] = useState<FleetPanelTab>('ranking');
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [viewingSubmission, setViewingSubmission] =
    useState<CleaningSubmission | null>(null);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [activePhotos, setActivePhotos] =
    useState<SubmissionPhotoSet | null>(null);
  const photoCacheRef = useRef<Map<string, SubmissionPhotoSet | null>>(
    new Map(),
  );

  useEffect(() => {
    if (!viewingSubmission) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setViewingSubmission(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewingSubmission]);

  const handleOpenPhotos = async (item: CleaningSubmission) => {
    setViewingSubmission(item);

    if (photoCacheRef.current.has(item.id)) {
      setActivePhotos(photoCacheRef.current.get(item.id) ?? null);
      setLoadingPhotos(false);
      return;
    }

    setActivePhotos(null);
    setLoadingPhotos(true);
    try {
      const snap = await getDoc(doc(db, 'submission_photos', item.id));
      if (snap.exists()) {
        const data = snap.data();
        const photoSet: SubmissionPhotoSet = {
          exteriorPhoto:
            typeof data.exteriorPhoto === 'string' ? data.exteriorPhoto : '',
          interiorPhoto:
            typeof data.interiorPhoto === 'string' ? data.interiorPhoto : '',
        };
        photoCacheRef.current.set(item.id, photoSet);
        setActivePhotos(photoSet);
      } else {
        photoCacheRef.current.set(item.id, null);
        setActivePhotos(null);
      }
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.GET,
        `submission_photos/${item.id}`,
      );
    } finally {
      setLoadingPhotos(false);
    }
  };

  const filteredSubmissions = useMemo(() => {
    const now = new Date();
    const todayMs = startOfDay(now);
    const dayMs = 24 * 60 * 60 * 1000;

    return submissions.filter((item) => {
      const createdTime = new Date(item.createdAt).getTime();
      if (Number.isNaN(createdTime)) return false;

      if (period === 'today' && createdTime < todayMs) return false;
      if (period === '7d' && createdTime < todayMs - 6 * dayMs) return false;
      if (period === '30d' && createdTime < todayMs - 29 * dayMs) return false;

      const q = query.trim().toLocaleLowerCase('pt-BR');
      if (!q) return true;
      return (
        item.nome.toLocaleLowerCase('pt-BR').includes(q) ||
        item.placa.toLocaleLowerCase('pt-BR').includes(q)
      );
    });
  }, [submissions, period, query]);

  const ranking = useMemo(
    () => buildDriverRanking(filteredSubmissions),
    [filteredSubmissions],
  );

  const kpis = useMemo(() => {
    const totalSubmissions = filteredSubmissions.length;
    const totalPhotos = filteredSubmissions.reduce(
      (sum, item) => sum + item.exteriorCount + item.interiorCount,
      0,
    );
    const exteriorPoints = filteredSubmissions.reduce(
      (sum, item) => sum + item.exteriorCount * POINTS_EXTERIOR,
      0,
    );
    const interiorPoints = filteredSubmissions.reduce(
      (sum, item) => sum + item.interiorCount * POINTS_INTERIOR,
      0,
    );
    const totalPoints = exteriorPoints + interiorPoints;

    const uniqueVehicles = new Set(filteredSubmissions.map((s) => s.placa));
    const uniqueDrivers = new Set(
      filteredSubmissions.map((s) => s.nome.trim().toLocaleLowerCase('pt-BR')),
    );

    const fleetCoveragePct =
      placas.length > 0
        ? Math.round((uniqueVehicles.size / placas.length) * 100)
        : 0;
    const driverParticipationPct =
      DRIVERS.length > 0
        ? Math.round((uniqueDrivers.size / DRIVERS.length) * 100)
        : 0;

    const avgPointsPerSubmission =
      totalSubmissions > 0 ? Math.round(totalPoints / totalSubmissions) : 0;

    return {
      totalSubmissions,
      totalPhotos,
      exteriorPoints,
      interiorPoints,
      totalPoints,
      avgPointsPerSubmission,
      activeVehicles: uniqueVehicles.size,
      totalVehicles: placas.length,
      fleetCoveragePct,
      activeDrivers: uniqueDrivers.size,
      totalDrivers: DRIVERS.length,
      driverParticipationPct,
    };
  }, [filteredSubmissions, placas.length]);

  const dailySeries = useMemo(() => {
    const now = new Date();
    const dayMs = 24 * 60 * 60 * 1000;
    const todayStart = startOfDay(now);

    const buckets = Array.from({length: 7}, (_, idx) => {
      const date = new Date(todayStart - (6 - idx) * dayMs);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const label = date.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      });
      const weekday = date
        .toLocaleDateString('pt-BR', {weekday: 'short'})
        .replace('.', '');
      return {key, label, weekday, count: 0, points: 0, photos: 0};
    });

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));
    for (const item of filteredSubmissions) {
      const d = new Date(item.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const target = bucketMap.get(key);
      if (target) {
        target.count += 1;
        target.photos += item.exteriorCount + item.interiorCount;
        target.points +=
          item.exteriorCount * POINTS_EXTERIOR +
          item.interiorCount * POINTS_INTERIOR;
      }
    }

    const rawMaxCount = Math.max(0, ...buckets.map((b) => b.count));
    const rawMaxPoints = Math.max(0, ...buckets.map((b) => b.points));
    const countAxis = buildNiceAxis(rawMaxCount, 2);
    const pointsAxis = buildNiceAxis(rawMaxPoints, 30);

    const totalCount = buckets.reduce((sum, b) => sum + b.count, 0);
    const totalPoints = buckets.reduce((sum, b) => sum + b.points, 0);

    return {
      buckets,
      countAxis,
      pointsAxis,
      avgCount: totalCount / 7,
      avgPoints: totalPoints / 7,
    };
  }, [filteredSubmissions]);

  const vehicleSeries = useMemo(() => {
    const counts = new Map<string, {count: number; points: number}>();
    for (const item of filteredSubmissions) {
      const prev = counts.get(item.placa) ?? {count: 0, points: 0};
      prev.count += 1;
      prev.points +=
        item.exteriorCount * POINTS_EXTERIOR +
        item.interiorCount * POINTS_INTERIOR;
      counts.set(item.placa, prev);
    }

    const rows = Array.from(counts.entries())
      .map(([placa, stats]) => ({
        placa,
        count: stats.count,
        points: stats.points,
      }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        if (b.points !== a.points) return b.points - a.points;
        return a.placa.localeCompare(b.placa, 'pt-BR');
      });

    const matrix = placas.map((placa) => {
      const stats = counts.get(placa) ?? {count: 0, points: 0};
      return {
        placa,
        count: stats.count,
        points: stats.points,
      };
    });

    const maxCount = Math.max(1, ...rows.map((r) => r.count));
    return {rows, matrix, maxCount};
  }, [filteredSubmissions, placas]);

  const pendingDrivers = useMemo(() => {
    const activeNames = new Set(
      filteredSubmissions.map((s) => s.nome.trim().toLocaleLowerCase('pt-BR')),
    );
    return DRIVERS.filter(
      (d) =>
        !activeNames.has(d.nomeAbreviado.toLocaleLowerCase('pt-BR')) &&
        !activeNames.has(d.nome.toLocaleLowerCase('pt-BR')),
    );
  }, [filteredSubmissions]);

  const formatDateTime = (iso: string) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '—';
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Data/Hora',
      'Motorista',
      'Placa',
      'Fotos Exterior',
      'Fotos Interior',
      'Pontos',
    ];
    const rows = filteredSubmissions.map((item) => {
      const points =
        item.exteriorCount * POINTS_EXTERIOR +
        item.interiorCount * POINTS_INTERIOR;
      return [
        formatDateTime(item.createdAt),
        item.nome,
        item.placa,
        String(item.exteriorCount),
        String(item.interiorCount),
        String(points),
      ];
    });

    const csvContent =
      '\uFEFF' +
      [header, ...rows]
        .map((cols) =>
          cols
            .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
            .join(';'),
        )
        .join('\n');

    const blob = new Blob([csvContent], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-5s-pau-brasil-brejo-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (submissions.length === 0) {
    return (
      <section className="rounded-[10px] border border-[#dce4f0] bg-white px-4 py-10 text-center sm:rounded-[12px] sm:px-6">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-[10px] bg-[#eef2f9] text-[#0b3d7a]">
          <BarChart3 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-[17px] font-bold text-[#14203a]">
          Dashboard do Gestor · Programa 5S
        </h2>
        <p className="mx-auto mt-1.5 max-w-[460px] text-[13.5px] leading-relaxed text-[#6b7a90]">
          Ainda não há envios registrados pelos motoristas. Assim que as
          comprovações forem enviadas, este painel exibirá adesão da frota (
          {placas.length} veículos), motoristas ativos ({DRIVERS.length}),
          gráfico semanal e histórico completo.
        </p>
        <button
          type="button"
          onClick={onGoToForm}
          className="mt-5 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#0a4fa8] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#083f86] whitespace-nowrap shrink-0 sm:w-auto"
        >
          <span>Ir para Comprovação</span>
        </button>
      </section>
    );
  }

  const maxDriverPoints = Math.max(1, ...ranking.map((r) => r.totalPoints));
  const totalPointsSplit = Math.max(1, kpis.totalPoints);
  const exteriorSharePct = Math.round(
    (kpis.exteriorPoints / totalPointsSplit) * 100,
  );
  const interiorSharePct = Math.max(0, 100 - exteriorSharePct);

  return (
    <div className="space-y-3">
      <section className="rounded-[10px] border border-[#dce4f0] bg-white px-4 py-3.5 sm:rounded-[12px] sm:px-5 sm:py-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <h2 className="text-[17px] font-bold text-[#14203a] sm:text-[19px]">
              Visão Geral da Frota · Programa 5S
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6b7a90] tabular-nums">
              {kpis.totalSubmissions} envio(s) no filtro · {kpis.totalPhotos}{' '}
              fotos · {kpis.totalPoints} pontos acumulados
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div
              role="group"
              aria-label="Filtrar período"
              className="grid grid-cols-4 gap-1 rounded-[8px] border border-[#dce4f0] bg-[#f4f7fc] p-1 sm:inline-flex"
            >
              {(
                [
                  {id: 'all', label: 'Todos'},
                  {id: 'today', label: 'Hoje'},
                  {id: '7d', label: '7 dias'},
                  {id: '30d', label: '30 dias'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriod(opt.id)}
                  className={[
                    'min-h-[36px] sm:min-h-[30px] cursor-pointer rounded-[6px] px-2.5 text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0',
                    period === opt.id
                      ? 'bg-[#0b3d7a] text-white'
                      : 'text-[#51627a] hover:text-[#14203a]',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-56">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8a96a8]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Motorista ou placa..."
                aria-label="Filtrar motorista ou placa"
                className="h-[42px] w-full rounded-[8px] border border-[#cfd8e6] bg-white pr-3 pl-9 text-[15px] text-[#14203a] outline-none transition-[border-color,box-shadow] placeholder:text-[#8a96a8] sm:h-[38px] sm:text-[13px] focus:border-[#0a4fa8] focus:shadow-[0_0_0_3px_rgba(10,79,168,0.15)]"
              />
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredSubmissions.length === 0}
              className="inline-flex min-h-[42px] sm:min-h-[38px] cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#cfd8e6] bg-white px-3.5 text-[13px] font-semibold text-[#14203a] transition-colors hover:border-[#0a4fa8] hover:text-[#0b3d7a] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Exportar CSV</span>
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="min-w-0 rounded-[10px] border border-[#dce4f0] bg-white p-4 sm:rounded-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-[#51627a]">
              Comprovações
            </span>
            <Camera
              className="h-4 w-4 shrink-0 text-[#0a4fa8]"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 text-[26px] font-bold leading-none text-[#14203a] tabular-nums">
            {kpis.totalSubmissions}
          </div>
          <div className="mt-2.5 text-[12px] text-[#6b7a90] tabular-nums">
            {kpis.totalPhotos} fotos anexadas
          </div>
        </article>

        <article className="min-w-0 rounded-[10px] border border-[#dce4f0] bg-white p-4 sm:rounded-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-[#51627a]">
              Frota Limpa
            </span>
            <Truck
              className="h-4 w-4 shrink-0 text-[#0a4fa8]"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-[26px] font-bold leading-none text-[#0b3d7a]">
              {kpis.activeVehicles}/{kpis.totalVehicles}
            </span>
            <span className="text-[12.5px] font-semibold text-[#51627a]">
              ({kpis.fleetCoveragePct}%)
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-[3px] bg-[#e4eaf3]">
            <div
              className="h-full bg-[#0a4fa8]"
              style={{width: `${kpis.fleetCoveragePct}%`}}
            />
          </div>
        </article>

        <article className="min-w-0 rounded-[10px] border border-[#dce4f0] bg-white p-4 sm:rounded-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-[#51627a]">
              Motoristas Ativos
            </span>
            <Users
              className="h-4 w-4 shrink-0 text-[#1d6b3c]"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-[26px] font-bold leading-none text-[#14203a]">
              {kpis.activeDrivers}/{kpis.totalDrivers}
            </span>
            <span className="text-[12.5px] font-semibold text-[#1d6b3c]">
              ({kpis.driverParticipationPct}%)
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-[3px] bg-[#e4eaf3]">
            <div
              className="h-full bg-[#1d6b3c]"
              style={{width: `${kpis.driverParticipationPct}%`}}
            />
          </div>
        </article>

        <article className="min-w-0 rounded-[10px] border border-[#dce4f0] bg-white p-4 sm:rounded-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-[#51627a]">
              Pontuação 5S
            </span>
            <Award
              className="h-4 w-4 shrink-0 text-[#1d6b3c]"
              aria-hidden="true"
            />
          </div>
          <div className="mt-2 text-[26px] font-bold leading-none text-[#1d6b3c] tabular-nums">
            {kpis.totalPoints}
          </div>
          <div className="mt-2.5 text-[12px] text-[#6b7a90] tabular-nums">
            Média {kpis.avgPointsPerSubmission} pts/envio
          </div>
        </article>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <section className="min-w-0 rounded-[10px] border border-[#dce4f0] bg-white p-4 sm:rounded-[12px] sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-bold text-[#14203a]">
                Evolução nos Últimos 7 Dias
              </h3>
              <p className="mt-0.5 text-[12px] text-[#6b7a90] tabular-nums">
                {trendMetric === 'count'
                  ? `Comprovações diárias · média ${dailySeries.avgCount.toFixed(1)}/dia`
                  : `Pontos 5S diários · média ${Math.round(dailySeries.avgPoints)} pts/dia`}
              </p>
            </div>

            <div
              role="group"
              aria-label="Métrica do gráfico semanal"
              className="inline-flex gap-1 rounded-[7px] border border-[#dce4f0] bg-[#f4f7fc] p-0.5"
            >
              <button
                type="button"
                onClick={() => setTrendMetric('count')}
                className={[
                  'min-h-[30px] cursor-pointer rounded-[5px] px-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap',
                  trendMetric === 'count'
                    ? 'bg-white text-[#0b3d7a] shadow-xs'
                    : 'text-[#51627a] hover:text-[#14203a]',
                ].join(' ')}
              >
                Envios
              </button>
              <button
                type="button"
                onClick={() => setTrendMetric('points')}
                className={[
                  'min-h-[30px] cursor-pointer rounded-[5px] px-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap',
                  trendMetric === 'points'
                    ? 'bg-white text-[#1d6b3c] shadow-xs'
                    : 'text-[#51627a] hover:text-[#14203a]',
                ].join(' ')}
              >
                Pontos 5S
              </button>
            </div>
          </div>

          {(() => {
            const chartWidth = 480;
            const chartHeight = 195;
            const padLeft = 32;
            const padRight = 16;
            const padTop = 22;
            const padBottom = 34;
            const innerW = chartWidth - padLeft - padRight;
            const innerH = chartHeight - padTop - padBottom;
            const colW = innerW / 7;
            const barW = Math.min(34, colW * 0.52);

            const axis =
              trendMetric === 'count'
                ? dailySeries.countAxis
                : dailySeries.pointsAxis;
            const avgValue =
              trendMetric === 'count'
                ? dailySeries.avgCount
                : dailySeries.avgPoints;
            const avgY =
              padTop + innerH - Math.min(1, avgValue / axis.max) * innerH;

            const activeBucket = selectedDayKey
              ? dailySeries.buckets.find((b) => b.key === selectedDayKey)
              : null;

            const areaPoints = dailySeries.buckets
              .map((bucket, idx) => {
                const cx = padLeft + idx * colW + colW / 2;
                const val = bucket.points;
                const cy = padTop + innerH - (val / axis.max) * innerH;
                return {cx, cy};
              });

            const linePolyline = areaPoints
              .map((p) => `${p.cx},${p.cy}`)
              .join(' ');
            const areaPolygon = [
              `${areaPoints[0].cx},${padTop + innerH}`,
              ...areaPoints.map((p) => `${p.cx},${p.cy}`),
              `${areaPoints[areaPoints.length - 1].cx},${padTop + innerH}`,
            ].join(' ');

            return (
              <div className="mt-3">
                <svg
                  viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                  className="h-48 w-full overflow-visible"
                  role="img"
                  aria-label="Gráfico dos últimos 7 dias"
                >
                  <defs>
                    <linearGradient
                      id="barBlueGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#0a4fa8" />
                      <stop offset="100%" stopColor="#2b73cf" />
                    </linearGradient>
                    <linearGradient
                      id="areaGreenGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#1d6b3c"
                        stopOpacity="0.22"
                      />
                      <stop
                        offset="100%"
                        stopColor="#1d6b3c"
                        stopOpacity="0.01"
                      />
                    </linearGradient>
                  </defs>

                  {axis.ticks.map((tickVal) => {
                    const y = padTop + innerH - (tickVal / axis.max) * innerH;
                    return (
                      <g key={tickVal}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={chartWidth - padRight}
                          y2={y}
                          stroke={tickVal === 0 ? '#cbd5e1' : '#e8edf5'}
                          strokeDasharray={tickVal === 0 ? undefined : '3 3'}
                          strokeWidth="1"
                        />
                        <text
                          x={padLeft - 7}
                          y={y + 3.5}
                          textAnchor="end"
                          className="fill-[#6b7a90] text-[10px] tabular-nums"
                        >
                          {tickVal}
                        </text>
                      </g>
                    );
                  })}

                  {avgValue > 0 && (
                    <line
                      x1={padLeft}
                      y1={avgY}
                      x2={chartWidth - padRight}
                      y2={avgY}
                      stroke="#94a3b8"
                      strokeDasharray="4 4"
                      strokeWidth="1"
                    />
                  )}

                  {trendMetric === 'points' && (
                    <>
                      <polygon
                        points={areaPolygon}
                        fill="url(#areaGreenGrad)"
                      />
                      <polyline
                        fill="none"
                        stroke="#1d6b3c"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={linePolyline}
                      />
                    </>
                  )}

                  {dailySeries.buckets.map((bucket, idx) => {
                    const cx = padLeft + idx * colW + colW / 2;
                    const value =
                      trendMetric === 'count' ? bucket.count : bucket.points;
                    const barH =
                      value === 0
                        ? 3
                        : Math.max(8, (value / axis.max) * innerH);
                    const barY = padTop + innerH - barH;
                    const cy = padTop + innerH - (value / axis.max) * innerH;
                    const isSelected = selectedDayKey === bucket.key;

                    return (
                      <g
                        key={bucket.key}
                        onMouseEnter={() => setSelectedDayKey(bucket.key)}
                        onMouseLeave={() => setSelectedDayKey(null)}
                        onClick={() =>
                          setSelectedDayKey((prev) =>
                            prev === bucket.key ? null : bucket.key,
                          )
                        }
                        className="cursor-pointer"
                      >
                        <rect
                          x={cx - colW / 2}
                          y={padTop}
                          width={colW}
                          height={innerH + padBottom}
                          fill={isSelected ? 'rgba(11,61,122,0.04)' : 'transparent'}
                          rx="4"
                        />

                        {trendMetric === 'count' ? (
                          <>
                            <rect
                              x={cx - barW / 2}
                              y={barY}
                              width={barW}
                              height={barH}
                              rx="4"
                              fill={
                                value > 0
                                  ? isSelected
                                    ? '#083f86'
                                    : 'url(#barBlueGrad)'
                                  : '#e4eaf3'
                              }
                            />
                            {value > 0 && (
                              <text
                                x={cx}
                                y={barY - 6}
                                textAnchor="middle"
                                className="fill-[#14203a] text-[10.5px] font-bold tabular-nums"
                              >
                                {value}
                              </text>
                            )}
                          </>
                        ) : (
                          <>
                            <circle
                              cx={cx}
                              cy={cy}
                              r={value > 0 ? (isSelected ? 5.5 : 4.2) : 2.5}
                              fill={value > 0 ? '#1d6b3c' : '#cbd5e1'}
                              stroke="#ffffff"
                              strokeWidth="1.5"
                            />
                            {value > 0 && (
                              <text
                                x={cx}
                                y={cy - 8}
                                textAnchor="middle"
                                className="fill-[#1d6b3c] text-[10px] font-bold tabular-nums"
                              >
                                {value}
                              </text>
                            )}
                          </>
                        )}

                        <text
                          x={cx}
                          y={chartHeight - 15}
                          textAnchor="middle"
                          className={[
                            'text-[10px] tabular-nums',
                            isSelected
                              ? 'fill-[#0b3d7a] font-bold'
                              : 'fill-[#51627a]',
                          ].join(' ')}
                        >
                          {bucket.label}
                        </text>
                        <text
                          x={cx}
                          y={chartHeight - 3}
                          textAnchor="middle"
                          className="fill-[#8a96a8] text-[8.5px] uppercase"
                        >
                          {bucket.weekday}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#eef2f8] pt-2 text-[12px] text-[#51627a] tabular-nums">
                  <span>Linha tracejada: média diária</span>
                  <span className="font-semibold text-[#14203a]">
                    {activeBucket
                      ? `${activeBucket.label} (${activeBucket.weekday}): ${activeBucket.count} envio(s) · ${activeBucket.points} pts · ${activeBucket.photos} fotos`
                      : 'Toque ou passe o mouse em um dia'}
                  </span>
                </div>
              </div>
            );
          })()}
        </section>

        <section className="min-w-0 rounded-[10px] border border-[#dce4f0] bg-white p-4 sm:rounded-[12px] sm:p-5 lg:col-span-5">
          <div>
            <h3 className="text-[15px] font-bold text-[#14203a]">
              Taxa de Adesão e Pontuação
            </h3>
            <p className="mt-0.5 text-[12px] text-[#6b7a90]">
              Cobertura operacional no período selecionado
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 divide-x divide-[#e4eaf3]">
            {(
              [
                {
                  title: 'Veículos Limpos',
                  pct: kpis.fleetCoveragePct,
                  active: kpis.activeVehicles,
                  total: kpis.totalVehicles,
                  activeLabel: 'Limpos',
                  pendingLabel: 'Pendentes',
                  color: '#0a4fa8',
                },
                {
                  title: 'Motoristas',
                  pct: kpis.driverParticipationPct,
                  active: kpis.activeDrivers,
                  total: kpis.totalDrivers,
                  activeLabel: 'Ativos',
                  pendingLabel: 'Sem envio',
                  color: '#1d6b3c',
                },
              ] as const
            ).map((donut, index) => {
              const radius = 36;
              const circumference = 2 * Math.PI * radius;
              const filled = (donut.pct / 100) * circumference;
              const pendingCount = Math.max(0, donut.total - donut.active);

              return (
                <div
                  key={donut.title}
                  className={[
                    'flex flex-col items-center text-center',
                    index === 0 ? 'pr-3' : 'pl-3',
                  ].join(' ')}
                >
                  <div className="relative h-24 w-24">
                    <svg
                      viewBox="0 0 100 100"
                      className="h-full w-full -rotate-90"
                      role="img"
                      aria-label={`${donut.title}: ${donut.pct}%`}
                    >
                      <circle
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke="#e4eaf3"
                        strokeWidth="11"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={radius}
                        fill="none"
                        stroke={donut.color}
                        strokeWidth="11"
                        strokeLinecap="round"
                        strokeDasharray={`${filled} ${circumference}`}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center tabular-nums">
                      <span className="text-[17px] font-bold leading-none text-[#14203a]">
                        {donut.pct}%
                      </span>
                      <span className="mt-0.5 text-[10.5px] text-[#6b7a90]">
                        {donut.active}/{donut.total}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 text-[13px] font-bold text-[#14203a]">
                    {donut.title}
                  </div>
                  <div className="mt-1 text-[11.5px] text-[#51627a] tabular-nums">
                    {donut.activeLabel} {donut.active} · {donut.pendingLabel}{' '}
                    {pendingCount}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 border-t border-[#e4eaf3] pt-4">
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="font-semibold text-[#14203a]">
                Composição da Pontuação 5S
              </span>
              <span className="font-bold text-[#0b3d7a] tabular-nums">
                {kpis.totalPoints} pts
              </span>
            </div>
            <div className="mt-2 flex h-3 w-full overflow-hidden rounded-[4px] bg-[#e4eaf3]">
              {kpis.exteriorPoints > 0 && (
                <div
                  className="h-full bg-[#0a4fa8]"
                  style={{width: `${exteriorSharePct}%`}}
                  title={`Exterior: ${kpis.exteriorPoints} pts`}
                />
              )}
              {kpis.interiorPoints > 0 && (
                <div
                  className="h-full bg-[#1d6b3c]"
                  style={{width: `${interiorSharePct}%`}}
                  title={`Interior: ${kpis.interiorPoints} pts`}
                />
              )}
            </div>
            <div className="mt-2 flex items-center justify-between text-[12px] text-[#51627a] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#0a4fa8]" />
                Exterior: {kpis.exteriorPoints} pts ({exteriorSharePct}%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#1d6b3c]" />
                Interior: {kpis.interiorPoints} pts ({interiorSharePct}%)
              </span>
            </div>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <section className="min-w-0 rounded-[10px] border border-[#dce4f0] bg-white p-4 sm:rounded-[12px] sm:p-5 lg:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-bold text-[#14203a]">
                Desempenho por Motorista
              </h3>
              <p className="mt-0.5 text-[12px] text-[#6b7a90] tabular-nums">
                {ranking.length} com registro · {pendingDrivers.length}{' '}
                pendentes
              </p>
            </div>

            <div
              role="group"
              aria-label="Visualização de motoristas"
              className="inline-flex gap-1 rounded-[7px] border border-[#dce4f0] bg-[#f4f7fc] p-0.5"
            >
              <button
                type="button"
                onClick={() => setDriverTab('active')}
                className={[
                  'min-h-[30px] cursor-pointer rounded-[5px] px-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap tabular-nums',
                  driverTab === 'active'
                    ? 'bg-white text-[#0b3d7a] shadow-xs'
                    : 'text-[#51627a] hover:text-[#14203a]',
                ].join(' ')}
              >
                Ranking ({ranking.length})
              </button>
              <button
                type="button"
                onClick={() => setDriverTab('pending')}
                className={[
                  'min-h-[30px] cursor-pointer rounded-[5px] px-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap tabular-nums',
                  driverTab === 'pending'
                    ? 'bg-white text-[#0b3d7a] shadow-xs'
                    : 'text-[#51627a] hover:text-[#14203a]',
                ].join(' ')}
              >
                Pendentes ({pendingDrivers.length})
              </button>
            </div>
          </div>

          {driverTab === 'active' ? (
            ranking.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#6b7a90]">
                Nenhum envio neste filtro.
              </p>
            ) : (
              <>
                <div className="mt-3 flex items-center gap-4 text-[11.5px] font-medium text-[#51627a] tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-[#0a4fa8]" />
                    Exterior ({POINTS_EXTERIOR} pts)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-[#1d6b3c]" />
                    Interior ({POINTS_INTERIOR} pts)
                  </span>
                </div>

                <ul className="mt-3 space-y-2.5">
                  {ranking.slice(0, 8).map((entry, idx) => {
                    const extPct = Math.round(
                      (entry.exteriorPoints / maxDriverPoints) * 100,
                    );
                    const intPct = Math.round(
                      (entry.interiorPoints / maxDriverPoints) * 100,
                    );
                    return (
                      <li key={entry.key}>
                        <div className="flex items-center justify-between gap-2 text-[12.5px]">
                          <span className="truncate font-semibold text-[#14203a]">
                            <span className="mr-1.5 text-[#6b7a90] tabular-nums">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>
                            {entry.nome}
                          </span>
                          <span className="shrink-0 font-bold text-[#0b3d7a] tabular-nums">
                            {entry.totalPoints} pts ({entry.submissionsCount})
                          </span>
                        </div>
                        <div className="mt-1 flex h-2.5 w-full overflow-hidden rounded-[4px] bg-[#eef2f9]">
                          {extPct > 0 && (
                            <div
                              className="h-full bg-[#0a4fa8]"
                              style={{width: `${extPct}%`}}
                              title={`Exterior: ${entry.exteriorPoints} pts`}
                            />
                          )}
                          {intPct > 0 && (
                            <div
                              className="h-full bg-[#1d6b3c]"
                              style={{width: `${intPct}%`}}
                              title={`Interior: ${entry.interiorPoints} pts`}
                            />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )
          ) : pendingDrivers.length === 0 ? (
            <p className="py-8 text-center text-[13px] font-medium text-[#1d6b3c]">
              Todos os motoristas já enviaram comprovação neste período.
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {pendingDrivers.map((d) => (
                <div
                  key={d.cod}
                  className="truncate rounded-[7px] border border-[#e4eaf3] bg-[#f8fafc] px-2.5 py-2 text-[12px] font-medium text-[#425470]"
                  title={d.nome}
                >
                  {d.nomeAbreviado}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-[10px] border border-[#dce4f0] bg-white p-4 sm:rounded-[12px] sm:p-5 lg:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-bold text-[#14203a]">
                Cobertura por Veículo (Placas)
              </h3>
              <p className="mt-0.5 text-[12px] text-[#6b7a90] tabular-nums">
                {kpis.activeVehicles} limpo(s) ·{' '}
                {Math.max(0, kpis.totalVehicles - kpis.activeVehicles)} sem
                registro
              </p>
            </div>

            <div
              role="group"
              aria-label="Visualização da frota"
              className="inline-flex gap-1 rounded-[7px] border border-[#dce4f0] bg-[#f4f7fc] p-0.5"
            >
              <button
                type="button"
                onClick={() => setFleetTab('ranking')}
                className={[
                  'min-h-[30px] cursor-pointer rounded-[5px] px-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap tabular-nums',
                  fleetTab === 'ranking'
                    ? 'bg-white text-[#0b3d7a] shadow-xs'
                    : 'text-[#51627a] hover:text-[#14203a]',
                ].join(' ')}
              >
                Com envios ({vehicleSeries.rows.length})
              </button>
              <button
                type="button"
                onClick={() => setFleetTab('matrix')}
                className={[
                  'min-h-[30px] cursor-pointer rounded-[5px] px-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap tabular-nums',
                  fleetTab === 'matrix'
                    ? 'bg-white text-[#0b3d7a] shadow-xs'
                    : 'text-[#51627a] hover:text-[#14203a]',
                ].join(' ')}
              >
                Frota ({placas.length})
              </button>
            </div>
          </div>

          {fleetTab === 'ranking' ? (
            vehicleSeries.rows.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[#6b7a90]">
                Nenhum veículo registrado neste filtro.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {vehicleSeries.rows.slice(0, 8).map((row) => {
                  const widthPct = Math.max(
                    10,
                    Math.round((row.count / vehicleSeries.maxCount) * 100),
                  );
                  return (
                    <li key={row.placa}>
                      <div className="flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="font-bold text-[#14203a] tabular-nums">
                          {row.placa}
                        </span>
                        <span className="shrink-0 font-semibold text-[#0b3d7a] tabular-nums">
                          {row.count} {row.count === 1 ? 'envio' : 'envios'} ·{' '}
                          {row.points} pts
                        </span>
                      </div>
                      <div className="mt-1 h-2.5 w-full overflow-hidden rounded-[4px] bg-[#eef2f9]">
                        <div
                          className="h-full rounded-[4px] bg-[#0b3d7a]"
                          style={{width: `${widthPct}%`}}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {vehicleSeries.matrix.map((cell) => {
                const hasClean = cell.count > 0;
                return (
                  <div
                    key={cell.placa}
                    className={[
                      'rounded-[7px] border px-2.5 py-2 tabular-nums',
                      hasClean
                        ? 'border-[#bfd1ee] bg-[#eff5ff]'
                        : 'border-[#e4eaf3] bg-[#f8fafc]',
                    ].join(' ')}
                  >
                    <div
                      className={[
                        'text-[12.5px] font-bold',
                        hasClean ? 'text-[#0b3d7a]' : 'text-[#51627a]',
                      ].join(' ')}
                    >
                      {cell.placa}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6b7a90]">
                      {hasClean
                        ? `${cell.count} envio(s) · ${cell.points} pts`
                        : 'Sem registro'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-[10px] border border-[#dce4f0] bg-white p-4 sm:rounded-[12px] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-[#14203a]">
              Histórico de Envios ({filteredSubmissions.length})
            </h3>
            <p className="mt-0.5 text-[12px] text-[#6b7a90]">
              Registros detalhados com acesso direto às fotos enviadas
            </p>
          </div>
        </div>

        {filteredSubmissions.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[#6b7a90]">
            Nenhum envio encontrado para o filtro selecionado.
          </p>
        ) : (
          <>
            <div className="mt-3 hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#dce4f0] text-[12px] font-semibold text-[#6b7a90]">
                    <th className="py-2.5 pr-3">Data / Hora</th>
                    <th className="px-3 py-2.5">Motorista</th>
                    <th className="px-3 py-2.5">Placa</th>
                    <th className="px-3 py-2.5 text-right">Exterior</th>
                    <th className="px-3 py-2.5 text-right">Interior</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                    <th className="py-2.5 pl-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef2f8]">
                  {filteredSubmissions.map((item) => {
                    const extPts = item.exteriorCount * POINTS_EXTERIOR;
                    const intPts = item.interiorCount * POINTS_INTERIOR;
                    const pts = extPts + intPts;
                    const isConfirming = confirmDeleteId === item.id;

                    return (
                      <tr key={item.id} className="hover:bg-[#f8faff]">
                        <td className="py-2.5 pr-3 text-[#51627a] tabular-nums whitespace-nowrap">
                          {formatDateTime(item.createdAt)}
                        </td>
                        <td className="px-3 py-2.5 font-semibold text-[#14203a]">
                          {item.nome}
                        </td>
                        <td className="px-3 py-2.5 font-bold text-[#0b3d7a] tabular-nums whitespace-nowrap">
                          {item.placa}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#51627a] tabular-nums">
                          {extPts} pts
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#51627a] tabular-nums">
                          {intPts} pts
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-[#1d6b3c] tabular-nums">
                          {pts} pts
                        </td>
                        <td className="py-2.5 pl-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenPhotos(item)}
                              aria-label={`Ver fotos de ${item.nome}`}
                              className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[#bfd1ee] bg-[#f4f8ff] px-2.5 text-[12px] font-semibold text-[#0b3d7a] transition-colors hover:border-[#0a4fa8] hover:bg-[#e6f0ff] whitespace-nowrap shrink-0"
                            >
                              <Camera
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Ver fotos</span>
                            </button>

                            {!isConfirming ? (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`Excluir registro de ${item.nome}`}
                                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-[6px] border border-[#cfd8e6] bg-white px-2.5 text-[12px] font-semibold text-[#51627a] transition-colors hover:border-[#e0262d] hover:text-[#e0262d] whitespace-nowrap shrink-0"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Excluir</span>
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    photoCacheRef.current.delete(item.id);
                                    onDeleteSubmission(item.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="min-h-[32px] cursor-pointer rounded-[6px] bg-[#e0262d] px-2.5 text-[12px] font-semibold text-white hover:bg-[#c41f25] whitespace-nowrap shrink-0"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-[32px] cursor-pointer rounded-[6px] border border-[#cfd8e6] bg-white px-2.5 text-[12px] font-semibold text-[#51627a] hover:text-[#14203a] whitespace-nowrap shrink-0"
                                >
                                  Cancelar
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ul className="mt-3 divide-y divide-[#eef2f8] md:hidden">
              {filteredSubmissions.map((item) => {
                const pts =
                  item.exteriorCount * POINTS_EXTERIOR +
                  item.interiorCount * POINTS_INTERIOR;
                const isConfirming = confirmDeleteId === item.id;

                return (
                  <li key={item.id} className="flex flex-col gap-2 py-3">
                    <div className="min-w-0">
                      <div className="text-[14px] font-bold text-[#14203a]">
                        {item.nome}{' '}
                        <span className="font-semibold text-[#0b3d7a] tabular-nums">
                          · {item.placa}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[12px] text-[#6b7a90] tabular-nums">
                        {formatDateTime(item.createdAt)} · Ext{' '}
                        {item.exteriorCount * POINTS_EXTERIOR} pts · Int{' '}
                        {item.interiorCount * POINTS_INTERIOR} pts · Total{' '}
                        <span className="font-semibold text-[#14203a]">
                          {pts} pts
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenPhotos(item)}
                        aria-label={`Ver fotos de ${item.nome}`}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[7px] border border-[#bfd1ee] bg-[#f4f8ff] px-2.5 text-[12px] font-semibold text-[#0b3d7a] transition-colors hover:border-[#0a4fa8] hover:bg-[#e6f0ff] whitespace-nowrap shrink-0"
                      >
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ver fotos</span>
                      </button>

                      {!isConfirming ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Excluir registro de ${item.nome}`}
                          className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-[7px] border border-[#cfd8e6] bg-white px-2.5 text-[12px] font-semibold text-[#51627a] transition-colors hover:border-[#e0262d] hover:text-[#e0262d] whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Excluir</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              photoCacheRef.current.delete(item.id);
                              onDeleteSubmission(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[40px] cursor-pointer rounded-[7px] bg-[#e0262d] px-2.5 text-[12px] font-semibold text-white hover:bg-[#c41f25] whitespace-nowrap shrink-0"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[40px] cursor-pointer rounded-[7px] border border-[#cfd8e6] bg-white px-2.5 text-[12px] font-semibold text-[#51627a] hover:text-[#14203a] whitespace-nowrap shrink-0"
                          >
                            Cancelar
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {viewingSubmission && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-fotos-titulo"
          onClick={() => setViewingSubmission(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-[920px] overflow-y-auto rounded-[14px] bg-white p-4 shadow-[0_12px_40px_rgba(10,20,50,0.3)] sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#e4eaf3] pb-3">
              <div className="min-w-0">
                <h3
                  id="modal-fotos-titulo"
                  className="text-[16px] font-bold text-[#14203a] sm:text-[18px]"
                >
                  {viewingSubmission.nome}{' '}
                  <span className="text-[#0b3d7a] tabular-nums">
                    · {viewingSubmission.placa}
                  </span>
                </h3>
                <p className="mt-0.5 text-[12.5px] text-[#6b7a90] tabular-nums">
                  Enviado em {formatDateTime(viewingSubmission.createdAt)} ·{' '}
                  {viewingSubmission.exteriorCount * POINTS_EXTERIOR +
                    viewingSubmission.interiorCount * POINTS_INTERIOR}{' '}
                  pts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingSubmission(null)}
                aria-label="Fechar visualização das fotos"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[#cfd8e6] bg-white text-[#51627a] transition-colors hover:border-[#0a4fa8] hover:text-[#14203a]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {loadingPhotos ? (
              <div className="py-12 text-center text-[14px] font-medium text-[#51627a]">
                Carregando fotos enviadas...
              </div>
            ) : !activePhotos ||
              (!activePhotos.exteriorPhoto && !activePhotos.interiorPhoto) ? (
              <div className="py-10 text-center text-[13.5px] text-[#6b7a90]">
                Fotos não disponíveis para este registro anterior. Novos envios
                já salvam automaticamente as duas imagens para visualização do
                gestor.
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                {activePhotos.exteriorPhoto && (
                  <div className="rounded-[10px] border border-[#e4eaf3] bg-[#f8faff] p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-bold text-[#14203a]">
                        Veículo Completo (Lavado)
                      </span>
                      <a
                        href={activePhotos.exteriorPhoto}
                        download={`${viewingSubmission.placa}-${viewingSubmission.nome}-exterior.jpg`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] border border-[#cfd8e6] bg-white px-2.5 text-[12px] font-semibold text-[#0b3d7a] hover:border-[#0a4fa8]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Baixar</span>
                      </a>
                    </div>
                    <img
                      src={activePhotos.exteriorPhoto}
                      alt={`Foto externa do veículo ${viewingSubmission.placa} enviada por ${viewingSubmission.nome}`}
                      className="max-h-[52vh] w-full rounded-[8px] bg-white object-contain"
                    />
                  </div>
                )}

                {activePhotos.interiorPhoto && (
                  <div className="rounded-[10px] border border-[#e4eaf3] bg-[#f8faff] p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-bold text-[#14203a]">
                        Interior do Veículo (Limpo)
                      </span>
                      <a
                        href={activePhotos.interiorPhoto}
                        download={`${viewingSubmission.placa}-${viewingSubmission.nome}-interior.jpg`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-[6px] border border-[#cfd8e6] bg-white px-2.5 text-[12px] font-semibold text-[#0b3d7a] hover:border-[#0a4fa8]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Baixar</span>
                      </a>
                    </div>
                    <img
                      src={activePhotos.interiorPhoto}
                      alt={`Foto interna do veículo ${viewingSubmission.placa} enviada por ${viewingSubmission.nome}`}
                      className="max-h-[52vh] w-full rounded-[8px] bg-white object-contain"
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
