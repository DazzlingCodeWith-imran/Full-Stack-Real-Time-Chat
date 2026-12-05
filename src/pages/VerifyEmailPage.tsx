import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { useAuthStore } from '../store/useAuthStore';

export const VerifyEmailPage: React.FC = () => {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const refreshUser = useAuthStore((s) => s.refreshUser);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Verification token is missing.');
      return;
    }

    api
      .post('/auth/verify-email', { token })
      .then(async () => {
        setStatus('success');
        setMessage('Your email address has been verified.');
        if (isAuthenticated) {
          await refreshUser().catch(() => {});
        }
      })
      .catch((err) => {
        setStatus('error');
        setMessage(extractApiError(err, 'Verification link is invalid or expired.'));
      });
  }, [token, isAuthenticated, refreshUser]);

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
        {status === 'success' && <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />}
        {status === 'error' && <XCircle className="w-12 h-12 text-rose-500 mx-auto" />}
        <h1 className="font-display text-xl font-bold">
          {status === 'verifying'
            ? 'Verifying email'
            : status === 'success'
              ? 'Email verified'
              : 'Verification failed'}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{message}</p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition-colors"
          >
            Continue to Relay
          </Link>
        </div>
      </div>
    </div>
  );
};
