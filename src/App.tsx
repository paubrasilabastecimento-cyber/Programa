import {useEffect, useRef, useState, type FormEvent} from 'react';
import {LogOut} from 'lucide-react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  CarExteriorIcon,
  CarInteriorIcon,
  CheckIcon,
  ChevronDownIcon,
} from './components/Icons';
import {PhotoDropzone} from './components/PhotoDropzone';
import {PlateSelector} from './components/PlateSelector';
import {DriverSelector} from './components/DriverSelector';
import {DriverRanking} from './components/DriverRanking';
import {ManagerDashboard} from './components/ManagerDashboard';
import {LoginScreen} from './components/LoginScreen';
import {db, handleFirestoreError, OperationType} from './firebase';
import {compressImageToDataUrl} from './utils/imageCompression';
import {type AuthSession} from './utils/auth';
import {DRIVERS} from './data/drivers';
import {
  POINTS_EXTERIOR,
  POINTS_INTERIOR,
  type CleaningSubmission,
  buildDriverRanking,
} from './types/cleaning';

const DEFAULT_PLACAS = [
  'NPR2601',
  'OXO0532',
  'OXO0542',
  'OXO0552',
  'OXO0782',
  'QFG1259',
  'QSK7D92',
  'RLR8G79',
  'RLU4H49',
  'RLW0C17',
  'SLB3J76',
  'SLB4A26',
  'SLB4A56',
  'TOU7F39',
  'TOZ8B20',
  'TOZ8B50',
] as const;

const PLATE_REGEX = /^[A-Z0-9-]{7,10}$/;

const BRAZIL_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function getBrazilDateKey(dateInput: Date | string): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return '';
  return BRAZIL_DATE_FORMATTER.format(date);
}

function getDriverDailyKey(driverName: string): string {
  const clean = driverName.trim().toLocaleLowerCase('pt-BR');
  const match = DRIVERS.find(
    (d) =>
      d.nomeAbreviado.toLocaleLowerCase('pt-BR') === clean ||
      d.nome.toLocaleLowerCase('pt-BR') === clean,
  );
  if (match) return match.cod;
  return clean.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'driver';
}

type ActiveTab = 'dashboard' | 'form' | 'ranking';

interface FormErrors {
  placa?: string;
  nome?: string;
  foto1?: string;
  foto2?: string;
}

interface SubmittedEntry {
  placa: string;
  nome: string;
  points: number;
  timestamp: string;
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('form');
  const [submissions, setSubmissions] = useState<CleaningSubmission[]>([]);
  const [placas, setPlacas] = useState<string[]>(() => [...DEFAULT_PLACAS]);
  const seededPlatesRef = useRef(false);
  const [showPlatesManager, setShowPlatesManager] = useState(false);
  const [newPlaca, setNewPlaca] = useState('');
  const [placaError, setPlacaError] = useState('');

  const [placa, setPlaca] = useState('');
  const [nome, setNome] = useState('');
  const [foto1, setFoto1] = useState<File | null>(null);
  const [foto2, setFoto2] = useState<File | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<SubmittedEntry | null>(null);

  useEffect(() => {
    const submissionsQuery = query(
      collection(db, 'submissions'),
      orderBy('createdAt', 'desc'),
      limit(500),
    );

    const unsubscribe = onSnapshot(
      submissionsQuery,
      (snapshot) => {
        const items: CleaningSubmission[] = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            const rawCreatedAt = data.createdAt;
            const createdAt =
              rawCreatedAt instanceof Timestamp
                ? rawCreatedAt.toDate().toISOString()
                : typeof rawCreatedAt === 'string' && rawCreatedAt
                  ? rawCreatedAt
                  : new Date().toISOString();

            return {
              id: docSnap.id,
              placa: typeof data.placa === 'string' ? data.placa : '',
              nome: typeof data.nome === 'string' ? data.nome : '',
              exteriorCount:
                typeof data.exteriorCount === 'number' ? data.exteriorCount : 0,
              interiorCount:
                typeof data.interiorCount === 'number' ? data.interiorCount : 0,
              createdAt,
            };
          })
          .filter((item) => item.placa.length > 0 && item.nome.length > 0);

        setSubmissions(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'submissions');
      },
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const platesQuery = query(
      collection(db, 'plates'),
      orderBy('placa', 'asc'),
      limit(200),
    );

    const unsubscribe = onSnapshot(
      platesQuery,
      (snapshot) => {
        if (
          snapshot.empty &&
          !snapshot.metadata.fromCache &&
          !seededPlatesRef.current
        ) {
          seededPlatesRef.current = true;
          const batch = writeBatch(db);
          for (const plateCode of DEFAULT_PLACAS) {
            batch.set(doc(db, 'plates', plateCode), {
              placa: plateCode,
              createdAt: serverTimestamp(),
            });
          }
          batch.commit().catch((error) => {
            handleFirestoreError(error, OperationType.WRITE, 'plates');
          });
          return;
        }

        if (!snapshot.empty) {
          const nextPlates = snapshot.docs
            .map((docSnap) => {
              const data = docSnap.data();
              return typeof data.placa === 'string' ? data.placa : docSnap.id;
            })
            .filter((item) => item.length > 0);

          if (nextPlates.length > 0) {
            setPlacas(nextPlates);
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'plates');
      },
    );

    return () => unsubscribe();
  }, []);

