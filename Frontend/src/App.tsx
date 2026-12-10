import { useEffect, useState, type ReactNode } from 'react'
import {
  BarChart3, ChevronLeft, Copy, Download, Eye, Heart, History, Home,
  Lightbulb, Megaphone, Settings, Share2, ShoppingCart, Sparkles, WandSparkles,
  Bell, Check, Search,
} from 'lucide-react'
import campaignLogo from './assets/campaignai-logo.png'
import { api, assetUrl, type AuthUser, type CompanyProduct } from './api'
import { LoginPage, SignupPage } from './AuthPages'
import { OptionPicker } from './components/ui/option-picker'
import { commonCountries } from './lib/form-options'
import CompanyProfilePage from './CompanyProfile'
import ProductManagementPage from './ProductManagement'
import CampaignManagementPage from './CampaignManagement'
import './App.css'

type Page =
  | 'home' | 'business' | 'product' | 'settings' | 'loading' | 'results'
  | 'framework' | 'posters' | 'report'
  | 'dashboard' | 'campaignCreate' | 'strategy' | 'studio' | 'review' | 'history'
  | 'profile' | 'brandKit' | 'appSettings' | 'login' | 'signup' | 'productManagement' | 'campaignManagement'
  | 'company'

const navItems: { id: Page; label: string; icon: ReactNode }[] = [
  { id: 'dashboard', label: 'Home', icon: <Home /> },
  { id: 'company', label: 'Company Profile', icon: <ShoppingCart /> },
  { id: 'productManagement', label: 'Product Management', icon: <ShoppingCart /> },
  { id: 'campaignManagement', label: 'Campaign Management', icon: <Megaphone /> },
  { id: 'brandKit', label: 'Brand Kit', icon: <Sparkles /> },
  { id: 'history', label: 'Campaign History', icon: <History /> },
  { id: 'appSettings', label: 'Settings', icon: <Settings /> },
]

function Sidebar({ page, setPage, user, logout }: {
  page: Page
  setPage: (page: Page) => void
  user: AuthUser | null
  logout: () => void
}) {
  return (
    <aside className="sidebar">
      <button className="brand" onClick={() => setPage('dashboard')} aria-label="CampaignAI home">
        <span className="brand-mark">A</span><span>CampaignAI</span>
      </button>
      <nav>
        {navItems.map((item) => {
          const active = item.id === 'campaignManagement'
            ? ['campaignManagement', 'campaignCreate', 'business', 'product', 'settings', 'loading'].includes(page)
            : item.id === 'brandKit'
              ? ['results', 'framework', 'posters', 'strategy', 'studio', 'review', 'report'].includes(page)
              : item.id === 'dashboard'
                ? page === 'dashboard' || page === 'home'
                : item.id === 'company'
                  ? page === 'company'
                : page === item.id
          return (
            <button key={item.id} className={`nav-item ${active ? 'active' : ''}`} onClick={() => setPage(item.id)}>
              {item.icon}<span>{item.label}</span>
            </button>
          )
        })}
      </nav>
      <button className="sidebar-user" onClick={() => setPage('profile')}>
        <span className="avatar">{user ? user.full_name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase() : 'JD'}</span>
        <span>{user?.full_name || 'Account'}</span>
      </button>
      {user && <button className="sidebar-logout" onClick={logout}>Log out</button>}
    </aside>
  )
}

function TopTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return <header className="page-title"><h1>{title}</h1><p>{subtitle}</p></header>
}

