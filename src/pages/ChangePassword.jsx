import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Eye, EyeOff, AlertCircle, CheckCircle2, KeyRound } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import MfaChallenge from '../components/MfaChallenge';

const MIN_LENGTH = 8;

function PasswordField({ id, label, value, onChange, autoComplete }) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-gray-700">{label}</label>
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
          <Lock className="h-5 w-5 text-gray-400" />
        </div>
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          className="block w-full rounded-lg border border-gray-300 py-3 ps-10 pe-11 text-gray-900 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500 sm:text-sm"
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          className="absolute end-3 top-1/2 -translate-y-1/2 text-gray-400 transition-colors hover:text-gray-700"
        >
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
    </div>
  );
}

export default function ChangePassword() {
  const { logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [challenge, setChallenge] = useState(null); // { challengeToken, maskedPhone }
  const [done, setDone] = useState(false);

  // After success every session is revoked server-side: show the message, then go to login.
  useEffect(() => {
    if (!done) return undefined;
    const id = setTimeout(async () => {
      await logout();
      navigate('/login', { replace: true });
    }, 2500);
    return () => clearTimeout(id);
  }, [done, logout, navigate]);

  // Step 1: current + new password -> server checks the current one and sends the SMS
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (newPassword.length < MIN_LENGTH) { setError(t('account.password_too_short')); return; }
    if (newPassword !== confirmPassword) { setError(t('account.passwords_mismatch')); return; }

    setIsSubmitting(true);
    try {
      const res = await api.post('/auth/password/change/start', { currentPassword, newPassword });
      const data = res.data.data;
      // data.done: no extra factor is switched on for this user, the password is already changed
      if (data.done) setDone(true); else setChallenge(data);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    } catch (err) {
      setError(err.response?.data?.message || t('account.change_failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 4 (after the SMS code): authenticator code. Only now does the server change the password.
  const handleVerifyTotp = async (code) => {
    try {
      await api.post('/auth/password/change/confirm', {
        challengeToken: challenge.challengeToken,
        code,
      });
      setDone(true);
      return { success: true };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.message || t('account.change_failed'),
        code: err.response?.data?.code || err.response?.data?.error?.code || null,
      };
    }
  };

  const handleCancelMfa = (message) => {
    setChallenge(null);
    setError(message || '');
  };

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="rounded-2xl border border-gray-100 bg-white p-8 shadow-xl text-start">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-600">
            <KeyRound size={20} />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-gray-900">{t('account.change_password')}</h1>
            <p className="text-sm text-gray-600">{t('account.change_password_desc')}</p>
          </div>
        </div>

        {done ? (
          <div role="status" className="flex items-start gap-3 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
            <p className="font-medium">{t('account.password_changed')}</p>
          </div>
        ) : challenge ? (
          <MfaChallenge
            challengeToken={challenge.challengeToken}
            maskedPhone={challenge.maskedPhone}
            needSms={challenge.needSms}
            needTotp={challenge.needTotp}
            initialStage={challenge.stage}
            initialTotpSetup={challenge.totpSetup}
            onSmsOnlyDone={() => handleVerifyTotp(undefined)}
            onVerifyTotp={handleVerifyTotp}
            onCancel={handleCancelMfa}
          />
        ) : (
          <form className="space-y-5" onSubmit={handleSubmit}>
            {error && (
              <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-600">
                <AlertCircle size={18} className="shrink-0" />
                <p>{error}</p>
              </div>
            )}

            <PasswordField id="current-password" label={t('account.current_password')}
              value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" />
            <PasswordField id="new-password" label={t('account.new_password')}
              value={newPassword} onChange={setNewPassword} autoComplete="new-password" />
            <PasswordField id="confirm-password" label={t('account.confirm_password')}
              value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" />

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full justify-center rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50"
            >
              {t('account.continue')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}