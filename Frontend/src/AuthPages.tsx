import { useState, type FormEvent } from 'react'
import { api, type AuthUser } from './api'

type AuthProps = {
  onAuthenticated: (user: AuthUser) => void
  onNavigate: (page: 'login' | 'signup') => void
}

export function LoginPage({ onAuthenticated, onNavigate }: AuthProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const result = await api.login(email, password, remember)
      onAuthenticated(result.user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-brand"><span>A</span> CampaignAI</div>
        <h1>Welcome back</h1><p>Sign in to continue to CampaignAI</p>
        {error && <div className="auth-error">{error}</div>}
        <label>Email address<input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" /></label>
        <label>Password<div className="password-field"><input type={showPassword ? 'text' : 'password'} required value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></div></label>
        <div className="auth-options"><label><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Remember me</label><button type="button" onClick={() => forgotPassword(email, setError)}>Forgot password?</button></div>
        <button className="primary auth-submit" disabled={loading}>{loading ? 'Signing in...' : 'Sign In'}</button>
        <div className="auth-switch">New to CampaignAI? <button type="button" onClick={() => onNavigate('signup')}>Create account</button></div>
      </form>
    </main>
  )
}

async function forgotPassword(email: string, setError: (value: string) => void) {
  if (!email) {
    setError('Enter your email address first')
    return
  }
  try {
    await api.forgotPassword(email)
    setError('If the account exists, password reset instructions have been sent')
  } catch (err) {
    setError(err instanceof Error ? err.message : 'Could not request a reset')
  }
}

export function SignupPage({ onAuthenticated, onNavigate }: AuthProps) {
  const [form, setForm] = useState({ full_name: '', email: '', password: '', confirm_password: '', company_name: '', accept_terms: false })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function update(field: keyof typeof form, value: string | boolean) {
    setForm(current => ({ ...current, [field]: value }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (form.password !== form.confirm_password) {
      setError('Passwords do not match')
      return
    }
    setLoading(true)
    try {
      await api.signup(form)
      const login = await api.login(form.email, form.password, false)
      onAuthenticated(login.user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  const strength = form.password.length >= 12 ? 'Strong' : form.password.length >= 8 ? 'Good' : form.password ? 'Weak' : ''

  return (
    <main className="auth-page">
      <form className="auth-card signup-card" onSubmit={submit}>
        <div className="auth-brand"><span>A</span> CampaignAI</div>
        <h1>Create your account</h1><p>Start building better campaigns</p>
        {error && <div className="auth-error">{error}</div>}
        <div className="auth-grid">
          <label>Full name<input required minLength={2} maxLength={100} value={form.full_name} onChange={e => update('full_name', e.target.value)} /></label>
          <label>Email address<input type="email" required value={form.email} onChange={e => update('email', e.target.value)} /></label>
          <label>Password<div className="password-field"><input type={showPassword ? 'text' : 'password'} required minLength={8} value={form.password} onChange={e => update('password', e.target.value)} /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></div>{strength && <small className={`strength ${strength.toLowerCase()}`}>Password strength: {strength}</small>}</label>
          <label>Confirm password<div className="password-field"><input type={showPassword ? 'text' : 'password'} required value={form.confirm_password} onChange={e => update('confirm_password', e.target.value)} /></div></label>
          <label className="auth-span">Company / Business Name (optional)<input value={form.company_name} onChange={e => update('company_name', e.target.value)} /></label>
        </div>
        <label className="terms"><input type="checkbox" required checked={form.accept_terms} onChange={e => update('accept_terms', e.target.checked)} /> I accept the Terms and Conditions</label>
        <button className="primary auth-submit" disabled={loading}>{loading ? 'Creating account...' : 'Create Account'}</button>
        <div className="auth-switch">Already have an account? <button type="button" onClick={() => onNavigate('login')}>Sign in</button></div>
      </form>
    </main>
  )
}