function HomePage({ setPage }: { setPage: (page: Page) => void }) {
  const features = [
    [<Eye />, 'Complete Campaign', 'Strategy & Copy'],
    [<ShoppingCart />, 'Running on', 'Multiple Visuals'],
    [<BarChart3 />, 'Brand Consistency', 'Validation'],
    [<Share2 />, 'Download Ready', 'Package'],
  ]
  return (
    <main className="home-page">
      <div className="hero-copy">
        <h1>CampaignAI</h1>
        <h2>Turn Your Product Into a<br />Complete Marketing Campaign</h2>
        <p>AI-powered. Brand-conscious. Multi-platform.</p>
        <button className="primary" onClick={() => setPage('campaignManagement')}>Create Your Campaign <ChevronLeft className="reverse" /></button>
      </div>
      <div className="hero-art" aria-label="Marketing campaign illustration">
        <div className="cloud cloud-one" /><div className="cloud cloud-two" />
        <div className="laptop"><div className="laptop-screen"><div className="screen-bars"><i /><i /><i /></div><div className="screen-photo"><span /></div></div></div>
        <div className="megaphone">◢</div><div className="social-pill instagram">◎</div><div className="social-pill facebook">f</div>
        <div className="chart-card"><span /><span /><span /></div>
      </div>
      <section className="what-get">
        <h3>What You Get?</h3>
        <div className="feature-grid">
          {features.map(([icon, title, text]) => (
            <div className="feature" key={String(title)}>
              <span className="feature-icon">{icon}</span><strong>{title}</strong><small>{text}</small>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}

function Stepper({ step }: { step: number }) {
  return (
    <div className="stepper">
      {[['Business Info', 1], ['Product Details', 2], ['Campaign Settings', 3]].map(([label, number]) => (
        <div className={`step ${Number(number) <= step ? 'active' : ''}`} key={String(label)}>
          <span>{number}</span><b>{label}</b>
        </div>
      ))}
    </div>
  )
}

function FormField({ label, placeholder, required, textarea, select }: {
  label: string; placeholder?: string; required?: boolean; textarea?: boolean; select?: boolean
}) {
  return (
    <label className="field">
      <span>{label}{required && <b> *</b>}</span>
      {textarea ? <textarea defaultValue={placeholder} rows={3} />
        : select ? <select defaultValue={placeholder}><option>{placeholder}</option><option>Skincare</option><option>Beauty</option></select>
        : <input defaultValue={placeholder} />}
    </label>
  )
}

function BusinessPage({ setPage }: { setPage: (page: Page) => void }) {
  return (
    <main className="form-page">
      <TopTitle title="Create Your Campaign" subtitle="Fill in the details below to generate your marketing campaign" />
      <Stepper step={1} />
      <section className="form-card"><div className="form-section"><h3>Business Information</h3><div className="form-grid">
        <div>
          <FormField label="Company Name" placeholder="Glow Cosmetics" required />
          <FormField label="Brand Name" placeholder="Glow" required />
          <FormField label="Industry" placeholder="Skincare" required select />
          <FormField label="Business Description" placeholder="Premium skincare brand for healthy, radiant skin." textarea />
        </div>
        <div className="brand-upload"><span>Brand Logo</span><div className="logo-preview">Glow<small>COSMETICS</small></div><button className="secondary">Upload Logo</button></div>
      </div></div></section>
      <div className="form-actions"><button className="ghost" disabled><ChevronLeft /> Back</button><button className="primary" onClick={() => setPage('product')}>Next: Product Details <ChevronLeft className="reverse" /></button></div>
    </main>
  )
}

function ProductPage({ setPage }: { setPage: (page: Page) => void }) {
  return (
    <main className="form-page">
      <TopTitle title="Create Your Campaign" subtitle="Add your product information" /><Stepper step={2} />
      <section className="form-card"><div className="form-section"><h3>Product Information</h3><div className="form-grid product-grid">
        <div><span className="field-label">Product Image *</span><div className="product-upload">
          <div className="bottle"><span className="bottle-cap" /><span className="bottle-body">Glow</span></div>
          <div className="product-sparkles"><i /><i /><i /></div><button className="secondary">Change Image</button>
        </div></div>
        <div>
          <FormField label="Product Name" placeholder="Vitamin C Serum" required />
          <FormField label="Category" placeholder="Skincare" />
          <FormField label="Size" placeholder="Skincare" select />
          <FormField label="Description" placeholder={'Brightening facial serum with Vitamin C.\n\nKey Benefits\n• Hydrates skin\n• Reduces dark spots\n• Boosts natural glow'} textarea />
        </div>
      </div></div></section>
      <div className="form-actions"><button className="ghost" onClick={() => setPage('business')}><ChevronLeft /> Back</button><button className="primary" onClick={() => setPage('settings')}>Next: Campaign Settings <ChevronLeft className="reverse" /></button></div>
    </main>
  )
}

function SettingsPage({ setPage }: { setPage: (page: Page) => void }) {
  const settings = [['Campaign Objective','Product Awareness'],['Target Audience','Women aged 20–35'],['Target Location','Pakistan'],['Platform','Instagram  •  Facebook']]
  const fields = [['Tone & Style','Premium & Emotional'],['Visual Style','Minimal Luxury'],['Colors','Custom'],['Framework','AIDA']]
  return (
    <main className="form-page">
      <TopTitle title="Create Your Campaign" subtitle="Configure your campaign preferences" /><Stepper step={3} />
      <section className="form-card settings-card">
        <div className="settings-section">{settings.map(([label,value]) => <FormField key={label} label={label} placeholder={value} select />)}</div>
        <div className="settings-section">{fields.map(([label,value]) => <FormField key={label} label={label} placeholder={value} select />)}</div>
      </section>
      <div className="form-actions"><button className="ghost" onClick={() => setPage('product')}><ChevronLeft /> Back</button><button className="primary" onClick={() => setPage('loading')}>Generate Campaign <ChevronLeft className="reverse" /></button></div>
    </main>
  )
}

function LoadingPage({ setPage }: { setPage: (page: Page) => void }) {
  useEffect(() => { const timer = window.setTimeout(() => setPage('results'), 3500); return () => window.clearTimeout(timer) }, [setPage])
  return (
    <main className="loading-page">
      <div className="ai-illustration"><div className="ai-head"><span /><i /><b>•••</b></div><div className="ai-laptop"><WandSparkles /></div>
        {[0,1,2,3,4,5].map(item => <span className={`float-card float-${item}`} key={item}>▧</span>)}</div>
      <h2>Creating your campaign...</h2><p>This may take a few moments. Please don’t close the window.</p>
      <ul><li><span>✓</span> Finding creative direction</li><li><span>✓</span> Generating campaign content</li><li><span>✓</span> Creating stunning visuals</li><li><span>✓</span> Checking brand consistency</li></ul>
    </main>
  )
}

function ProductPoster({ featured = false }: { featured?: boolean }) {
  return (
    <article className={`poster ${featured ? 'featured' : ''}`}>
      <div className="poster-pattern" /><h3>Your Skin<br />Deserves a<br />Natural Glow</h3>
      {featured && <span className="poster-badge">20%<small>Off</small></span>}
      <div className="mini-bottle"><span /><b>Glow</b><small>SKIN SERUM</small></div>
      <div className="poster-flowers">✿ ❀ ✿</div><button>Discover Now</button>
    </article>
  )
}

function ResultsPage({ setPage }: { setPage: (page: Page) => void }) {
  const [tab,setTab] = useState('Overview')
  return (
    <main className="results-page">
      <div className="success-banner"><span>✓</span><b>Your campaign has been generated successfully!</b></div>
      <div className="download-row"><button className="secondary compact" onClick={() => setPage('review')}><Download /> Download Package</button></div>
      <div className="result-tabs">{['Overview','Strategy','AIDA Content','Copy','Visuals','Report'].map(item => <button className={tab === item ? 'active':''} onClick={() => item === 'Report' ? setPage('report') : setTab(item)} key={item}>{item}</button>)}</div>
      <section className="result-content"><div className="campaign-card">
        {tab === 'Visuals' ? <div className="campaign-placeholder"><Sparkles /><b>Campaign visuals</b></div> : <><div className="campaign-copy"><h3>Campaign Strategy</h3><h2>Glow Beyond Ordinary</h2><p>A premium skincare campaign to highlight natural radiance.</p><label>Target Audience</label><b>Women aged 20–35</b><label>Key Message</label><p>Discover a new way to care for your skin.</p></div><ProductPoster featured /></>}
      </div><div className="side-card"><h3>Campaign Summary</h3><p><b>Brand:</b> Glow Cosmetics</p><p><b>Product:</b> Vitamin C Serum</p><p><b>Objective:</b> Brand awareness</p><button className="primary" onClick={() => setPage('framework')}>View AIDA Framework <ChevronLeft className="reverse" /></button></div></section>
      <div className="page-footer-actions"><button className="ghost" onClick={() => setPage('settings')}><ChevronLeft /> Back</button><button className="primary" onClick={() => setPage('framework')}>Continue to AIDA <ChevronLeft className="reverse" /></button></div>
    </main>
  )
}

function FrameworkPage({ setPage }: { setPage: (page: Page) => void }) {
  const items = [
    ['Attention','Eye','Your Skin<br />Deserves a<br />Natural Glow'],['Interest','Lightbulb','Discover the<br />benefits of Glow<br />Vitamin C Serum'],
    ['Desire','Heart','Enjoy radiant,<br />healthy-looking skin'],['Action','ShoppingCart','Shop Now<br />and glow today'],
  ]
  return (
    <main className="framework-page">
      <div className="framework-header"><h2><Megaphone /> AIDA Marketing Framework</h2><button className="secondary compact"><Copy /> Copy</button></div>
      <section className="aida-grid">{items.map(([title,icon,copy]) => <article className="aida-card" key={title}>
        <span className={`aida-icon ${title.toLowerCase()}`}>{icon === 'Eye' ? <Eye /> : icon === 'Lightbulb' ? <Lightbulb /> : icon === 'Heart' ? <Heart /> : <ShoppingCart />}</span><h3>{title}</h3><p dangerouslySetInnerHTML={{__html:copy}} />
      </article>)}</section>
      <h3 className="variations-title">Targeted Variations</h3><ul className="variations"><li><span>✓</span> Your Skin Deserves a Natural Glow</li><li><span>✓</span> Glow Naturally with Vitamin C</li><li><span>✓</span> Experience the Glow</li></ul>
      <div className="page-footer-actions"><button className="ghost" onClick={() => setPage('results')}><ChevronLeft /> Back</button><button className="primary" onClick={() => setPage('studio')}>Continue to Creative Studio <ChevronLeft className="reverse" /></button></div>
    </main>
  )
}

function PostersPage({ setPage }: { setPage: (page: Page) => void }) {
  const [platform,setPlatform] = useState('All')
  return (
    <main className="posters-page">
      <div className="posters-toolbar"><div className="platform-tabs">{['All','Instagram','Facebook','Others'].map(item => <button className={platform === item?'active':''} onClick={() => setPlatform(item)} key={item}>{item}</button>)}</div><button className="primary compact"><Download /> Download All</button></div>
      <section className="poster-grid">{['Square','Portrait','Story','Banner'].map((size,index) => <div className={`poster-wrap ${size.toLowerCase()}`} key={size}><span className="size-label">{size}</span><ProductPoster featured={index === 2} /></div>)}</section>
      <div className="page-footer-actions"><button className="ghost" onClick={() => setPage('framework')}><ChevronLeft /> Back</button><button className="primary" onClick={() => setPage('report')}>Brand Consistency Report <ChevronLeft className="reverse" /></button></div>
    </main>
  )
}

function ReportPage({ setPage }: { setPage: (page: Page) => void }) {
  const scores = [['Brand Colors','95%'],['Tone & Style','90%'],['Visual Alignment','93%'],['Logo Presence','100%'],['Message Consistency','90%']]
  return (
    <main className="report-page">
      <AppHeader title="Brand Consistency Report" />
      <div className="report-content">
      <section className="score-card"><div className="ring-score"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="48" /><circle className="progress" cx="60" cy="60" r="48" /></svg><div><strong>92%</strong><span>Overall Score</span></div></div></section>
      <section className="score-details">{scores.map(([label,score]) => <div className="score-row" key={label}><span className="check">✓</span><b>{label}</b><strong>{score}</strong></div>)}
        <div className="suggestion"><Lightbulb /><div><b>Suggestions</b><p>Consider using more lifestyle imagery for better engagement.</p></div></div>
      </section>
      </div>
      <div className="report-actions">
        <button className="ghost" onClick={() => setPage('review')}><ChevronLeft /> Back</button>
        <button className="primary" onClick={() => setPage('dashboard')}>Finish <ChevronLeft className="reverse" /></button>
      </div>
    </main>
  )
}

function AppHeader({ title }: { title?: string }) {
  return (
    <header className="app-header">
      {title && <h1>{title}</h1>}
      <div className="header-actions">
        {!title && <label className="search-box"><Search /><input placeholder="Search campaigns..." /></label>}
        <button className="icon-button" aria-label="Notifications"><Bell /></button>
        <span className="header-avatar">JD</span>
      </div>
    </header>
  )
}

function ProfilePage({ user, refreshUser }: { user: AuthUser | null; refreshUser: () => Promise<void> }) {
  const [notifications,setNotifications] = useState(true)
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    email: user?.email || '',
    phone_number: user?.phone_number || '',
    country: user?.country || '',
    bio: user?.bio || '',
    company_name: user?.company_name || '',
    job_title: user?.job_title || '',
    website: user?.website || '',
  })
  const [message,setMessage] = useState('')

  useEffect(() => {
    if (user) setForm({
      full_name: user.full_name || '',
      email: user.email || '',
      phone_number: user.phone_number || '',
      country: user.country || '',
      bio: user.bio || '',
      company_name: user.company_name || '',
      job_title: user.job_title || '',
      website: user.website || '',
    })
  }, [user])

  async function saveProfile() {
    try {
      await api.updateProfile(form)
      if (user && form.email !== user.email) await api.changeEmail(form.email)
      setMessage('Profile updated successfully')
      await refreshUser()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not update profile')
    }
  }

  async function uploadAvatar(file: File) {
    try {
      await api.uploadAvatar(file)
      await refreshUser()
      setMessage('Profile picture updated')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not upload picture')
    }
  }

  async function removeAvatar() {
    try {
      await api.removeAvatar()
      await refreshUser()
      setMessage('Profile picture removed')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not remove picture')
    }
  }
  return (
    <main className="profile-page">
      <AppHeader />
      <div className="profile-heading">
        <div><h2>Profile Settings</h2><p>Manage your account information and preferences</p></div>
      </div>
      <section className="profile-grid">
        <article className="profile-photo-card">
          {user?.profile_picture
            ? <img className="profile-photo-avatar" src={`http://localhost:8000${user.profile_picture}`} alt={user.full_name} />
            : <span className="profile-photo-avatar">{user?.full_name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase() || 'JD'}<i>•</i></span>}
          <b>{user?.full_name || 'Your Name'}</b><small>{user?.email}</small>
          <label className="secondary avatar-upload">Change Photo<input type="file" accept="image/jpeg,image/png,image/gif" onChange={e => e.target.files?.[0] && uploadAvatar(e.target.files[0])} /></label>
          {user?.profile_picture && <button className="ghost" onClick={removeAvatar}>Remove Photo</button>}
        </article>
        <article className="personal-card">
          <h3><span className="section-icon"><Settings /></span>Personal Information</h3>
          <label className="field"><span>Full Name</span><input value={form.full_name} onChange={e => setForm({...form, full_name: e.target.value})} /></label>
          <label className="field"><span>Email Address</span><input type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} /></label>
          <label className="field"><span>Phone Number</span><input value={form.phone_number} onChange={e => setForm({...form, phone_number: e.target.value})} /></label>
          <label className="field"><span>Country</span><OptionPicker options={commonCountries} value={form.country} onChange={value => setForm({...form, country: String(value)})} allowCustom placeholder="Choose or enter a country" ariaLabel="Country" /></label>
          <label className="field"><span>Bio (Optional)</span><textarea rows={3} maxLength={500} value={form.bio} onChange={e => setForm({...form, bio: e.target.value})} /></label>
          <span className="character-count">{form.bio.length} / 500</span>
        </article>
      </section>
      <section className="preferences-card">
        <h3><span className="section-icon"><Settings /></span>Business Information</h3>
        <div className="profile-business-grid">
          <label className="field"><span>Company Name</span><input value={form.company_name} onChange={e => setForm({...form, company_name: e.target.value})} /></label>
          <label className="field"><span>Job Title</span><input value={form.job_title} onChange={e => setForm({...form, job_title: e.target.value})} /></label>
          <label className="field"><span>Website</span><input type="url" value={form.website} onChange={e => setForm({...form, website: e.target.value})} /></label>
        </div>
      </section>
      <section className="preferences-card">
        <h3><span className="section-icon"><Settings /></span>Preferences</h3>
        <div className="preference-row"><div><span className="pref-symbol">🌐</span><b>Preferred Language</b></div><select defaultValue="English"><option>English</option><option>Urdu</option></select></div>
        <div className="preference-row"><div><span className="pref-symbol">▣</span><b>Default Campaign Type</b></div><select defaultValue="Social Media Ads"><option>Social Media Ads</option><option>Product Launch</option></select></div>
        <div className="preference-row"><div><span className="pref-symbol">♟</span><b>Notifications</b><small>Get notified about updates and tips</small></div><button className={`toggle ${notifications?'on':''}`} onClick={() => setNotifications(!notifications)}><span /></button></div>
      </section>
      <section className="account-card">
        <h3><span className="section-icon"><BarChart3 /></span>Account Statistics</h3>
        <div className="account-stats">
          <div><span className="account-icon campaigns">▶</span><strong>24</strong><small>Campaigns Created</small></div>
          <div><span className="account-icon reach">♥</span><strong>12K</strong><small>Total Reach</small></div>
          <div><span className="account-icon success">★</span><strong>98%</strong><small>Success Rate</small></div>
          <div><span className="account-icon plan">♛</span><strong>Pro Plan</strong><small>Active</small></div>
        </div>
      </section>
      {message && <div className="profile-message">{message}</div>}
      <div className="profile-actions"><button className="ghost" onClick={() => setForm({
        full_name: user?.full_name || '', email: user?.email || '', phone_number: user?.phone_number || '',
        country: user?.country || '', bio: user?.bio || '', company_name: user?.company_name || '',
        job_title: user?.job_title || '', website: user?.website || '',
      })}>Reset Changes</button><button className="primary" onClick={saveProfile}><Check /> Save Changes</button></div>
    </main>
  )
}

function BrandKitPage() {
  const [activeKit,setActiveKit] = useState('Default Brand')
  const kits = [
    ['Default Brand','A','active'],
    ['Modern Brand','M',''],
    ['Creative Brand','◢',''],
    ['Ecommerce Brand','♙',''],
  ]
  return (
    <main className="brandkit-page">
      <AppHeader />
      <header className="brandkit-heading"><div><h2>Brand Kit</h2><p>Create and manage your brand identity</p></div><button className="primary compact">＋ New Brand Kit</button></header>
      <section className="kits-section">
        <div className="kits-title"><h3><span>▦</span> Your Brand Kits</h3><button>Manage &gt;</button></div>
        <div className="kit-grid">{kits.map(([name,mark,status]) => <article className={`kit-card ${activeKit === name?'selected':''}`} key={name} onClick={() => setActiveKit(name)}>
          {status && activeKit === name && <span className="kit-check"><Check /></span>}
          {name === 'Default Brand'
            ? <img className="kit-mark-logo" src={campaignLogo} alt="CampaignAI" />
            : <b className="kit-mark">{mark}</b>}
          <strong>{name}</strong><button className={activeKit === name?'applied':''}>{activeKit === name?'Active':'Apply'}</button>
          {activeKit === name && <i>⋮</i>}
        </article>)}</div>
      </section>
      <section className="customization-section">
        <div className="customization-panel">
          <h3><span>▦</span> Brand Customization</h3>
          <div className="brand-fields">
            <div><label>Logo</label><div className="kit-logo"><img src={campaignLogo} alt="CampaignAI" /><small>Change Logo</small></div></div>
            <div><label>Primary Color</label><div className="color-field"><span /><b>#6C3BF</b></div></div>
            <div><label>Secondary Color</label><select defaultValue="Popins"><option>Popins</option></select></div>
            <div><label>Fonts</label><select defaultValue="#A3BBFA"><option>#A3BBFA</option></select></div>
            <div><label>Brand Style</label><select defaultValue="Modern"><option>Modern</option></select></div>
          </div>
        </div>
        <div className="brand-preview">
          <h3>Preview</h3>
          <div className="brand-preview-card"><img className="preview-logo" src={campaignLogo} alt="CampaignAI" /><small>Create. Launch. Grow.</small><button>Get Started</button></div>
          <button className="secondary compact"><Download /> Save Brand Kit</button>
        </div>
      </section>
    </main>
  )
}

function AppSettingsPage({ logout, deleteAccount }: { logout: () => void; deleteAccount: () => void }) {
  const [tab,setTab] = useState('General')
  const [autoSave,setAutoSave] = useState(true)
  const [theme,setTheme] = useState('Light')
  const [color,setColor] = useState('#6252db')
  const tabs = ['General','Privacy & Security','Notifications','Billing']
  return (
    <main className="appsettings-page">
      <AppHeader />
      <header className="appsettings-heading"><h2>Settings</h2><p>Customize your app experience and preferences</p></header>
      <div className="settings-tabs">{tabs.map(item => <button className={tab===item?'active':''} onClick={() => setTab(item)} key={item}>
        {item === 'General'?<Settings />:item === 'Privacy & Security'?<Eye />:item === 'Notifications'?<Bell />:<BarChart3 />}{item}
      </button>)}</div>
      {tab === 'General' ? (
        <section className="appsettings-grid">
          <article className="general-settings"><h3><span>✎</span> General Settings</h3>
            <div className="setting-line"><b><Home /> Default Dashboard</b><select defaultValue="Home"><option>Home</option><option>Campaign History</option></select></div>
            <div className="setting-line"><b><Sparkles /> Auto-Save Projects</b><button className={`toggle small ${autoSave?'on':''}`} onClick={() => setAutoSave(!autoSave)}><span /></button></div>
            <small className="setting-help">Automatically save your work</small>
            <div className="setting-line"><b><History /> Data Retention</b><select defaultValue="Keep for 30 days"><option>Keep for 30 days</option><option>Keep for 90 days</option></select></div>
            <div className="setting-line"><b><Settings /> Time Zone</b><select defaultValue="GMT+5:00 Pakistan Time"><option>GMT+5:00 Pakistan Time</option></select></div>
          </article>
          <article className="appearance-settings"><h3><span>♟</span> Appearance</h3>
            <b>Theme Mode</b>
            <div className="theme-options">{['Light','Dark','Auto'].map(option => <button className={theme===option?'active':''} onClick={() => setTheme(option)} key={option}>{option}</button>)}</div>
            <b>Accent Color</b>
            <div className="accent-options">{['#6252db','#2677ef','#ed719a','#27bfa5','#efa54c'].map(option => <button className={color===option?'active':''} style={{background:option}} onClick={() => setColor(option)} key={option} />)}</div>
            <div className="auto-save-note">✦ <span>Your settings are automatically saved.</span></div>
          </article>
        </section>
      ) : tab === 'Privacy & Security' ? (
        <section className="settings-placeholder security-settings">
          <h3>Password & Account Security</h3>
          <label className="field"><span>Current Password</span><input type="password" id="current-password" /></label>
          <label className="field"><span>New Password</span><input type="password" id="new-password" /></label>
          <label className="field"><span>Confirm New Password</span><input type="password" id="confirm-password" /></label>
          <div className="security-actions">
            <button className="primary" onClick={async () => {
              const current = (document.getElementById('current-password') as HTMLInputElement).value
              const next = (document.getElementById('new-password') as HTMLInputElement).value
              const confirm = (document.getElementById('confirm-password') as HTMLInputElement).value
              try { await api.changePassword(current, next, confirm); alert('Password changed successfully') }
              catch (err) { alert(err instanceof Error ? err.message : 'Could not change password') }
            }}>Change Password</button>
            <button className="secondary" onClick={logout}>Logout</button>
            <button className="danger-button" onClick={deleteAccount}>Delete Account</button>
          </div>
        </section>
      ) : (
        <section className="settings-placeholder"><h3>{tab}</h3><p>Your {tab.toLowerCase()} preferences will appear here.</p></section>
      )}
      <div className="appsettings-actions"><button className="ghost">Reset to Default</button><button className="primary"><Download /> Save Settings</button></div>
    </main>
  )
}

function DashboardPage({ setPage }: { setPage: (page: Page) => void }) {
  return (
    <main className="dashboard-page">
      <AppHeader />
      <section className="dashboard-hero">
        <div>
          <h2>Welcome to CampaignAI</h2>
          <p>Create, organize, and prepare on-brand campaigns using your company profile and product catalog.</p>
          <button className="primary" onClick={() => setPage('campaignManagement')}>Open Campaign Management <ChevronLeft className="reverse" /></button>
        </div>
        <div className="dashboard-hero-art"><div className="hero-laptop"><Megaphone /><span /></div><div className="hero-social">◎</div></div>
      </section>
      <section className="dashboard-grid">
        <div className="quick-stats"><h3>Campaign data</h3><p>Campaigns, product links, generation history, and exports are saved to your account database.</p><button className="secondary" onClick={() => setPage('campaignManagement')}>View saved campaigns <ChevronLeft className="reverse" /></button></div>
        <div className="recent-campaigns"><h3>Build a campaign</h3><p>Select one product for a focused campaign or multiple products for a coordinated collection.</p><button className="primary" onClick={() => setPage('campaignManagement')}>Create or manage campaigns <ChevronLeft className="reverse" /></button></div>
      </section>
    </main>
  )
}

function CampaignCreatePage({ setPage, selectedProduct }: {
  setPage: (page: Page) => void
  selectedProduct: CompanyProduct | null
}) {
  return (
    <main className="campaign-create-page">
      <AppHeader title="Create Your Campaign" />
      <div className="create-subtitle">Tell us about your business and product to get started</div>
      <div className="create-stepper">
        <div className="create-step active"><span>1</span><div><b>Business & Product</b><small>Basic information & product</small></div></div>
        <ChevronLeft className="step-arrow" />
        <div className="create-step"><span>2</span><div><b>Campaign Preferences</b><small>Your goals</small></div></div>
        <ChevronLeft className="step-arrow" />
        <div className="create-step"><span>3</span><div><b>Review & Generate</b><small>Confirm details</small></div></div>
      </div>
      <section className="create-columns">
        <div className="create-panel">
          <h3>Business Information</h3>
          <FormField label="Company Name *" placeholder="Glow Cosmetics" />
          <FormField label="Brand Name *" placeholder="Glow" />
          <FormField label="Industry" placeholder="Skincare" select />
          <FormField label="Business Description" placeholder="Premium skincare brand for healthy, radiant skin." textarea />
        </div>
        <div className="create-panel">
          <h3>Product Information</h3>
          <div className="create-product-preview">{selectedProduct?.main_image ? <img className="campaign-selected-product-image" src={assetUrl(selectedProduct.main_image)} alt={selectedProduct.product_name} /> : <div className="create-bottle"><span /><b>GLOW</b></div>}{selectedProduct && <small>Selected from your product catalog</small>}</div>
          <FormField label="Product Name *" placeholder={selectedProduct?.product_name || 'Vitamin C Serum'} />
          <FormField label="Product Description" placeholder={selectedProduct?.description || selectedProduct?.short_description || 'Brightening facial serum with Vitamin C.'} textarea />
        </div>
        <div className="create-panel">
          <h3>Campaign Configuration</h3>
          <FormField label="Campaign Objective *" placeholder="Product Awareness" select />
          <FormField label="Target Audience *" placeholder="Women aged 20–35" select />
          <FormField label="Platform *" placeholder="Instagram    Facebook" select />
          <FormField label="Tone & Style" placeholder="Premium & Emotional" select />
          <div className="brand-colors"><label>Brand Colors</label><div><span /><span /><span /><span /></div></div>
        </div>
      </section>
      <div className="create-next"><button className="primary" onClick={() => setPage('strategy')}>Next Step <ChevronLeft className="reverse" /></button></div>
    </main>
  )
}

function StrategyPage({ setPage }: { setPage: (page: Page) => void }) {
  return (
    <main className="strategy-page">
      <AppHeader title="Campaign Strategy" />
      <div className="generated-success"><span><Check /></span><div><b>Strategy Generated Successfully!</b><small>Here’s your campaign strategy and creative direction.</small></div><button className="secondary compact"><Sparkles /> Regenerate</button></div>
      <section className="strategy-columns">
        <div className="strategy-panel"><h3>Campaign Strategy</h3><h2>Glow Beyond Ordinary</h2><p>A premium skincare campaign to highlight natural beauty and healthy skin.</p>
          <dl><div><dt>Objective</dt><dd>Product Awareness</dd></div><div><dt>Target Audience</dt><dd>Women aged 20–35</dd></div><div><dt>Positioning</dt><dd>Premium skincare solution</dd></div><div><dt>Marketing Framework</dt><dd>AIDA</dd></div></dl>
        </div>
        <div className="strategy-panel"><h3>Creative Direction</h3><div className="creative-preview"><div className="serum-bottle"><span /><b>GLOW</b></div></div>
          <div className="direction-list">
            <div><span className="direction-dot purple" /><div><b>Visual Style</b><small>Minimal Luxury</small></div></div>
            <div><span className="direction-dot pink" /><div><b>Color Palette</b><small>Pink & White</small></div></div>
            <div><span className="direction-dot green" /><div><b>Mood</b><small>Elegant & Fresh</small></div></div>
            <div><span className="direction-dot orange" /><div><b>Typography</b><small>Modern Sans-serif</small></div></div>
            <div><span className="direction-dot blue" /><div><b>Composition</b><small>Product-Focused</small></div></div>
          </div>
        </div>
      </section>
      <div className="strategy-actions"><button className="ghost" onClick={() => setPage('campaignCreate')}><ChevronLeft /> Back</button><button className="primary" onClick={() => setPage('studio')}>Continue to Copywriting <ChevronLeft className="reverse" /></button></div>
    </main>
  )
}

function CreativeStudioPage({ setPage }: { setPage: (page: Page) => void }) {
  const [tab,setTab] = useState('Generated Postions')
  const cards = ['Your Skin<br />Deserves a<br />Natural Glow','Glow Beyond<br />Ordinary','Radiant Skin,<br />Every Day','Beauty<br />in Every Drop']
  return (
    <main className="studio-page">
      <AppHeader />
      <div className="studio-tabs">{['Generated Postions','Edit Design','Download Assets'].map(item => <button className={tab === item?'active':''} onClick={() => setTab(item)} key={item}>{item}</button>)}
        <button className="primary compact studio-download"><Download /> Generate More Variations <ChevronLeft className="reverse" /></button>
      </div>
      <section className="studio-grid">{cards.map((copy,index) => <article className={`studio-card studio-card-${index}`} key={copy}>
        <div className="studio-pattern" /><h3 dangerouslySetInnerHTML={{__html:copy}} />
        {index === 1 && <span className="studio-off">20%<small>Off</small></span>}
        <div className="studio-bottle"><span /><b>Glow</b><small>SKIN SERUM</small></div><button>Discover Now</button>
      </article>)}</section>
      <div className="strategy-actions"><button className="ghost" onClick={() => setPage('framework')}><ChevronLeft /> Back</button><button className="primary" onClick={() => setPage('review')}>Review Campaign <ChevronLeft className="reverse" /></button></div>
    </main>
  )
}

function ReviewPage({ setPage }: { setPage: (page: Page) => void }) {
  return (
    <main className="review-page">
      <AppHeader />
      <div className="review-success">
        <span><Check /></span><b>Your campaign is ready!</b><small>All visuals and copy have been created for complete campaign package.</small>
        <details className="download-menu">
          <summary className="primary compact"><Download /> Download</summary>
          <div className="download-options">
            <button onClick={() => setPage('history')}>Campaign Package</button>
            <button onClick={() => setPage('report')}>Consistency Report</button>
          </div>
        </details>
      </div>
      <section className="review-columns">
        <div className="review-panel">
          <h3>Campaign Details</h3>
          <table><tbody>
            <tr><td>Campaign Name</td><td>Glow Beyond Ordinary</td></tr>
            <tr><td>Target Audience</td><td>Women aged 20–35</td></tr>
            <tr><td>Marketing Platform</td><td>Instagram, Facebook</td></tr>
            <tr><td>Marketing Framework</td><td>AIDA</td></tr>
          </tbody></table>
          <h3>Key Copy & Hashtags</h3>
          <ul><li>Beauty reveals radiant skin naturally.</li><li>Glow Beyond Ordinary</li><li>#GlowBeauty #HealthyGlow #NaturalRadiance</li></ul>
        </div>
        <div className="review-preview"><div className="review-flowers">✿ ❀ ✿</div><h3>Glow Beyond<br />Ordinary</h3><div className="review-bottle"><span /><b>Glow</b><small>SKIN SERUM</small></div><button>Shop Now</button></div>
      </section>
      <div className="strategy-actions"><button className="ghost" onClick={() => setPage('studio')}><ChevronLeft /> Back</button><button className="primary" onClick={() => setPage('report')}>View Brand Consistency Report <ChevronLeft className="reverse" /></button></div>
    </main>
  )
}

function HistoryPage() {
  return <CampaignManagementPage selectedProduct={null} onConsumeProduct={() => {}} initialView="history" />
}

export default function App() {
  const [page,setPage] = useState<Page>('dashboard')
  const [user,setUser] = useState<AuthUser | null>(null)
  const [authLoading,setAuthLoading] = useState(true)
  const [campaignProduct,setCampaignProduct] = useState<CompanyProduct | null>(null)
  useEffect(() => {
    api.me()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false))
  }, [])
  useEffect(() => {
    if (user && (page === 'login' || page === 'signup')) setPage('dashboard')
  }, [user, page])
  useEffect(() => { window.scrollTo(0,0) }, [page])

  async function refreshUser() {
    const profile = await api.profile()
    setUser(profile)
  }

  async function logout() {
    try { await api.logout() } catch { /* clear local state even if the server session is unavailable */ }
    setCampaignProduct(null)
    setUser(null)
    setPage('login')
  }

  async function deleteAccount() {
    const password = window.prompt('Enter your password to permanently delete your account:')
    if (!password) return
    if (!window.confirm('This will permanently delete your CampaignAI account. Continue?')) return
    try {
      await api.deleteAccount(password)
      setUser(null)
      setPage('signup')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Could not delete account')
    }
  }

  function authenticated(userResult: AuthUser) {
    setCampaignProduct(null)
    setUser(userResult)
    setPage('dashboard')
  }

  if (authLoading) return <main className="auth-page"><div className="auth-loading">Loading CampaignAI...</div></main>
  if (!user && page !== 'signup') {
    return <LoginPage onAuthenticated={authenticated} onNavigate={setPage} />
  }
  if (!user && page === 'signup') {
    return <SignupPage onAuthenticated={authenticated} onNavigate={setPage} />
  }

  const content = {
    login:<LoginPage onAuthenticated={authenticated} onNavigate={setPage} />,
    signup:<SignupPage onAuthenticated={authenticated} onNavigate={setPage} />,
    home:<HomePage setPage={setPage} />,business:<BusinessPage setPage={setPage} />,product:<ProductPage setPage={setPage} />,
    settings:<SettingsPage setPage={setPage} />,loading:<LoadingPage setPage={setPage} />,results:<ResultsPage setPage={setPage} />,
    framework:<FrameworkPage setPage={setPage} />,posters:<PostersPage setPage={setPage} />,report:<ReportPage setPage={setPage} />,
    dashboard:<DashboardPage setPage={setPage} />,
    campaignManagement:<CampaignManagementPage selectedProduct={campaignProduct} onConsumeProduct={() => setCampaignProduct(null)} />,
    campaignCreate:<CampaignCreatePage setPage={setPage} selectedProduct={campaignProduct} />,
    strategy:<StrategyPage setPage={setPage} />,
    studio:<CreativeStudioPage setPage={setPage} />,
    review:<ReviewPage setPage={setPage} />,
    history:<HistoryPage />,
    profile:<ProfilePage user={user} refreshUser={refreshUser} />,
    company:<CompanyProfilePage />,
    productManagement:<ProductManagementPage
      onOpenCompanyProfile={() => setPage('company')}
      onAddToCampaign={product => { setCampaignProduct(product); setPage('campaignManagement') }}
    />,
    brandKit:<BrandKitPage />,
    appSettings:<AppSettingsPage logout={logout} deleteAccount={deleteAccount} />,
  }[page]
  return <div className="app-shell"><Sidebar page={page} setPage={setPage} user={user} logout={logout} /><div className="main-shell">{content}</div></div>
}
