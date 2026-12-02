import {useMemo, useState} from 'react';
import {Camera, Search, Trash2, Trophy} from 'lucide-react';
import {
  POINTS_EXTERIOR,
  POINTS_INTERIOR,
  type CleaningSubmission,
  buildDriverRanking,
} from '../types/cleaning';

interface DriverRankingProps {
  submissions: CleaningSubmission[];
  canManage: boolean;
  onGoToForm: () => void;
  onClearAll: () => void;
}

export function DriverRanking({
  submissions,
  canManage,
  onGoToForm,
  onClearAll,
}: DriverRankingProps) {
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const ranking = useMemo(() => buildDriverRanking(submissions), [submissions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('pt-BR');
    if (!q) return ranking;
    return ranking.filter(
      (entry) =>
        entry.nome.toLocaleLowerCase('pt-BR').includes(q) ||
        entry.placas.some((p) => p.toLocaleLowerCase('pt-BR').includes(q)),
    );
  }, [ranking, query]);

  const totals = useMemo(() => {
    const totalSubmissions = submissions.length;
    const totalPoints = ranking.reduce((acc, r) => acc + r.totalPoints, 0);
    return {
      drivers: ranking.length,
      submissions: totalSubmissions,
      points: totalPoints,
    };
  }, [ranking, submissions.length]);

  const formatDateTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  if (submissions.length === 0) {
    return (
      <section className="mt-2.5 rounded-[10px] bg-white px-4 py-8 text-center sm:mt-3 sm:rounded-[12px] sm:px-6 sm:py-10">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#eef2f9] text-[#0b3d7a]">
          <Trophy className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-[16.5px] font-bold text-[#14203a] sm:text-[17px]">
          Ranking de Motoristas · Programa 5S
        </h2>
        <p className="mx-auto mt-1.5 max-w-[420px] text-[13.5px] leading-relaxed text-[#6b7a90]">
          Nenhum registro no ranking ainda. Envie uma comprovação de limpeza
          para pontuar automaticamente: foto exterior vale {POINTS_EXTERIOR}{' '}
          pontos e foto do interior vale {POINTS_INTERIOR} pontos.
        </p>
        <button
          type="button"
          onClick={onGoToForm}
          className="mt-5 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#0a4fa8] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#083f86] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0a4fa8]/35 whitespace-nowrap shrink-0 sm:w-auto"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          <span>Registrar primeira limpeza</span>
        </button>
      </section>
    );
  }

  return (
    <section className="mt-2.5 rounded-[10px] bg-white px-3.5 pt-4 pb-5 sm:mt-3 sm:rounded-[12px] sm:px-[18px] sm:pt-[18px]">
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-[16.5px] font-bold text-[#14203a] sm:text-[17px]">
            Ranking de Motoristas · Programa 5S
          </h2>
          <p className="mt-0.5 text-[12px] text-[#6b7a90] sm:text-[12.5px]">
            Exterior {POINTS_EXTERIOR} pts <span aria-hidden="true">·</span>{' '}
            Interior {POINTS_INTERIOR} pts{' '}
            <span aria-hidden="true">·</span>{' '}
            {POINTS_EXTERIOR + POINTS_INTERIOR} pts por envio
          </p>
        </div>

        {canManage && (
          <div className="flex items-center gap-2">
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[44px] sm:min-h-[32px] cursor-pointer items-center gap-1.5 rounded-[7px] border border-[#cfd8e6] bg-white px-3 sm:px-2.5 text-[12.5px] font-semibold text-[#51627a] transition-colors hover:border-[#b5c2d6] hover:text-[#14203a] whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Limpar</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                    setQuery('');
                  }}
                  className="min-h-[44px] sm:min-h-[32px] cursor-pointer rounded-[7px] bg-[#e0262d] px-3 sm:px-2.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#c41f25] whitespace-nowrap shrink-0"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[44px] sm:min-h-[32px] cursor-pointer rounded-[7px] border border-[#cfd8e6] bg-white px-3 sm:px-2.5 text-[12.5px] font-semibold text-[#51627a] hover:text-[#14203a] whitespace-nowrap shrink-0"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-3.5 grid grid-cols-3 divide-x divide-[#e4eaf3] border-y border-[#e4eaf3] py-2.5 sm:mt-4 sm:py-3">
        <div className="pr-2 sm:pr-3">
          <div className="truncate text-[11px] text-[#6b7a90] sm:text-[12px]">
            Motoristas
          </div>
          <div className="mt-0.5 text-[16px] font-bold text-[#14203a] tabular-nums sm:text-[18px]">
            {totals.drivers}
          </div>
        </div>
        <div className="px-2 sm:px-3">
          <div className="truncate text-[11px] text-[#6b7a90] sm:text-[12px]">
            Envios
          </div>
          <div className="mt-0.5 text-[16px] font-bold text-[#14203a] tabular-nums sm:text-[18px]">
            {totals.submissions}
          </div>
        </div>
        <div className="pl-2 sm:pl-3">
          <div className="truncate text-[11px] text-[#6b7a90] sm:text-[12px]">
            Pontos
          </div>
          <div className="mt-0.5 text-[16px] font-bold text-[#0b3d7a] tabular-nums sm:text-[18px]">
            {totals.points}
          </div>
        </div>
      </div>

      <div className="relative mt-3.5 sm:mt-4">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8a96a8]"
          aria-hidden="true"
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar motorista ou placa..."
          aria-label="Buscar motorista ou placa"
          className="h-[44px] w-full rounded-[8px] border border-[#cfd8e6] bg-white pr-3.5 pl-9 text-[16px] text-[#14203a] outline-none transition-[border-color,box-shadow] placeholder:text-[#8a96a8] sm:h-[38px] sm:text-[13.5px] focus:border-[#0a4fa8] focus:shadow-[0_0_0_3px_rgba(10,79,168,0.15)]"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="py-8 text-center text-[13.5px] text-[#6b7a90]">
          Nenhum motorista encontrado para &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-[#eef2f8] sm:hidden">
            {filtered.map((entry) => {
              const rankIndex = ranking.findIndex((r) => r.key === entry.key);
              const position = rankIndex + 1;

              return (
                <li
                  key={entry.key}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-0.5 w-6 shrink-0 text-[14px] font-bold text-[#0b3d7a] tabular-nums">
                      {position}º
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[14.5px] font-bold text-[#14203a]">
                        {entry.nome}
                      </div>
                      <div className="mt-0.5 text-[12px] text-[#6b7a90] tabular-nums">
                        {entry.ultimaPlaca} <span aria-hidden="true">·</span>{' '}
                        {entry.submissionsCount}{' '}
                        {entry.submissionsCount === 1 ? 'envio' : 'envios'}{' '}
                        <span aria-hidden="true">·</span>{' '}
                        {formatDateTime(entry.lastSubmissionAt)}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <div className="text-[15px] font-bold text-[#0b3d7a] tabular-nums">
                      {entry.totalPoints} pts
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[#6b7a90] tabular-nums">
                      Ext {entry.exteriorPoints} · Int {entry.interiorPoints}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-3 hidden overflow-x-auto sm:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e4eaf3] text-[12px] font-semibold text-[#6b7a90]">
                  <th className="py-2.5 pr-2 w-10">#</th>
                  <th className="py-2.5 pr-3">Motorista</th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap tabular-nums">
                    Exterior ({POINTS_EXTERIOR})
                  </th>
                  <th className="py-2.5 px-2 text-right whitespace-nowrap tabular-nums">
                    Interior ({POINTS_INTERIOR})
                  </th>
                  <th className="py-2.5 pl-2 text-right whitespace-nowrap">
                    Pontos
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eef2f8]">
                {filtered.map((entry) => {
                  const rankIndex = ranking.findIndex((r) => r.key === entry.key);
                  const position = rankIndex + 1;

                  return (
                    <tr
                      key={entry.key}
                      className="transition-colors hover:bg-[#f7f9fd]"
                    >
                      <td className="py-3 pr-2 align-middle font-bold tabular-nums text-[13.5px] text-[#0b3d7a]">
                        {position}º
                      </td>
                      <td className="py-3 pr-3 align-middle">
                        <div className="text-[14px] font-bold text-[#14203a]">
                          {entry.nome}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[#6b7a90] tabular-nums">
                          {entry.ultimaPlaca} <span aria-hidden="true">·</span>{' '}
                          {entry.submissionsCount}{' '}
                          {entry.submissionsCount === 1 ? 'envio' : 'envios'}{' '}
                          <span aria-hidden="true">·</span>{' '}
                          {formatDateTime(entry.lastSubmissionAt)}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right align-middle text-[13px] text-[#2a3a55] tabular-nums whitespace-nowrap">
                        <span className="font-semibold">
                          {entry.exteriorPhotos}
                        </span>
                        <span className="text-[#6b7a90]">
                          {' '}
                          · {entry.exteriorPoints} pts
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right align-middle text-[13px] text-[#2a3a55] tabular-nums whitespace-nowrap">
                        <span className="font-semibold">
                          {entry.interiorPhotos}
                        </span>
                        <span className="text-[#6b7a90]">
                          {' '}
                          · {entry.interiorPoints} pts
                        </span>
                      </td>
                      <td className="py-3 pl-2 text-right align-middle text-[15px] font-bold text-[#0b3d7a] tabular-nums whitespace-nowrap">
                        {entry.totalPoints} pts
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