  const driversCount = buildDriverRanking(submissions).length;
  const isAdmin = session?.role === 'admin';
  const todayKey = getBrazilDateKey(new Date());
  const selectedDriverTodaySubmission = nome.trim()
    ? (submissions.find((item) => {
        const sameDriver =
          item.nome.trim().toLocaleLowerCase('pt-BR') ===
          nome.trim().toLocaleLowerCase('pt-BR');
        if (!sameDriver) return false;
        return (
          getBrazilDateKey(item.createdAt) === todayKey ||
          item.id.startsWith(`${todayKey}_`)
        );
      }) ?? null)
    : null;

  const clearError = (field: keyof FormErrors) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = {...prev};
      delete next[field];
      return next;
    });
  };

  const handleLogin = (nextSession: AuthSession) => {
    setSession(nextSession);
    setActiveTab(nextSession.role === 'admin' ? 'dashboard' : 'form');
    setSubmitted(null);
  };

  const handleLogout = () => {
    setSession(null);
    setActiveTab('form');
    setSubmitted(null);
    setShowPlatesManager(false);
    setPlacaError('');
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitted(null);

    const cleanPlaca = placa.trim().toUpperCase();
    const cleanNome = nome.trim();

    const nextErrors: FormErrors = {};
    if (!cleanPlaca || !PLATE_REGEX.test(cleanPlaca)) {
      nextErrors.placa = 'Selecione a placa.';
    }
    if (cleanNome.length < 2 || cleanNome.length > 100) {
      nextErrors.nome = 'Selecione seu nome.';
    }
    if (!foto1) nextErrors.foto1 = 'Adicione a foto do veículo.';
    if (!foto2) nextErrors.foto2 = 'Adicione a foto do interior.';

    if (!nextErrors.nome && selectedDriverTodaySubmission) {
      nextErrors.nome =
        'Este motorista já enviou a comprovação de hoje (1 envio por dia).';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const now = new Date();
    const formattedTime = now.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const exteriorCount = foto1 ? 1 : 0;
    const interiorCount = foto2 ? 1 : 0;
    const earnedPoints =
      exteriorCount * POINTS_EXTERIOR + interiorCount * POINTS_INTERIOR;
    const currentDayKey = getBrazilDateKey(now);
    const recordId = `${currentDayKey}_${getDriverDailyKey(cleanNome)}`;

    setSubmitting(true);
    try {
      const existingDoc = await getDoc(doc(db, 'submissions', recordId));
      if (existingDoc.exists()) {
        setErrors({
          nome: 'Este motorista já enviou a comprovação de hoje (1 envio por dia).',
        });
        return;
      }

      let exteriorPhoto: string;
      let interiorPhoto: string;
      try {
        [exteriorPhoto, interiorPhoto] = await Promise.all([
          compressImageToDataUrl(foto1!),
          compressImageToDataUrl(foto2!),
        ]);
      } catch (imgError) {
        const msg =
          imgError instanceof Error
            ? imgError.message
            : 'Erro ao processar uma das imagens.';
        setErrors({foto1: msg});
        return;
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'submissions', recordId), {
        placa: cleanPlaca,
        nome: cleanNome,
        exteriorCount,
        interiorCount,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'submission_photos', recordId), {
        submissionId: recordId,
        exteriorPhoto,
        interiorPhoto,
        createdAt: serverTimestamp(),
      });
      await batch.commit();

      setPlaca('');
      setNome('');
      setFoto1(null);
      setFoto2(null);
      setErrors({});
      setSubmitted({
        placa: cleanPlaca,
        nome: cleanNome,
        points: earnedPoints,
        timestamp: formattedTime,
      });
    } catch (error) {
      try {
        const conflictCheck = await getDoc(doc(db, 'submissions', recordId));
        if (conflictCheck.exists()) {
          setErrors({
            nome: 'Este motorista já enviou a comprovação de hoje (1 envio por dia).',
          });
          return;
        }
      } catch {
        // Fall through to handleFirestoreError
      }
      handleFirestoreError(
        error,
        OperationType.CREATE,
        `submissions/${recordId}`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setPlaca('');
    setNome('');
    setFoto1(null);
    setFoto2(null);
    setErrors({});
    setSubmitted(null);
  };

  const handleClearAll = async () => {
    if (!isAdmin) return;
    try {
      const snap = await getDocs(
        query(collection(db, 'submissions'), limit(500)),
      );
      if (!snap.empty) {
        const photoChecks = await Promise.all(
          snap.docs.map(async (docSnap) => {
            const photoSnap = await getDoc(
              doc(db, 'submission_photos', docSnap.id),
            );
            return photoSnap.exists() ? photoSnap.ref : null;
          }),
        );

        const batch = writeBatch(db);
        snap.docs.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        photoChecks.forEach((ref) => {
          if (ref) batch.delete(ref);
        });
        await batch.commit();
      }
      setSubmitted(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'submissions');
    }
  };

  const handleDeleteSubmission = async (id: string) => {
    if (!isAdmin) return;
    try {
      const photoRef = doc(db, 'submission_photos', id);
      const photoSnap = await getDoc(photoRef);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'submissions', id));
      if (photoSnap.exists()) {
        batch.delete(photoRef);
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `submissions/${id}`);
    }
  };

  const handleAddPlaca = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isAdmin) return;
    const formatted = newPlaca.trim().toUpperCase();
    if (!PLATE_REGEX.test(formatted)) {
      setPlacaError(
        'Informe uma placa válida de 7 a 10 caracteres (ex: NPR2601 ou ABC-1D23).',
      );
      return;
    }
    if (placas.includes(formatted)) {
      setPlacaError('Esta placa já está cadastrada.');
      return;
    }

    try {
      await setDoc(doc(db, 'plates', formatted), {
        placa: formatted,
        createdAt: serverTimestamp(),
      });
      setNewPlaca('');
      setPlacaError('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `plates/${formatted}`);
    }
  };

  const handleRemovePlaca = async (target: string) => {
    if (!isAdmin || placas.length <= 1) return;
    try {
      await deleteDoc(doc(db, 'plates', target));
      if (placa === target) setPlaca('');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `plates/${target}`);
    }
  };

  if (!session || session.role === 'driver') {
    return (
      <main
        className={[
          'flex min-h-dvh justify-center bg-[#f4f6fb] px-2 pt-2.5 pb-[max(2rem,env(safe-area-inset-bottom))] text-[#14203a] sm:px-4 sm:py-4',
          !session ? 'items-center' : 'items-start',
        ].join(' ')}
      >
        <div
          className={[
            'w-full rounded-[14px] shadow-[0_6px_24px_rgba(20,40,90,0.10)] sm:rounded-[18px]',
            !session
              ? 'my-auto bg-white px-3 py-4 sm:px-6 sm:py-7'
              : 'self-start bg-[#eef2f9] p-1.5 sm:p-2.5',
          ].join(' ')}
        >
          <header
            className={[
              'flex items-center gap-3.5 rounded-[10px] bg-[#0b3d7a] px-3.5 py-3 text-white sm:gap-5 sm:rounded-[12px] sm:px-6 sm:py-[16px]',
              !session
                ? 'mx-auto w-full max-w-[560px] justify-center'
                : 'w-full justify-start',
            ].join(' ')}
          >
            <img
              src="./assets/logo_pau_brasil.png"
              alt="Logo Pau Brasil Distribuidora Ambev"
              className="h-12 w-auto shrink-0 object-contain sm:h-[60px]"
            />
            <div className="min-w-0">
              <p className="m-0 text-[11.5px] font-semibold tracking-[0.02em] text-white/85 sm:text-[12px]">
                Pau Brasil Brejo <span aria-hidden="true">·</span> Programa 5S
              </p>
              <h1 className="m-0 text-[17px] font-bold leading-snug sm:text-[21px]">
                Comprovação de Limpeza do Veículo
              </h1>
              <p className="mt-0.5 mb-0 text-[12.5px] opacity-90 sm:text-[13px]">
                {!session
                  ? 'Escolha o acesso de motorista ou entre como gestor'
                  : 'Preencha as informações e anexe as fotos solicitadas'}
              </p>
            </div>
          </header>

          {!session ? (
            <LoginScreen onLogin={handleLogin} />
          ) : (
            <>
              <div className="mt-2.5 flex items-center justify-between gap-2 px-1.5 text-[12.5px] text-[#425470] sm:mt-3">
                <div className="min-w-0 truncate">
                  Motorista <span aria-hidden="true">·</span> Acesso liberado
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex min-h-[44px] sm:min-h-[36px] cursor-pointer items-center gap-1.5 rounded-[7px] px-3 sm:px-2.5 text-[13px] sm:text-[12.5px] font-semibold text-[#0b3d7a] transition-colors hover:bg-[#dfe6f3] whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sair</span>
                </button>
              </div>

              <nav
                aria-label="Navegação principal"
                className="mt-1.5 grid grid-cols-2 gap-1 rounded-[10px] bg-[#dfe6f3] p-1 sm:mt-2"
              >
                <button
                  type="button"
                  onClick={() => setActiveTab('form')}
                  aria-pressed={activeTab === 'form'}
                  className={[
                    'min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-[8px] px-2 text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3 sm:text-[13.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a4fa8]',
                    activeTab === 'form'
                      ? 'bg-white text-[#0b3d7a] shadow-xs'
                      : 'text-[#425470] hover:text-[#14203a]',
                  ].join(' ')}
                >
                  <span className="sm:hidden">Comprovação</span>
                  <span className="hidden sm:inline">Enviar Comprovação</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('ranking')}
                  aria-pressed={activeTab === 'ranking'}
                  className={[
                    'min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-[8px] px-2 text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums sm:px-3 sm:text-[13.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a4fa8]',
                    activeTab === 'ranking'
                      ? 'bg-white text-[#0b3d7a] shadow-xs'
                      : 'text-[#425470] hover:text-[#14203a]',
                  ].join(' ')}
                >
                  <span className="sm:hidden">
                    {driversCount > 0 ? `Ranking (${driversCount})` : 'Ranking'}
                  </span>
                  <span className="hidden sm:inline">
                    {driversCount > 0
                      ? `Ranking de Motoristas (${driversCount})`
                      : 'Ranking de Motoristas'}
                  </span>
                </button>
              </nav>

              {activeTab === 'form' ? (
                <form
                  onSubmit={handleSubmit}
                  noValidate
                  className="mt-2.5 rounded-[10px] bg-white px-3.5 pt-4 pb-5 sm:mt-3 sm:rounded-[12px] sm:px-[18px] sm:pt-[18px]"
                >
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                    <div>
                      <label
                        htmlFor="placa"
                        className="mb-1.5 flex items-center gap-2 text-[14px] font-bold text-[#14203a] sm:mb-2"
                      >
                        Placa do Veículo{' '}
                        <span className="text-[#e0262d]">*</span>
                      </label>
                      <PlateSelector
                        id="placa"
                        placas={placas}
                        value={placa}
                        onChange={(nextPlaca) => {
                          setPlaca(nextPlaca);
                          clearError('placa');
                          setSubmitted(null);
                        }}
                      />
                      <div
                        className="mt-1 min-h-[16px] text-[12.5px] text-[#e0262d]"
                        role="alert"
                      >
                        {errors.placa ?? ''}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="nome"
                        className="mb-1.5 flex items-center gap-2 text-[14px] font-bold text-[#14203a] sm:mb-2"
                      >
                        Seu Nome <span className="text-[#e0262d]">*</span>
                      </label>
                      <DriverSelector
                        id="nome"
                        drivers={DRIVERS}
                        value={nome}
                        onChange={(nextNome) => {
                          setNome(nextNome);
                          clearError('nome');
                          setSubmitted(null);
                        }}
                      />
                      <div
                        className="mt-1 min-h-[16px] text-[12.5px] text-[#e0262d]"
                        role="alert"
                      >
                        {errors.nome ?? ''}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:mt-[22px] sm:grid-cols-2 sm:gap-5">
                    <PhotoDropzone
                      id="foto1"
                      label="Foto do Veículo Completo (Lavado)"
                      points={POINTS_EXTERIOR}
                      icon={
                        <CarExteriorIcon className="h-[24px] w-[24px] sm:h-[26px] sm:w-[26px]" />
                      }
                      file={foto1}
                      error={errors.foto1}
                      onChange={(file) => {
                        setFoto1(file);
                        clearError('foto1');
                        setSubmitted(null);
                      }}
                      onInvalidFile={(msg) =>
                        setErrors((prev) => ({...prev, foto1: msg}))
                      }
                    />

                    <PhotoDropzone
                      id="foto2"
                      label="Foto do Interior do Veículo (Limpo)"
                      points={POINTS_INTERIOR}
                      icon={
                        <CarInteriorIcon className="h-[24px] w-[24px] sm:h-[26px] sm:w-[26px]" />
                      }
                      file={foto2}
                      error={errors.foto2}
                      onChange={(file) => {
                        setFoto2(file);
                        clearError('foto2');
                        setSubmitted(null);
                      }}
                      onInvalidFile={(msg) =>
                        setErrors((prev) => ({...prev, foto2: msg}))
                      }
                    />
                  </div>

                  {selectedDriverTodaySubmission && (
                    <div
                      role="alert"
                      className="mt-4 rounded-[8px] border border-[#f2d08a] bg-[#fff8e6] px-3.5 py-2.5 text-[13px] font-medium text-[#8a5200]"
                    >
                      <strong>{selectedDriverTodaySubmission.nome}</strong> já
                      enviou a comprovação de hoje (
                      <span className="tabular-nums">
                        {selectedDriverTodaySubmission.placa}
                      </span>{' '}
                      às{' '}
                      <span className="tabular-nums">
                        {new Date(
                          selectedDriverTodaySubmission.createdAt,
                        ).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      ). Cada motorista pode enviar apenas 1 vez por dia.
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      submitting || Boolean(selectedDriverTodaySubmission)
                    }
                    className="mt-4 flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-[8px] border-0 bg-[#0a4fa8] text-[15px] font-semibold text-white transition-colors duration-200 hover:bg-[#083f86] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0a4fa8]/35 sm:mt-[22px]"
                  >
                    <CheckIcon className="h-[22px] w-[22px]" />
                    <span>
                      {submitting ? 'Enviando...' : 'Enviar Comprovação'}
                    </span>
                  </button>

                  {submitted && (
                    <div
                      role="status"
                      className="mt-3.5 flex flex-col gap-3 rounded-[8px] bg-[#e6f6ec] px-3.5 py-3 text-[13.5px] font-semibold text-[#1d6b3c] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
                    >
                      <span>
                        ✔ Comprovação enviada! ({submitted.placa} ·{' '}
                        {submitted.nome} · +{submitted.points} pts ·{' '}
                        <span className="tabular-nums">
                          {submitted.timestamp}
                        </span>
                        )
                      </span>
                      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                        <button
                          type="button"
                          onClick={() => setActiveTab('ranking')}
                          className="min-h-[40px] cursor-pointer rounded-md bg-[#1d6b3c] px-3 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#16542f] whitespace-nowrap shrink-0 sm:min-h-[32px] sm:px-2.5 sm:py-1 sm:text-[12.5px]"
                        >
                          Ver ranking
                        </button>
                        <button
                          type="button"
                          onClick={handleReset}
                          className="min-h-[40px] cursor-pointer rounded-md border border-[#1d6b3c]/25 bg-white px-3 py-1.5 text-[13px] font-semibold text-[#1d6b3c] transition-colors hover:bg-[#d8f0e1] whitespace-nowrap shrink-0 sm:min-h-[32px] sm:px-2.5 sm:py-1 sm:text-[12.5px]"
                        >
                          Novo envio
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              ) : (
                <DriverRanking
                  submissions={submissions}
                  canManage={false}
                  onGoToForm={() => setActiveTab('form')}
                  onClearAll={handleClearAll}
                />
              )}
            </>
          )}

          {session && (
            <div className="hidden h-7 sm:block" aria-hidden="true" />
          )}
        </div>
      </main>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#f1f5f9] text-[#14203a] lg:flex-row">
      <aside className="hidden lg:flex lg:w-[244px] lg:shrink-0 lg:flex-col lg:justify-between lg:bg-[#0b3d7a] lg:text-white">
        <div className="p-5">
          <div className="flex items-center gap-3 border-b border-white/15 pb-4">
            <img
              src="./assets/logo_pau_brasil.png"
              alt="Logo Pau Brasil Distribuidora Ambev"
              className="h-11 w-auto shrink-0 object-contain"
            />
            <div className="min-w-0">
              <div className="truncate text-[13px] font-bold leading-tight text-white">
                Pau Brasil Brejo
              </div>
              <div className="mt-0.5 text-[11.5px] text-white/75">
                Programa 5S · Frota
              </div>
            </div>
          </div>

          <nav aria-label="Menu do gestor" className="mt-5 space-y-1">
            {(
              [
                {id: 'dashboard', label: 'Visão Geral'},
                {id: 'form', label: 'Enviar Comprovação'},
                {
                  id: 'ranking',
                  label:
                    driversCount > 0
                      ? `Ranking (${driversCount})`
                      : 'Ranking de Motoristas',
                },
              ] as const
            ).map((navItem) => {
              const active = activeTab === navItem.id;
              return (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setActiveTab(navItem.id)}
                  aria-pressed={active}
                  className={[
                    'flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-[8px] px-3 text-left text-[13.5px] font-semibold transition-colors whitespace-nowrap',
                    active
                      ? 'bg-white text-[#0b3d7a]'
                      : 'text-white/85 hover:bg-white/10 hover:text-white',
                  ].join(' ')}
                >
                  <span>{navItem.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-6 border-t border-white/15 pt-4 text-[12px] text-white/75 tabular-nums space-y-1.5">
            <div className="flex items-center justify-between">
              <span>Veículos na frota</span>
              <span className="font-bold text-white">{placas.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Motoristas ativos</span>
              <span className="font-bold text-white">{DRIVERS.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Registros totais</span>
              <span className="font-bold text-white">{submissions.length}</span>
            </div>
          </div>
        </div>

        <div className="border-t border-white/15 p-4">
          <div className="mb-2.5 text-[12px] text-white/80">
            Gestor <span aria-hidden="true">·</span> Matrícula{' '}
            <span className="font-semibold text-white tabular-nums">
              {session.label}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-white/25 bg-white/10 px-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/20"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sair do Painel</span>
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between gap-3 bg-[#0b3d7a] px-3.5 py-3 text-white lg:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="./assets/logo_pau_brasil.png"
              alt="Logo Pau Brasil Distribuidora Ambev"
              className="h-10 w-auto shrink-0 object-contain"
            />
            <div className="min-w-0">
              <p className="m-0 truncate text-[11px] font-semibold text-white/80">
                Pau Brasil Brejo · Programa 5S
              </p>
              <h1 className="m-0 truncate text-[15px] font-bold">
                Painel do Gestor
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-[7px] bg-white/10 px-3 text-[12.5px] font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sair</span>
          </button>
        </header>

        <nav
          aria-label="Navegação principal"
          className="grid grid-cols-3 gap-1 border-b border-[#dce4f0] bg-white p-1.5 lg:hidden"
        >
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            aria-pressed={activeTab === 'dashboard'}
            className={[
              'min-h-[40px] cursor-pointer rounded-[7px] px-2 text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0',
              activeTab === 'dashboard'
                ? 'bg-[#0b3d7a] text-white'
                : 'text-[#425470] hover:bg-[#eef2f9]',
            ].join(' ')}
          >
            Dashboard
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            aria-pressed={activeTab === 'form'}
            className={[
              'min-h-[40px] cursor-pointer rounded-[7px] px-2 text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0',
              activeTab === 'form'
                ? 'bg-[#0b3d7a] text-white'
                : 'text-[#425470] hover:bg-[#eef2f9]',
            ].join(' ')}
          >
            Comprovação
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ranking')}
            aria-pressed={activeTab === 'ranking'}
            className={[
              'min-h-[40px] cursor-pointer rounded-[7px] px-2 text-[12.5px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums',
              activeTab === 'ranking'
                ? 'bg-[#0b3d7a] text-white'
                : 'text-[#425470] hover:bg-[#eef2f9]',
            ].join(' ')}
          >
            {driversCount > 0 ? `Ranking (${driversCount})` : 'Ranking'}
          </button>
        </nav>

        <main className="min-w-0 flex-1 px-3 pt-3 sm:px-5 sm:pt-4 lg:px-6 lg:py-5">
          {activeTab === 'dashboard' ? (
            <ManagerDashboard
              submissions={submissions}
              placas={placas}
              onDeleteSubmission={handleDeleteSubmission}
              onGoToForm={() => setActiveTab('form')}
            />
          ) : activeTab === 'form' ? (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-[10px] border border-[#dce4f0] bg-white px-3.5 pt-4 pb-5 sm:rounded-[12px] sm:px-5 sm:pt-5"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                <div>
                  <label
                    htmlFor="placa"
                    className="mb-1.5 flex items-center gap-2 text-[14px] font-bold text-[#14203a] sm:mb-2"
                  >
                    Placa do Veículo <span className="text-[#e0262d]">*</span>
                  </label>
                  <PlateSelector
                    id="placa"
                    placas={placas}
                    value={placa}
                    onChange={(nextPlaca) => {
                      setPlaca(nextPlaca);
                      clearError('placa');
                      setSubmitted(null);
                    }}
                  />
                  <div
                    className="mt-1 min-h-[16px] text-[12.5px] text-[#e0262d]"
                    role="alert"
                  >
                    {errors.placa ?? ''}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="nome"
                    className="mb-1.5 flex items-center gap-2 text-[14px] font-bold text-[#14203a] sm:mb-2"
                  >
                    Seu Nome <span className="text-[#e0262d]">*</span>
                  </label>
                  <DriverSelector
                    id="nome"
                    drivers={DRIVERS}
                    value={nome}
                    onChange={(nextNome) => {
                      setNome(nextNome);
                      clearError('nome');
                      setSubmitted(null);
                    }}
                  />
                  <div
                    className="mt-1 min-h-[16px] text-[12.5px] text-[#e0262d]"
                    role="alert"
                  >
                    {errors.nome ?? ''}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:mt-[22px] sm:grid-cols-2 sm:gap-5">
                <PhotoDropzone
                  id="foto1"
                  label="Foto do Veículo Completo (Lavado)"
                  points={POINTS_EXTERIOR}
                  icon={
                    <CarExteriorIcon className="h-[24px] w-[24px] sm:h-[26px] sm:w-[26px]" />
                  }
                  file={foto1}
                  error={errors.foto1}
                  onChange={(file) => {
                    setFoto1(file);
                    clearError('foto1');
                    setSubmitted(null);
                  }}
                  onInvalidFile={(msg) =>
                    setErrors((prev) => ({...prev, foto1: msg}))
                  }
                />

                <PhotoDropzone
                  id="foto2"
                  label="Foto do Interior do Veículo (Limpo)"
                  points={POINTS_INTERIOR}
                  icon={
                    <CarInteriorIcon className="h-[24px] w-[24px] sm:h-[26px] sm:w-[26px]" />
                  }
                  file={foto2}
                  error={errors.foto2}
                  onChange={(file) => {
                    setFoto2(file);
                    clearError('foto2');
                    setSubmitted(null);
                  }}
                  onInvalidFile={(msg) =>
                    setErrors((prev) => ({...prev, foto2: msg}))
                  }
                />
              </div>

              {selectedDriverTodaySubmission && (
                <div
                  role="alert"
                  className="mt-4 rounded-[8px] border border-[#f2d08a] bg-[#fff8e6] px-3.5 py-2.5 text-[13px] font-medium text-[#8a5200]"
                >
                  <strong>{selectedDriverTodaySubmission.nome}</strong> já
                  enviou a comprovação de hoje (
                  <span className="tabular-nums">
                    {selectedDriverTodaySubmission.placa}
                  </span>{' '}
                  às{' '}
                  <span className="tabular-nums">
                    {new Date(
                      selectedDriverTodaySubmission.createdAt,
                    ).toLocaleTimeString('pt-BR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  ). Cada motorista pode enviar apenas 1 vez por dia.
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || Boolean(selectedDriverTodaySubmission)}
                className="mt-4 flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-[8px] border-0 bg-[#0a4fa8] text-[15px] font-semibold text-white transition-colors duration-200 hover:bg-[#083f86] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0a4fa8]/35 sm:mt-[22px]"
              >
                <CheckIcon className="h-[22px] w-[22px]" />
                <span>
                  {submitting ? 'Enviando...' : 'Enviar Comprovação'}
                </span>
              </button>

              {submitted && (
                <div
                  role="status"
                  className="mt-3.5 flex flex-col gap-3 rounded-[8px] bg-[#e6f6ec] px-3.5 py-3 text-[13.5px] font-semibold text-[#1d6b3c] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
                >
                  <span>
                    ✔ Comprovação enviada! ({submitted.placa} · {submitted.nome}{' '}
                    · +{submitted.points} pts ·{' '}
                    <span className="tabular-nums">{submitted.timestamp}</span>)
                  </span>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                    <button
                      type="button"
                      onClick={() => setActiveTab('ranking')}
                      className="min-h-[40px] cursor-pointer rounded-md bg-[#1d6b3c] px-3 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#16542f] whitespace-nowrap shrink-0 sm:min-h-[32px] sm:px-2.5 sm:py-1 sm:text-[12.5px]"
                    >
                      Ver ranking
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="min-h-[40px] cursor-pointer rounded-md border border-[#1d6b3c]/25 bg-white px-3 py-1.5 text-[13px] font-semibold text-[#1d6b3c] transition-colors hover:bg-[#d8f0e1] whitespace-nowrap shrink-0 sm:min-h-[32px] sm:px-2.5 sm:py-1 sm:text-[12.5px]"
                    >
                      Novo envio
                    </button>
                  </div>
                </div>
              )}
            </form>
          ) : (
            <>
              <DriverRanking
                submissions={submissions}
                canManage={isAdmin}
                onGoToForm={() => setActiveTab('form')}
                onClearAll={handleClearAll}
              />

              <section className="mt-3 rounded-[10px] border border-[#dce4f0] bg-white px-3.5 py-3 sm:rounded-[12px] sm:px-5">
                <button
                  type="button"
                  onClick={() => setShowPlatesManager((prev) => !prev)}
                  aria-expanded={showPlatesManager}
                  className="flex min-h-[44px] sm:min-h-[36px] w-full cursor-pointer items-center justify-between gap-2 text-left text-[14px] font-bold text-[#14203a] transition-colors hover:text-[#0b3d7a]"
                >
                  <span className="tabular-nums">
                    Gerenciar Placas ({placas.length})
                  </span>
                  <ChevronDownIcon
                    className={[
                      'h-4 w-4 shrink-0 text-[#51627a] transition-transform duration-200',
                      showPlatesManager ? 'rotate-180' : '',
                    ].join(' ')}
                  />
                </button>

                {showPlatesManager && (
                  <div className="mt-3 border-t border-[#eef2f8] pt-3 pb-2">
                    <p className="text-[12.5px] text-[#6b7a90]">
                      Adicione ou remova placas disponíveis para os motoristas.
                    </p>

                    <form
                      onSubmit={handleAddPlaca}
                      className="mt-3 flex flex-col gap-2 sm:flex-row"
                    >
                      <input
                        type="text"
                        value={newPlaca}
                        onChange={(e) => {
                          setNewPlaca(e.target.value);
                          setPlacaError('');
                        }}
                        placeholder="Nova placa (ex: NPR2601)"
                        aria-label="Nova placa"
                        className="h-[44px] flex-1 rounded-[8px] border border-[#cfd8e6] bg-white px-3.5 text-[16px] uppercase text-[#14203a] outline-none transition-[border-color,box-shadow] placeholder:normal-case placeholder:text-[#8a96a8] sm:h-[38px] sm:text-[13.5px] focus:border-[#0a4fa8] focus:shadow-[0_0_0_3px_rgba(10,79,168,0.15)]"
                      />
                      <button
                        type="submit"
                        className="min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-[8px] bg-[#0a4fa8] px-4 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#083f86] whitespace-nowrap shrink-0"
                      >
                        Adicionar placa
                      </button>
                    </form>
                    {placaError && (
                      <div
                        className="mt-1.5 text-[12.5px] text-[#e0262d]"
                        role="alert"
                      >
                        {placaError}
                      </div>
                    )}

                    <ul className="mt-3 divide-y divide-[#eef2f8]">
                      {placas.map((item) => (
                        <li
                          key={item}
                          className="flex items-center justify-between py-2 text-[13.5px]"
                        >
                          <span className="font-semibold text-[#14203a] tabular-nums">
                            {item}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemovePlaca(item)}
                            disabled={placas.length <= 1}
                            className="min-h-[44px] sm:min-h-[34px] cursor-pointer rounded-md px-3 sm:px-2.5 text-[13px] sm:text-[12.5px] font-semibold text-[#e0262d] transition-colors hover:bg-[#fdecec] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                          >
                            Remover
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
