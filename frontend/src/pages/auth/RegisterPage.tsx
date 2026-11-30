import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { registerSchema, type RegisterFormValues } from '../../features/auth/schemas';
import { TextField } from '../../components/ui/TextField';
import { Button } from '../../components/ui/Button';
import { SyncScreen } from '../../components/shared/SyncScreen';
import { AuthLayout } from '../../layouts/AuthLayout';
import { extractErrorMessage } from '../../utils/error-message';

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [syncing, setSyncing] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<RegisterFormValues>({ resolver: zodResolver(registerSchema) });

  async function onSubmit(values: RegisterFormValues) {
    try {
      await registerUser(values);
      setSyncing(true);
      setTimeout(() => navigate('/dashboard'), 700);
    } catch (error) {
      const message = extractErrorMessage(error) ?? 'Registration failed. Please try again.';
      toast.error(message);
    }
  }

  return (
    <AnimatePresence mode="wait">
      {syncing ? (
        <motion.div key="sync" exit={{ opacity: 0 }}>
          <SyncScreen title="Setting up your account..." subtitle="Provisioning your security profile." />
        </motion.div>
      ) : (
        <motion.div key="form" exit={{ opacity: 0 }}>
          <AuthLayout>
            <div className="mb-6">
              <h1 className="font-display mb-1 text-xl font-semibold text-slate-100">Create your account</h1>
              <p className="text-sm text-slate-400">Start protecting your inbox with PhishGuardX.</p>
            </div>

            <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
              <TextField label="Full name" autoComplete="name" error={errors.name?.message} {...register('name')} />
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
                autoComplete="new-password"
                error={errors.password?.message}
                {...register('password')}
              />
              <TextField
                label="Confirm password"
                type="password"
                autoComplete="new-password"
                error={errors.confirmPassword?.message}
                {...register('confirmPassword')}
              />
              <Button type="submit" isLoading={isSubmitting} className="mt-1 flex items-center justify-center gap-2">
                <UserPlus size={15} />
                Create account
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-400">
              Already have an account?{' '}
              <Link to="/login" className="font-medium text-brand hover:underline">
                Sign in
              </Link>
            </p>
          </AuthLayout>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
