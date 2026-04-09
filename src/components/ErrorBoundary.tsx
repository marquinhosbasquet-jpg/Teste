import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends (React.Component as any) {
  constructor(props: any) {
    super(props);
    this.state = {
      hasError: false,
      error: null
    };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('Uncaught error:', error, errorInfo);
  }

  render() {
    const { hasError, error } = this.state;
    if (hasError) {
      return (
        <div className="flex h-screen flex-col items-center justify-center bg-black p-6 text-center text-white">
          <h1 className="text-2xl font-bold text-red-500 mb-4">Algo deu errado</h1>
          <p className="text-zinc-400 mb-6">Ocorreu um erro inesperado no aplicativo.</p>
          <pre className="bg-zinc-900 p-4 rounded-xl text-xs text-left overflow-auto max-w-full mb-6 text-zinc-500">
            {error?.message}
          </pre>
          <button
            onClick={() => window.location.reload()}
            className="rounded-xl bg-white px-6 py-3 font-bold text-black"
          >
            Recarregar App
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
