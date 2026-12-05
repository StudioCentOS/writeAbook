'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface FirestoreErrorBoundaryProps {
  children: React.ReactNode;
}

interface FirestoreErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export default class FirestoreErrorBoundary extends React.Component<
  FirestoreErrorBoundaryProps,
  FirestoreErrorBoundaryState
> {
  constructor(props: FirestoreErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): FirestoreErrorBoundaryState {
    let readable =
      'Si è verificato un problema imprevisto durante il salvataggio dei dati.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
      };
      if (parsed && parsed.error) {
        if (parsed.error.toLowerCase().includes('quota')) {
          readable =
            'È stato raggiunto il limite giornaliero del salvataggio online. I tuoi testi restano comunque al sicuro su questo dispositivo e potrai scaricarli o riprovare domani.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          readable =
            'Non hai i permessi per modificare questo progetto condiviso. Verifica di aver effettuato l’accesso con l’account autorizzato.';
        }
      }
    } catch {
      if (error.message) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-8 max-w-xl rounded-2xl border border-[#E6DFD8] bg-[#FFFFFF] p-6 text-[#141413] shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-[#A63535]" aria-hidden="true" />
            <div>
              <h2 className="font-serif text-2xl font-normal tracking-[-0.02em]">
                Piccolo intoppo di collegamento
              </h2>
              <p className="mt-2 text-base leading-relaxed text-[#6C6A64]">
                {this.state.message}
              </p>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#CC785C] px-4 py-2 text-sm font-semibold text-[#FFFFFF] hover:bg-[#B8674C]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Riprova</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
