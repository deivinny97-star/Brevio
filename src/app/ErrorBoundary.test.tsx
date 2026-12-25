import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

function FaultyComponent({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('token_secret_do_not_display_123');
  }
  return <div>Conteúdo recuperado</div>;
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('captura erros de renderização sem exibir stack trace ou mensagem interna ao usuário', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ErrorBoundary scope="route">
        <FaultyComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Não foi possível carregar esta tela')).toBeInTheDocument();
    expect(screen.queryByText(/token_secret_do_not_display_123/i)).not.toBeInTheDocument();
    expect(consoleSpy).toHaveBeenCalled();
  });

  it('permite tentar novamente e se recupera quando a falha cessa', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldThrow = true;

    function DynamicChild() {
      if (shouldThrow) {
        throw new Error('Falha transitória');
      }
      return <div>Interface restaurada</div>;
    }

    render(
      <ErrorBoundary scope="global">
        <DynamicChild />
      </ErrorBoundary>
    );

    expect(screen.getByText('Não foi possível carregar esta tela')).toBeInTheDocument();

    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(screen.getByText('Interface restaurada')).toBeInTheDocument();
  });

  it('limpa o erro automaticamente quando resetKey muda (navegação de rota)', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { rerender } = render(
      <ErrorBoundary scope="route" resetKey="/rota-com-erro">
        <FaultyComponent shouldThrow={true} />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerender(
      <ErrorBoundary scope="route" resetKey="/rota-estavel">
        <FaultyComponent shouldThrow={false} />
      </ErrorBoundary>
    );

    expect(screen.getByText('Conteúdo recuperado')).toBeInTheDocument();
  });
});
