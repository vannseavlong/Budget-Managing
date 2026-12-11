'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';

export function SignupCard() {
  const { login, registerWithPassword, isLoading } = useAuth();
  const router = useRouter();

  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleGoogleSignup = async () => {
    try {
      setIsGoogleLoading(true);
      setError('');
      await login(); // Triggers Google OAuth, creates the user's spreadsheet on first login
    } catch (error) {
      console.error('Google signup failed:', error);
      setError('Google signup failed. Please try again.');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handlePasswordSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    try {
      setIsSubmitting(true);
      setError('');
      await registerWithPassword(email, password, name);
      router.push('/dashboard');
    } catch (error: any) {
      console.error('Signup failed:', error);
      const message =
        error?.response?.data?.errors?.join?.(', ') ||
        error?.response?.data?.message ||
        'Failed to create account.';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-[400px] space-y-5 sm:space-y-6 bg-background px-1 py-2 sm:border sm:border-border sm:bg-card sm:p-8 sm:rounded-lg sm:shadow-lg">
      {/* Header */}
      <div className="text-center space-y-3">
        <div className="flex justify-center">
          <Image
            src="/images/MMS-Logo.png"
            alt="MMS Logo"
            width={500}
            height={500}
            priority
            className="h-36 w-auto object-contain sm:h-auto sm:w-full"
          />
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-foreground text-balance">
          Create Your Account
        </h1>
        <p className="text-muted-foreground">
          Start managing your budget today
        </p>
      </div>

      {/* Error Message */}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md">
          <p className="text-sm text-destructive">{error}</p>
        </div>
      )}

      {/* Email/password signup */}
      <form className="space-y-3" onSubmit={handlePasswordSignup}>
        <div className="space-y-1.5">
          <Label htmlFor="signup-name">Name</Label>
          <Input
            id="signup-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="signup-email">Email</Label>
          <Input
            id="signup-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="signup-password">Password</Label>
          <Input
            id="signup-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="signup-confirm-password">Confirm Password</Label>
          <Input
            id="signup-confirm-password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </div>
        <Button
          type="submit"
          className="w-full"
          loading={isSubmitting}
          disabled={isLoading}
        >
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">OR</span>
        <div className="h-px flex-1 bg-border" />
      </div>

      {/* Continue with Google */}
      <Button
        type="button"
        onClick={handleGoogleSignup}
        disabled={isLoading || isGoogleLoading}
        className="w-full flex items-center justify-center gap-2 border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:bg-[#131314] dark:border-gray-600 dark:text-white dark:hover:bg-[#1e1f20] disabled:opacity-50"
      >
        {isGoogleLoading ? (
          <div className="w-5 h-5 border-2 border-gray-700 dark:border-gray-300 border-t-transparent rounded-full animate-spin" />
        ) : (
          <Image
            src="/icons/Google.svg"
            alt="Google"
            width={20}
            height={20}
            className="object-contain"
          />
        )}
        {isGoogleLoading ? 'Redirecting...' : 'Continue with Google'}
      </Button>

      {/* Already have an account */}
      <div className="text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          href="/login"
          className="font-medium text-foreground hover:text-muted-foreground underline"
        >
          Login here
        </Link>
      </div>

      {/* Terms and Privacy */}
      <div className="text-center text-sm text-muted-foreground">
        By continuing, you agree to our{' '}
        <a
          href="/terms"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-foreground"
        >
          Terms of Service
        </a>{' '}
        and{' '}
        <a
          href="/privacy"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-foreground"
        >
          Privacy Policy
        </a>
        .
      </div>
    </div>
  );
}
