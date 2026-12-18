import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API_BASE_URL } from '../config/api';
const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
export function Google({ onToken }) {
  const ref = useRef(),
    cb = useRef(onToken);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    cb.current = onToken;
  }, [onToken]);
  useEffect(() => {
    if (!clientId) return;
    function render() {
      if (!ref.current) return;
      const google = window.google.accounts.id;
      google.initialize({
        client_id: clientId,
        callback: ({ credential }) => cb.current(credential),
      });
      google.renderButton(ref.current, { theme: 'outline', size: 'large' });
    }
    if (window.google?.accounts) return render();
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = render;
    script.onerror = () => setFailed(true);
    document.head.append(script);
    return () => script.remove();
  }, []);
  return clientId ? (
    <div ref={ref}>{failed ? 'Google unavailable. Use your password.' : ''}</div>
  ) : null;
}
async function request(role, path, body, token) {
  const res = await fetch(API_BASE_URL + '/api/' + role + 's/' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.message || 'Please try again.');
  return data;
}
export function LinkGoogle({ role }) {
  const [message, set] = useState('');
  return clientId ? (
    <section className="google-link">
      Link your matching Google account
      <Google
        onToken={async (credential) => {
          try {
            set(
              (
                await request(
                  role,
                  'link-google',
                  { credential },
                  localStorage.getItem(role + 'Token'),
                )
              ).message,
            );
          } catch (e) {
            set(e.message);
          }
        }}
      />
      <p role="status">{message}</p>
    </section>
  ) : null;
}
export default function Access({ role }) {
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('reset'));
  const [mode, setMode] = useState(token ? 'reset' : 'login'),
    [busy, setBusy] = useState(false),
    [message, set] = useState(''),
    [show, toggle] = useState(false);
  const signup = mode === 'signup',
    reset = mode === 'reset',
    login = mode === 'login';
  const titles = {
    login: 'Sign in',
    signup: 'Create account',
    forgot: 'Send reset link',
    reset: 'Reset password',
  };
  async function submit(body, path = mode) {
    setBusy(true);
    set('');
    try {
      if ((signup || reset) && body.password !== body.confirm)
        throw Error('Passwords do not match. Re-enter both passwords.');
      delete body.confirm;
      const data = await request(role, path, reset ? { newPassword: body.password, token } : body);
      if (data.token) {
        localStorage.setItem(role + 'Token', data.token);
        localStorage.setItem(role === 'user' ? 'userInfo' : 'rider', JSON.stringify(data[role]));
        navigate('/' + role + '/dashboard', { replace: true });
      } else {
        set(data.message);
        if (reset) {
          history.replaceState(null, '', location.pathname);
          setMode('login');
        }
      }
    } catch (e) {
      set(
        e instanceof TypeError
          ? 'Unable to reach the service. Check your connection and retry.'
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  function field(name, label, type = 'text', props = {}) {
    return (
      <label>
        {label}
        <input name={name} type={type} required {...props} />
      </label>
    );
  }
  return (
    <main className="access">
      <Link to="/">← EcoSaathi</Link>
      <form
        key={mode}
        onSubmit={(e) => {
          e.preventDefault();
          submit(Object.fromEntries(new FormData(e.currentTarget)));
        }}
      >
        <small>{role === 'user' ? 'CUSTOMER' : 'RIDER'} ACCOUNT</small>
        <h1>{titles[mode]}</h1>
        {signup && field('name', 'Full name', 'text', { pattern: '.*\\S.*' })}
        {!reset &&
          field('email', 'Email address', 'email', {
            pattern: '[^@\\s]+@[^@\\s]+\\.[a-zA-Z]{2,}',
            autoComplete: 'email',
          })}
        {signup &&
          field('phone', 'Mobile number', 'tel', {
            pattern: '[0-9]{10}',
            inputMode: 'numeric',
            title: 'Enter exactly 10 digits',
            placeholder: '10 digits',
          })}
        {signup && role === 'rider' && (
          <>
            <label>
              Vehicle type
              <select name="vehicleType">
                {['cargo_bike', 'e_rickshaw', 'pickup_van', 'mini_truck'].map((v) => (
                  <option key={v} value={v}>
                    {v.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </label>
            {field('vehicleNumber', 'Registration number')}
            {field('licenseNumber', 'Licence number')}
          </>
        )}
        {mode !== 'forgot' && (
          <>
            {field('password', reset ? 'New password' : 'Password', show ? 'text' : 'password', {
              autoComplete: login ? 'current-password' : 'new-password',
              ...(!login && { pattern: '(?=.*[A-Za-z])(?=.*[0-9]).{8,}' }),
            })}
            {!login && (
              <>
                <p>At least 8 characters, including a letter and a number.</p>
                {field('confirm', 'Confirm password', show ? 'text' : 'password')}
              </>
            )}
            <button type="button" onClick={() => toggle(!show)}>
              {show ? 'Hide' : 'Show'} password
            </button>
          </>
        )}
        {message && <p role="alert">{message}</p>}
        <button className="go" disabled={busy}>
          {busy ? 'Please wait…' : titles[mode]}
        </button>
        {login && (
          <>
            <Google onToken={(credential) => submit({ credential }, 'google')} />
            <button
              type="button"
              onClick={() => {
                set('');
                setMode('forgot');
              }}
            >
              Forgot password?
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => {
            set('');
            toggle(false);
            setMode(login ? 'signup' : 'login');
          }}
        >
          {login ? 'Create an account' : 'Back to sign in'}
        </button>
      </form>
    </main>
  );
}
