'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { authService } from '@/lib/auth-service';
import { useAuth } from '@/hooks/useAuth';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(
    'loading'
  );
  const [error, setError] = useState<string>('');

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const token = searchParams.get('token');
        const errorParam = searchParams.get('error');

        if (errorParam) {
          throw new Error(
            `Authentication failed: ${decodeURIComponent(errorParam)}`
          );
        }

        if (!token) {
          // If no token, try to handle OAuth callback with code
          const code = searchParams.get('code');
          const state = searchParams.get('state');

          if (!code) {
            throw new Error('No authentication token or code found');
          }

          // Handle the OAuth callback
          await authService.handleAuthCallback(code, state || undefined);
          await refreshUser();
        } else {
          // If we have a token directly (from backend redirect), store it
          authService.setToken(decodeURIComponent(token));

          // Populate the shared auth context so the dashboard doesn't need
          // its own separate profile fetch right after this one.
          const user = await refreshUser();
          if (!user) {
            throw new Error('Failed to get user information');
          }
        }

        setStatus('success');
        router.push('/dashboard');
      } catch (error) {
        console.error('Auth callback error:', error);
        setStatus('error');
        setError(
          error instanceof Error ? error.message : 'Authentication failed'
        );

        // Redirect to login page after error
        setTimeout(() => {
          router.push('/login');
        }, 3000);
      }
    };

    handleCallback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, searchParams]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="max-w-md w-full bg-card rounded-lg shadow-md p-8 text-center border border-border">
        {status === 'loading' && (
          <>
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-foreground mb-2">
              Completing sign in...
            </h2>
            <p className="text-muted-foreground">
              Please wait while we complete your authentication.
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <div className="w-12 h-12 bg-green-100 dark:bg-green-950/60 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg
                className="w-6 h-6 text-green-600 dark:text-green-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-foreground mb-2">
              Sign in successful!
            </h2>
            <p className="text-muted-foreground">
              Redirecting you to your dashboard...
            </p>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-12 h-12 bg-red-100 dark:bg-red-950/60 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg
                className="w-6 h-6 text-red-600 dark:text-red-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </div>
            <h2 className="text-xl font-semibold text-foreground mb-2">
              Sign in failed
            </h2>
            <p className="text-muted-foreground mb-4">
              {error || 'Something went wrong during authentication.'}
            </p>
            <p className="text-sm text-muted-foreground">
              Redirecting you back to login...
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          Loading...
        </div>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
