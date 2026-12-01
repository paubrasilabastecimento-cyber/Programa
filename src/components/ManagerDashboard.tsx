import {useEffect, useMemo, useRef, useState} from 'react';
import {doc, getDoc} from 'firebase/firestore';
import {
  BarChart3,
  Camera,
  Download,
  Search,
  Trash2,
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

function startOfDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

export function ManagerDashboard({
  submissions,
  placas,
  onDeleteSubmission,
  onGoToForm,
}: ManagerDashboardProps) {
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [query, setQuery] = useState('');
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
    const totalPoints = filteredSubmissions.reduce(
      (sum, item) =>
        sum +
        item.exteriorCount * POINTS_EXTERIOR +
        item.interiorCount * POINTS_INTERIOR,
      0,
    );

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

    return {
      totalSubmissions,
      totalPhotos,
      totalPoints,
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
      return {key, label, count: 0};
    });

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));
    for (const item of filteredSubmissions) {
      const d = new Date(item.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const target = bucketMap.get(key);
      if (target) target.count += 1;
    }

    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    return {buckets, maxCount};
  }, [filteredSubmissions]);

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
      <section className="mt-2.5 rounded-[10px] bg-white px-4 py-8 text-center sm:mt-3 sm:rounded-[12px] sm:px-6 sm:py-10">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#eef2f9] text-[#0b3d7a]">
          <BarChart3 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-[16.5px] font-bold text-[#14203a] sm:text-[17px]">
          Dashboard do Gestor · Programa 5S
        </h2>
        <p className="mx-auto mt-1.5 max-w-[460px] text-[13.5px] leading-relaxed text-[#6b7a90]">
          Ainda não há envios registrados pelos motoristas. Assim que as
          comprovações forem enviadas, este painel exibirá adesão da frota ({placas.length}{' '}
          veículos), motoristas ativos ({DRIVERS.length}), gráfico semanal e
          histórico completo.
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

  return (
    <div className="mt-2.5 space-y-2.5 sm:mt-3 sm:space-y-3">
      <section className="rounded-[10px] bg-white px-3.5 pt-4 pb-4 sm:rounded-[12px] sm:px-5 sm:pt-5 sm:pb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[16.5px] font-bold text-[#14203a] sm:text-[18px]">
              Dashboard do Gestor · Programa 5S
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[#6b7a90]">
              Acompanhamento de limpeza da frota e participação dos motoristas
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredSubmissions.length === 0}
            className="inline-flex min-h-[44px] sm:min-h-[36px] cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#cfd8e6] bg-white px-3.5 text-[13px] font-semibold text-[#14203a] transition-colors hover:border-[#0a4fa8] hover:text-[#0b3d7a] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Exportar CSV</span>
          </button>
        </div>

        <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Filtrar período"
            className="grid grid-cols-4 gap-1 rounded-[8px] bg-[#eef2f9] p-1 sm:inline-flex"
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
                  'min-h-[38px] sm:min-h-[32px] cursor-pointer rounded-[6px] px-2.5 text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0',
                  period === opt.id
                    ? 'bg-white text-[#0b3d7a] shadow-xs'
                    : 'text-[#51627a] hover:text-[#14203a]',
                ].join(' ')}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8a96a8]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar motorista ou placa..."
              aria-label="Filtrar motorista ou placa"
              className="h-[44px] w-full rounded-[8px] border border-[#cfd8e6] bg-white pr-3.5 pl-9 text-[16px] text-[#14203a] outline-none transition-[border-color,box-shadow] placeholder:text-[#8a96a8] sm:h-[38px] sm:text-[13.5px] focus:border-[#0a4fa8] focus:shadow-[0_0_0_3px_rgba(10,79,168,0.15)]"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#e4eaf3] pt-4 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-[#e4eaf3]">
          <div className="sm:pr-4">
            <div className="text-[12px] text-[#6b7a90]">Envios</div>
            <div className="mt-0.5 text-[20px] font-bold text-[#14203a] tabular-nums">
              {kpis.totalSubmissions}
            </div>
            <div className="text-[11.5px] text-[#6b7a90] tabular-nums">
              {kpis.totalPhotos} fotos anexadas
            </div>
          </div>

          <div className="sm:px-4">
            <div className="text-[12px] text-[#6b7a90]">Frota Limpa</div>
            <div className="mt-0.5 text-[20px] font-bold text-[#0b3d7a] tabular-nums">
              {kpis.activeVehicles}/{kpis.totalVehicles}
            </div>
            <div className="text-[11.5px] text-[#6b7a90] tabular-nums">
              {kpis.fleetCoveragePct}% dos veículos
            </div>
          </div>

          <div className="sm:px-4">
            <div className="text-[12px] text-[#6b7a90]">Motoristas Ativos</div>
            <div className="mt-0.5 text-[20px] font-bold text-[#14203a] tabular-nums">
              {kpis.activeDrivers}/{kpis.totalDrivers}
            </div>
            <div className="text-[11.5px] text-[#6b7a90] tabular-nums">
              {kpis.driverParticipationPct}% de adesão
            </div>
          </div>

          <div className="sm:pl-4">
            <div className="text-[12px] text-[#6b7a90]">Pontos 5S</div>
            <div className="mt-0.5 text-[20px] font-bold text-[#1d6b3c] tabular-nums">
              {kpis.totalPoints}
            </div>
            <div className="text-[11.5px] text-[#6b7a90]">
              Ext 15 · Int 10
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 sm:gap-3">
        <section className="rounded-[10px] bg-white px-3.5 pt-4 pb-4 sm:rounded-[12px] sm:px-5 sm:pt-5">
          <h3 className="text-[15px] font-bold text-[#14203a]">
            Envios nos Últimos 7 Dias
          </h3>
          <p className="mt-0.5 text-[12px] text-[#6b7a90]">
            Quantidade diária de comprovações registradas
          </p>

          <div className="mt-4 grid h-36 grid-cols-7 items-end gap-2 border-b border-[#e4eaf3] pb-2">
            {dailySeries.buckets.map((bucket) => {
              const heightPct =
                bucket.count === 0
                  ? 4
                  : Math.max(14, Math.round((bucket.count / dailySeries.maxCount) * 100));
              return (
                <div
                  key={bucket.key}
                  className="flex h-full flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-[11px] font-semibold text-[#14203a] tabular-nums">
                    {bucket.count > 0 ? bucket.count : ''}
                  </span>
                  <div
                    className={[
                      'w-full max-w-[32px] rounded-t-[5px] transition-all',
                      bucket.count > 0 ? 'bg-[#0a4fa8]' : 'bg-[#e4eaf3]',
                    ].join(' ')}
                    style={{height: `${heightPct}%`}}
                    title={`${bucket.label}: ${bucket.count} envio(s)`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 grid grid-cols-7 gap-2 text-center text-[11px] text-[#6b7a90] tabular-nums">
            {dailySeries.buckets.map((bucket) => (
              <span key={bucket.key}>{bucket.label}</span>
            ))}
          </div>
        </section>

        <section className="rounded-[10px] bg-white px-3.5 pt-4 pb-4 sm:rounded-[12px] sm:px-5 sm:pt-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-bold text-[#14203a]">
                Desempenho por Motorista
              </h3>
              <p className="mt-0.5 text-[12px] text-[#6b7a90]">
                {ranking.length} com registro · {pendingDrivers.length}{' '}
                pendentes
              </p>
            </div>
            <Users className="h-4 w-4 shrink-0 text-[#6b7a90]" aria-hidden="true" />
          </div>

          {ranking.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[#6b7a90]">
              Nenhum envio neste filtro.
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {ranking.slice(0, 6).map((entry) => {
                const widthPct = Math.max(
                  10,
                  Math.round((entry.totalPoints / maxDriverPoints) * 100),
                );
                return (
                  <li key={entry.key}>
                    <div className="flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="truncate font-semibold text-[#14203a]">
                        {entry.nome}
                      </span>
                      <span className="shrink-0 font-bold text-[#0b3d7a] tabular-nums">
                        {entry.totalPoints} pts ({entry.submissionsCount})
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#eef2f9]">
                      <div
                        className="h-full rounded-full bg-[#0a4fa8]"
                        style={{width: `${widthPct}%`}}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {pendingDrivers.length > 0 && (
            <div className="mt-4 border-t border-[#e4eaf3] pt-3">
              <div className="text-[12px] font-semibold text-[#6b7a90]">
                Sem registro no período ({pendingDrivers.length}):
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-[#51627a]">
                {pendingDrivers.map((d) => d.nomeAbreviado).join(' · ')}
              </p>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-[10px] bg-white px-3.5 pt-4 pb-5 sm:rounded-[12px] sm:px-5 sm:pt-5">
        <h3 className="text-[15px] font-bold text-[#14203a]">
          Histórico de Envios ({filteredSubmissions.length})
        </h3>
        <p className="mt-0.5 text-[12px] text-[#6b7a90]">
          Registros detalhados enviados pelos motoristas
        </p>

        {filteredSubmissions.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-[#6b7a90]">
            Nenhum envio encontrado para o filtro selecionado.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#eef2f8]">
            {filteredSubmissions.map((item) => {
              const pts =
                item.exteriorCount * POINTS_EXTERIOR +
                item.interiorCount * POINTS_INTERIOR;
              const isConfirming = confirmDeleteId === item.id;

              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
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

                  <div className="flex flex-wrap items-center justify-end gap-1.5 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => handleOpenPhotos(item)}
                      aria-label={`Ver fotos de ${item.nome}`}
                      className="inline-flex min-h-[40px] sm:min-h-[32px] cursor-pointer items-center gap-1.5 rounded-[7px] border border-[#bfd1ee] bg-[#f4f8ff] px-2.5 text-[12px] font-semibold text-[#0b3d7a] transition-colors hover:border-[#0a4fa8] hover:bg-[#e6f0ff] whitespace-nowrap shrink-0"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ver fotos</span>
                    </button>

                    {!isConfirming ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Excluir registro de ${item.nome}`}
                        className="inline-flex min-h-[40px] sm:min-h-[32px] cursor-pointer items-center gap-1 rounded-[7px] border border-[#cfd8e6] bg-white px-2.5 text-[12px] font-semibold text-[#51627a] transition-colors hover:border-[#e0262d] hover:text-[#e0262d] whitespace-nowrap shrink-0"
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
                          className="min-h-[40px] sm:min-h-[32px] cursor-pointer rounded-[7px] bg-[#e0262d] px-2.5 text-[12px] font-semibold text-white hover:bg-[#c41f25] whitespace-nowrap shrink-0"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[40px] sm:min-h-[32px] cursor-pointer rounded-[7px] border border-[#cfd8e6] bg-white px-2.5 text-[12px] font-semibold text-[#51627a] hover:text-[#14203a] whitespace-nowrap shrink-0"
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
