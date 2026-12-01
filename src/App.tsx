import {useEffect, useRef, useState, type FormEvent} from 'react';
import {LogOut} from 'lucide-react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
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
import {DriverRanking} from './components/DriverRanking';
import {ManagerDashboard} from './components/ManagerDashboard';
import {LoginScreen} from './components/LoginScreen';
import {db, handleFirestoreError, OperationType} from './firebase';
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
    const recordId = `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`;

    setSubmitting(true);
    try {
      await setDoc(doc(db, 'submissions', recordId), {
        placa: cleanPlaca,
        nome: cleanNome,
        exteriorCount,
        interiorCount,
        createdAt: serverTimestamp(),
      });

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
        const batch = writeBatch(db);
        snap.docs.forEach((docSnap) => {
          batch.delete(docSnap.ref);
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
      await deleteDoc(doc(db, 'submissions', id));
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

  return (
    <main className="flex min-h-dvh justify-center bg-[#f4f6fb] px-2 pt-2.5 pb-[max(2rem,env(safe-area-inset-bottom))] text-[#14203a] sm:px-4 sm:py-4">
      <div className="w-full self-start rounded-[14px] bg-[#eef2f9] p-1.5 shadow-[0_6px_24px_rgba(20,40,90,0.10)] sm:rounded-[18px] sm:p-2.5">
        <header className="flex items-center gap-3.5 rounded-[10px] bg-[#0b3d7a] px-3.5 py-3 text-white sm:gap-5 sm:rounded-[12px] sm:px-6 sm:py-[16px]">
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
                : isAdmin && activeTab === 'dashboard'
                  ? 'Painel gerencial com os indicadores enviados pelos motoristas'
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
                {session.role === 'driver' ? (
                  <span>
                    Motorista <span aria-hidden="true">·</span> Acesso liberado
                  </span>
                ) : (
                  <span>
                    Gestor <span aria-hidden="true">·</span> Matrícula{' '}
                    <span className="tabular-nums">{session.label}</span>
                  </span>
                )}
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
              className={[
                'mt-1.5 grid gap-1 rounded-[10px] bg-[#dfe6f3] p-1 sm:mt-2',
                isAdmin ? 'grid-cols-3' : 'grid-cols-2',
              ].join(' ')}
            >
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  aria-pressed={activeTab === 'dashboard'}
                  className={[
                    'min-h-[44px] sm:min-h-[38px] cursor-pointer rounded-[8px] px-2 text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3 sm:text-[13.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0a4fa8]',
                    activeTab === 'dashboard'
                      ? 'bg-white text-[#0b3d7a] shadow-xs'
                      : 'text-[#425470] hover:text-[#14203a]',
                  ].join(' ')}
                >
                  <span className="sm:hidden">Dashboard</span>
                  <span className="hidden sm:inline">Dashboard Gestor</span>
                </button>
              )}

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

            {activeTab === 'dashboard' && isAdmin ? (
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
                className="mt-2.5 rounded-[10px] bg-white px-3.5 pt-4 pb-5 sm:mt-3 sm:rounded-[12px] sm:px-[18px] sm:pt-[18px]"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                  <div>
                    <label
                      htmlFor="placa"
                      className="mb-1.5 flex items-center gap-2 text-[14px] font-bold text-[#14203a] sm:mb-2"
                    >
                      Placa do Veículo <span className="text-[#e0262d]">*</span>
                    </label>
                    <div className="relative">
                      <select
                        id="placa"
                        value={placa}
                        onChange={(e) => {
                          setPlaca(e.target.value);
                          clearError('placa');
                          setSubmitted(null);
                        }}
                        required
                        className="h-[46px] w-full appearance-none rounded-[8px] border border-[#cfd8e6] bg-white pr-10 pl-3.5 text-[16px] text-[#14203a] outline-none transition-[border-color,box-shadow] sm:h-[42px] sm:text-[14.5px] focus:border-[#0a4fa8] focus:shadow-[0_0_0_3px_rgba(10,79,168,0.15)]"
                      >
                        <option value="">Selecione a placa</option>
                        {placas.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                      <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#14203a]" />
                    </div>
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
                    <div className="relative">
                      <select
                        id="nome"
                        value={nome}
                        onChange={(e) => {
                          setNome(e.target.value);
                          clearError('nome');
                          setSubmitted(null);
                        }}
                        required
                        className="h-[46px] w-full truncate appearance-none rounded-[8px] border border-[#cfd8e6] bg-white pr-10 pl-3.5 text-[16px] text-[#14203a] outline-none transition-[border-color,box-shadow] sm:h-[42px] sm:text-[14.5px] focus:border-[#0a4fa8] focus:shadow-[0_0_0_3px_rgba(10,79,168,0.15)]"
                      >
                        <option value="">Selecione seu nome</option>
                        {DRIVERS.map((driver) => (
                          <option key={driver.cod} value={driver.nomeAbreviado}>
                            {driver.nomeAbreviado}
                          </option>
                        ))}
                      </select>
                      <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#14203a]" />
                    </div>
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

                <button
                  type="submit"
                  disabled={submitting}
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
              <>
                <DriverRanking
                  submissions={submissions}
                  canManage={isAdmin}
                  onGoToForm={() => setActiveTab('form')}
                  onClearAll={handleClearAll}
                />

                {isAdmin && (
                  <section className="mt-2.5 rounded-[10px] bg-white px-3.5 py-3 sm:mt-3 sm:rounded-[12px] sm:px-[18px]">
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
                )}
              </>
            )}
          </>
        )}

        <div className="hidden h-7 sm:block" aria-hidden="true" />
      </div>
    </main>
  );
}
