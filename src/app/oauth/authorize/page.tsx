'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { useAuthStore } from '@/hooks/use-auth-store';

function AuthorizeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const [hydrated, setHydrated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientId = searchParams.get('client_id') || 'mcp-default-client';
  const redirectUri = searchParams.get('redirect_uri') || '';
  const codeChallenge = searchParams.get('code_challenge') || '';
  const codeChallengeMethod = searchParams.get('code_challenge_method') || 'S256';
  const state = searchParams.get('state') || '';

  useEffect(() => {
    const unsub = useAuthStore.persist.onFinishHydration(() => {
      setHydrated(true);
    });
    if (useAuthStore.persist.hasHydrated()) {
      setHydrated(true);
    }
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      const currentUrl =
        typeof window !== 'undefined'
          ? window.location.pathname + window.location.search
          : '/oauth/authorize';
      router.replace(`/login?callbackUrl=${encodeURIComponent(currentUrl)}`);
    }
  }, [hydrated, user, router]);

  const handleApprove = async () => {
    if (!user) return;
    if (!redirectUri) {
      setError('Parameter redirect_uri tidak ditemukan.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch('/api/oauth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          clientId,
          redirectUri,
          codeChallenge,
          codeChallengeMethod,
          state,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || 'Gagal memberikan otorisasi.');
        return;
      }

      window.location.href = data.redirectTo;
    } catch {
      setError('Terjadi kesalahan jaringan saat memproses otorisasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeny = () => {
    if (!redirectUri) {
      router.push('/dashboard');
      return;
    }
    try {
      const url = new URL(redirectUri);
      url.searchParams.set('error', 'access_denied');
      if (state) url.searchParams.set('state', state);
      window.location.href = url.toString();
    } catch {
      router.push('/dashboard');
    }
  };

  if (!hydrated || !user) {
    return (
      <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-2xl p-8 text-center shadow-sm">
        <p className="text-sm text-on-surface-variant">
          Memeriksa sesi login...
        </p>
      </div>
    );
  }

  const loginCallback =
    typeof window !== 'undefined'
      ? encodeURIComponent(window.location.pathname + window.location.search)
      : encodeURIComponent('/oauth/authorize');

  return (
    <div className="w-full max-w-md relative z-10">
      <div className="text-center mb-6">
        <div className="flex justify-center items-center gap-3 mb-2">
          <Image
            src="/logo.png"
            alt="Finance Reporting"
            width={44}
            height={44}
            className="rounded-xl object-contain"
          />
          <div className="text-left">
            <h1 className="text-xl font-bold text-primary tracking-tight leading-none">
              Finance Reporting
            </h1>
            <p className="text-xs text-on-surface-variant">
              Otorisasi Akses MCP Server
            </p>
          </div>
        </div>
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
        <header className="space-y-1">
          <h2 className="text-lg font-semibold text-on-surface">
            Izinkan Koneksi AI Assistant?
          </h2>
          <p className="text-sm text-on-surface-variant">
            Aplikasi <span className="font-semibold text-on-surface">{clientId}</span>{' '}
            meminta izin mengakses data Finance Reporting Anda.
          </p>
        </header>

        <div className="bg-surface border border-outline-variant rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
              Akun Terhubung
            </span>
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container">
              {user.role}
            </span>
          </div>
          <p className="text-sm font-semibold text-on-surface">
            {user.name || user.email}
          </p>
          <p className="text-xs text-on-surface-variant">{user.email}</p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            Izin yang Diminta
          </p>
          <ul className="text-sm text-on-surface-variant space-y-1.5 list-disc list-inside">
            <li>Melihat daftar laporan keuangan ({user.role === 'ADMIN' ? 'semua pengguna' : 'milik Anda'})</li>
            <li>Melihat ringkasan pendapatan, pengeluaran, dan laba/rugi</li>
            <li>Membuat laporan keuangan baru atas nama akun Anda</li>
          </ul>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-error-container text-on-error-container text-xs font-medium">
            {error}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={handleDeny}
            disabled={submitting}
            className="flex-1 py-2.5 px-4 rounded-xl border border-outline-variant text-sm font-semibold text-on-surface hover:bg-surface-variant transition-colors disabled:opacity-60"
          >
            Tolak
          </button>
          <button
            type="button"
            onClick={handleApprove}
            disabled={submitting}
            className="flex-1 py-2.5 px-4 rounded-xl bg-primary text-on-primary text-sm font-bold hover:bg-primary-container transition-colors disabled:opacity-60"
          >
            {submitting ? 'Memproses...' : 'Izinkan Akses'}
          </button>
        </div>

        <footer className="pt-4 border-t border-outline-variant text-center">
          <Link
            href={`/login?callbackUrl=${loginCallback}`}
            className="text-xs text-secondary font-semibold hover:underline"
          >
            Masuk dengan akun lain
          </Link>
        </footer>
      </div>
    </div>
  );
}

export default function OAuthAuthorizePage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-background px-4 py-12">
      <Suspense
        fallback={
          <div className="text-sm text-on-surface-variant">Memuat...</div>
        }
      >
        <AuthorizeContent />
      </Suspense>
    </main>
  );
}
