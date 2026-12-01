import {Component, type ErrorInfo, type ReactNode} from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Erro inesperado na aplicação.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Erro capturado pelo ErrorBoundary:', error, info);
  }

  handleReload = (): void => {
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-dvh items-center justify-center bg-[#f4f6fb] px-4 py-8 text-[#14203a]">
          <div className="w-full max-w-[460px] rounded-[14px] bg-[#eef2f9] p-2 shadow-[0_6px_24px_rgba(20,40,90,0.10)]">
            <div className="rounded-[10px] bg-white px-5 py-6 text-center">
              <h1 className="text-[17px] font-bold text-[#0b3d7a]">
                Falha de conexão com o banco de dados
              </h1>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#51627a]">
                Não foi possível concluir a operação no Firestore. Verifique sua
                conexão e tente novamente.
              </p>
              <button
                type="button"
                onClick={this.handleReload}
                className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[8px] bg-[#0a4fa8] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[#083f86]"
              >
                Recarregar aplicação
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
