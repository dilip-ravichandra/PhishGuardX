import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { loginSchema, type LoginFormValues } from '../../features/auth/schemas';
import { TextField } from '../../components/ui/TextField';
import { Button } from '../../components/ui/Button';
import { SyncScreen } from '../../components/shared/SyncScreen';
import { AuthLayout } from '../../layouts/AuthLayout';
import { extractErrorMessage } from '../../utils/error-message';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [syncing, setSyncing] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginFormValues) {
    try {
      await login(values);
      // Brief "syncing" beat so the account restore (risk score, scan
      // history, profile) reads as an intentional sync rather than a blank
      // flash before the dashboard mounts.
      setSyncing(true);
      setTimeout(() => navigate('/dashboard'), 700);
    } catch (error) {
      const message = extractErrorMessage(error) ?? 'Invalid email or password';
      toast.error(message);
    }
  }

  return (
    <AnimatePresence mode="wait">
      {syncing ? (
        <motion.div key="sync" exit={{ opacity: 0 }}>
          <SyncScreen title="Syncing your account..." subtitle="Pulling in your scans, risk score and history." />
        </motion.div>
      ) : (
        <motion.div key="form" exit={{ opacity: 0 }}>
          <AuthLayout>
            <div className="mb-6">
              <h1 className="font-display mb-1 text-xl font-semibold text-slate-100">Sign in</h1>
              <p className="text-sm text-slate-400">Welcome back to PhishGuardX.</p>
            </div>

            <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
              <TextField
                label="Email"
                type="email"
                autoComplete="email"
                error={errors.email?.message}
                {...register('email')}
              />
              <TextField
                label="Password"
                type="password"
                autoComplete="current-password"
                error={errors.password?.message}
                {...register('password')}
              />
              <Button type="submit" isLoading={isSubmitting} className="mt-1 flex items-center justify-center gap-2">
                <LogIn size={15} />
                Sign in
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-400">
              Don&apos;t have an account?{' '}
              <Link to="/register" className="font-medium text-brand hover:underline">
                Register
              </Link>
            </p>
          </AuthLayout>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
