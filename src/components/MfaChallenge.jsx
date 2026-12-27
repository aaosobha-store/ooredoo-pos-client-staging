import { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react'; // npm i qrcode.react
import { AlertCircle, CheckCircle2, ShieldCheck, Smartphone, KeyRound, ArrowLeft } from 'lucide-react';
import api from '../api/axios';
import { useLanguage } from '../context/LanguageContext';

const RESEND_COOLDOWN = 60;
// If the server says the whole attempt is dead, we hand control back to the parent.
const DEAD_CODES = ['CHALLENGE_INVALID', 'CHALLENGE_LOCKED', 'WRONG_PURPOSE'];

const errInfo = (e, fallback) => ({
  message: e?.response?.data?.message || fallback,
  code: e?.response?.data?.code || e?.response?.data?.error?.code || null,
});

/**
 * SMS code -> Google Authenticator code (enrolling the authenticator first if needed).
 *
 * Props
 *  - challengeToken : returned by /auth/login or /auth/password/change/start
 *  - maskedPhone    : e.g. "+213*******56"
 *  - onVerifyTotp   : async (code) => ({ success, message?, code? })  // parent runs the final call
 *  - onCancel       : (message?) => void                               // back to the first screen
 */
export default function MfaChallenge({
  challengeToken, maskedPhone, onVerifyTotp, onCancel,
  needSms = true, needTotp = true,
  initialStage = 'sms', initialTotpSetup = null,
  onSmsOnlyDone,
}) {
  const { t } = useLanguage();

  const [stage, setStage] = useState(initialStage); // 'sms' | 'totp' | 'totp_enroll'
  const [totpSetup, setTotpSetup] = useState(initialTotpSetup);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(needSms ? RESEND_COOLDOWN : 0);
  const inputRef = useRef(null);

  // Resend countdown (the first SMS was sent by the server right after the password step)
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  useEffect(() => { inputRef.current?.focus(); }, [stage]);

  const handleFailure = (e, fallback) => {
    const { message, code: errCode } = errInfo(e, fallback);
    if (DEAD_CODES.includes(errCode)) { onCancel(message); return; }
    setError(message);
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (code.length !== 6 || busy) return;
    setError(''); setInfo(''); setBusy(true);

    try {
      if (stage === 'sms') {
        const res = await api.post('/auth/mfa/sms/verify', { challengeToken, code });
        const data = res.data.data;

        // SMS was the last required factor: hand over to the parent (login / password change)
        if (data.stage === 'done' || data.stage === 'ready') {
          const finished = await onSmsOnlyDone(data);
          if (finished && !finished.success) {
            if (DEAD_CODES.includes(finished.code)) { onCancel(finished.message); return; }
            setError(finished.message);
            setCode('');
          }
          return;
        }

        setStage(data.stage);
        setTotpSetup(data.totpSetup || null);
        setCode('');
      } else {
        const result = await onVerifyTotp(code);
        if (!result.success) {
          if (DEAD_CODES.includes(result.code)) { onCancel(result.message); return; }
          setError(result.message);
          setCode('');
        }
        // on success the parent navigates away / shows its own confirmation
      }
    } catch (e) {
      handleFailure(e, t('mfa.verify_failed'));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (cooldown > 0 || busy) return;
    setError(''); setInfo(''); setBusy(true);
    try {
      await api.post('/auth/mfa/sms/resend', { challengeToken });
      setInfo(t('mfa.code_sent'));
      setCooldown(RESEND_COOLDOWN);
    } catch (e) {
      handleFailure(e, t('mfa.verify_failed'));
    } finally {
      setBusy(false);
    }
  };

  // Only show the steps this user actually has switched on
  const steps = [
    { key: 'password', label: t('mfa.step_password'), done: true },
    ...(needSms  ? [{ key: 'sms', label: t('mfa.step_sms'), done: stage !== 'sms' }] : []),
    ...(needTotp ? [{ key: 'app', label: t('mfa.step_app'), done: false }] : []),
  ];
  const activeKey = stage === 'sms' ? 'sms' : 'app';

  return (
    <div className="space-y-6 text-start">
      {/* Progress: password ✓ → SMS → authenticator */}
      <ol className="flex items-center gap-2 text-xs font-semibold">
        {steps.map((s, i) => (
          <li key={s.key} className="flex flex-1 items-center gap-2">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                s.done
                  ? 'border-green-600 bg-green-600 text-white'
                  : s.key === activeKey
                    ? 'border-red-600 text-red-600'
                    : 'border-gray-300 text-gray-400'
              }`}
            >
              {s.done ? <CheckCircle2 size={14} /> : i + 1}
            </span>
            <span className={s.key === activeKey ? 'text-gray-900' : 'text-gray-500'}>{s.label}</span>
            {i < steps.length - 1 && <span className="h-px flex-1 bg-gray-200" />}
          </li>
        ))}
      </ol>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-600">
          <AlertCircle size={18} className="shrink-0" />
          <p>{error}</p>
        </div>
      )}
      {info && !error && (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          <CheckCircle2 size={18} className="shrink-0" />
          <p>{info}</p>
        </div>
      )}

      {/* Stage copy */}
      {stage === 'sms' && (
        <div className="flex items-start gap-3">
          <Smartphone className="mt-0.5 shrink-0 text-red-600" size={22} />
          <div>
            <h3 className="font-bold text-gray-900">{t('mfa.sms_title')}</h3>
            <p className="text-sm text-gray-600">
              {t('mfa.sms_desc')} <bdi dir="ltr" className="font-semibold text-gray-900">{maskedPhone}</bdi>
            </p>
          </div>
        </div>
      )}

      {stage === 'totp' && (
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 shrink-0 text-red-600" size={22} />
          <div>
            <h3 className="font-bold text-gray-900">{t('mfa.totp_title')}</h3>
            <p className="text-sm text-gray-600">{t('mfa.totp_desc')}</p>
          </div>
        </div>
      )}

      {stage === 'totp_enroll' && totpSetup && (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <KeyRound className="mt-0.5 shrink-0 text-red-600" size={22} />
            <div>
              <h3 className="font-bold text-gray-900">{t('mfa.enroll_title')}</h3>
              <p className="text-sm text-gray-600">{t('mfa.enroll_desc')}</p>
            </div>
          </div>
          <div className="flex justify-center rounded-xl border border-gray-200 bg-white p-4">
            <QRCodeSVG value={totpSetup.otpauthUrl} size={176} />
          </div>
          <div className="text-center text-xs text-gray-500">
            <p>{t('mfa.enroll_manual')}</p>
            <bdi dir="ltr" className="mt-1 block select-all break-all font-mono text-sm font-semibold tracking-wider text-gray-900">
              {totpSetup.secret.match(/.{1,4}/g)?.join(' ')}
            </bdi>
          </div>
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <input
          ref={inputRef}
          dir="ltr"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder={t('mfa.code_placeholder')}
          aria-label={t('mfa.code_placeholder')}
          className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-center text-2xl font-bold tracking-[0.5em] text-gray-900 placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder-gray-400 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
        />

        <button
          type="submit"
          disabled={busy || code.length !== 6}
          className="flex w-full justify-center rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 disabled:opacity-50"
        >
          {t('mfa.verify')}
        </button>
      </form>

      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={() => onCancel()}
          className="flex items-center gap-1.5 font-semibold text-gray-600 transition-colors hover:text-gray-900"
        >
          <ArrowLeft size={16} className="rtl:rotate-180" /> {t('mfa.back')}
        </button>

        {stage === 'sms' && (
          <button
            type="button"
            onClick={resend}
            disabled={cooldown > 0 || busy}
            className="font-semibold text-red-600 transition-colors hover:text-red-700 disabled:text-gray-400"
          >
            {cooldown > 0 ? (
              <>{t('mfa.resend_in')} <bdi dir="ltr">{cooldown}s</bdi></>
            ) : (
              t('mfa.resend')
            )}
          </button>
        )}
      </div>
    </div>
  );
}