import {useState, type FormEvent} from 'react';
import {Car, Eye, EyeOff, Lock, LogIn} from 'lucide-react';
import {verifyAdminCredential, type AuthSession} from '../utils/auth';

interface LoginScreenProps {
  onLogin: (session: AuthSession) => void;
}

export function LoginScreen({onLogin}: LoginScreenProps) {
  const [matricula, setMatricula] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleDriverAccess = () => {
    onLogin({
      role: 'driver',
      label: 'Motorista',
    });
  };

  const handleAdminSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    const cleanMatricula = matricula.trim();
    if (!cleanMatricula) {
      setError('Informe sua matrícula.');
      return;
    }
    if (!password) {
      setError('Informe sua senha.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await verifyAdminCredential(cleanMatricula, password);
      if (!result.ok || !result.matricula) {
        setError(result.error ?? 'Matrícula ou senha incorretas.');
        return;
      }
      onLogin({
        role: 'admin',
        label: result.matricula,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mt-2.5 rounded-[10px] bg-white px-3 pt-3.5 pb-5 sm:mt-3 sm:rounded-[12px] sm:px-6 sm:pt-6 sm:pb-7">
      <div className="md:grid md:grid-cols-2 md:items-start md:gap-8">
        <div className="rounded-[10px] border border-[#d6e2f5] bg-[#f4f8ff] p-3.5 sm:p-5">
          <h2 className="text-[16px] font-bold text-[#0b3d7a] sm:text-[17px]">
            Área do Motorista
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[#425470] sm:text-[13.5px]">
            Acesso liberado para enviar fotos da limpeza do veículo e acompanhar o
            ranking de pontuação do Programa 5S.
          </p>
          <button
            type="button"
            onClick={handleDriverAccess}
            className="mt-3.5 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#0a4fa8] px-3 text-[14.5px] font-semibold text-white transition-colors hover:bg-[#083f86] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0a4fa8]/35 sm:gap-2.5 sm:px-4 sm:text-[15px]"
          >
            <Car className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Entrar como Motorista</span>
            <span className="hidden sm:inline">
              Entrar como Motorista (Acesso Liberado)
            </span>
          </button>
        </div>

        <div className="my-5 flex items-center gap-3 md:hidden">
          <div className="h-px flex-1 bg-[#e4eaf3]" aria-hidden="true" />
          <span className="text-[12px] font-semibold text-[#6b7a90]">
            ou login administrativo
          </span>
          <div className="h-px flex-1 bg-[#e4eaf3]" aria-hidden="true" />
        </div>

        <form onSubmit={handleAdminSubmit} noValidate className="space-y-3.5">
        <div>
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#0b3d7a]" aria-hidden="true" />
            <h2 className="text-[15px] font-bold text-[#14203a]">
              Acesso do Gestor
            </h2>
          </div>
          <p className="mt-0.5 text-[12.5px] text-[#6b7a90]">
            Entre com sua matrícula e senha.
          </p>
        </div>

        <div>
          <label
            htmlFor="login-matricula"
            className="mb-1.5 block text-[13.5px] font-bold text-[#14203a]"
          >
            Matrícula
          </label>
          <input
            id="login-matricula"
            type="text"
            inputMode="numeric"
            value={matricula}
            onChange={(e) => {
              setMatricula(e.target.value);
              setError('');
            }}
            placeholder="Digite sua matrícula"
            autoComplete="username"
            required
            className="h-[46px] w-full rounded-[8px] border border-[#cfd8e6] bg-white px-3.5 text-[16px] text-[#14203a] outline-none transition-[border-color,box-shadow] placeholder:text-[#8a96a8] sm:h-[42px] sm:text-[14.5px] focus:border-[#0a4fa8] focus:shadow-[0_0_0_3px_rgba(10,79,168,0.15)]"
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="mb-1.5 block text-[13.5px] font-bold text-[#14203a]"
          >
            Senha
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              placeholder="Digite sua senha"
              autoComplete="current-password"
              required
              className="h-[46px] w-full rounded-[8px] border border-[#cfd8e6] bg-white pr-11 pl-3.5 text-[16px] text-[#14203a] outline-none transition-[border-color,box-shadow] placeholder:text-[#8a96a8] sm:h-[42px] sm:text-[14.5px] focus:border-[#0a4fa8] focus:shadow-[0_0_0_3px_rgba(10,79,168,0.15)]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#6b7a90] hover:text-[#14203a]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {error && (
          <div className="text-[13px] font-medium text-[#e0262d]" role="alert">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#cfd8e6] bg-white px-4 text-[14.5px] font-semibold text-[#14203a] transition-colors hover:border-[#0a4fa8] hover:text-[#0b3d7a] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-[#0a4fa8]/25 sm:min-h-[44px]"
        >
          <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Entrar como Gestor</span>
        </button>
        </form>
      </div>
    </section>
  );
}
