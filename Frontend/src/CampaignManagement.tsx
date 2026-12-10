import { useEffect, useState } from 'react'
import { Archive, ArrowDownToLine, ArrowLeft, ArrowRight, BarChart3, CalendarDays, CheckCircle2, Clock3, Copy, Grid2X2, List, Megaphone, Plus, Search, Trash2 } from 'lucide-react'
import CampaignWizard from './CampaignWizard'
import CampaignWorkspace from './CampaignWorkspace'
import { api, assetUrl, type Campaign, type CampaignStatus, type CampaignStatistics, type CompanyProduct } from './api'
import './CampaignManagement.css'

type Props = {
  selectedProduct: CompanyProduct | null
  onConsumeProduct: () => void
  initialView?: 'dashboard' | 'history'
}

type ViewMode = 'grid' | 'list'

const statusOptions: Array<{ value: CampaignStatus | ''; label: string }> = [
  { value: '', label: 'All statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'ready', label: 'Ready' },
  { value: 'queued', label: 'Queued' },
  { value: 'generating', label: 'Generating' },
  { value: 'completed', label: 'Completed' },
  { value: 'partially_completed', label: 'Partially completed' },
  { value: 'failed', label: 'Failed' },
  { value: 'archived', label: 'Archived' },
]

function statusLabel(status: string) {
  return status.replaceAll('_', ' ')
}

function dateLabel(value: string) {
  return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function CampaignDashboard({ onCreate, onOpen, onEdit, onRefresh, initialHistory = false }: {
  onCreate: () => void
  onOpen: (campaign: Campaign) => void
  onEdit: (campaign: Campaign) => void
  onRefresh: () => void
  initialHistory?: boolean
}) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [stats, setStats] = useState<CampaignStatistics | null>(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<CampaignStatus | ''>(initialHistory ? '' : '')
  const [type, setType] = useState<Campaign['campaign_type'] | ''>('')
  const [sort, setSort] = useState('updated_desc')
  const [offset, setOffset] = useState(0)
  const [total, setTotal] = useState(0)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [includeArchived, setIncludeArchived] = useState(initialHistory)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const pageSize = 12

  useEffect(() => {
    let active = true
    Promise.all([
      api.listCampaigns({
        q: query,
        campaign_status: status || undefined,
        campaign_type: type || undefined,
        sort,
        offset,
        limit: pageSize,
        include_archived: includeArchived,
      }),
      api.campaignStatistics(),
    ]).then(([result, currentStats]) => {
      if (!active) return
      setCampaigns(result.items)
      setTotal(result.total)
      setStats(currentStats)
      setError('')
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load campaigns')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [query, status, type, sort, offset, includeArchived, onRefresh])

  async function duplicate(campaign: Campaign) {
    setBusyId(campaign.id)
    setError('')
    try {
      await api.duplicateCampaign(campaign.id)
      onRefresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not duplicate campaign')
    } finally {
      setBusyId(null)
    }
  }

  async function archive(campaign: Campaign) {
    setBusyId(campaign.id)
    setError('')
    try {
      await api.archiveCampaign(campaign.id)
      onRefresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not archive campaign')
    } finally {
      setBusyId(null)
    }
  }

  async function remove(campaign: Campaign) {
    if (!window.confirm(`Move “${campaign.campaign_name}” to deleted campaigns?`)) return
    setBusyId(campaign.id)
    setError('')
    try {
      await api.deleteCampaign(campaign.id)
      onRefresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete campaign')
    } finally {
      setBusyId(null)
    }
  }

  function productNames(campaign: Campaign) {
    return campaign.products.map(link => String(link.product_snapshot.name || 'Deleted product')).join(', ') || 'No products selected'
  }

  const statCards = stats ? [
    { label: 'Total Campaigns', value: stats.total_campaigns, icon: <Megaphone />, tone: 'violet' },
    { label: 'Active Campaigns', value: stats.active_campaigns, icon: <CheckCircle2 />, tone: 'green' },
    { label: 'Draft Campaigns', value: stats.draft_campaigns, icon: <Clock3 />, tone: 'amber' },
    { label: 'Completed', value: stats.completed_campaigns, icon: <CheckCircle2 />, tone: 'blue' },
    { label: 'In Generation', value: stats.campaigns_in_generation, icon: <BarChart3 />, tone: 'purple' },
    { label: 'Failed', value: stats.failed_campaigns, icon: <Archive />, tone: 'red' },
    { label: 'Generated Assets', value: stats.total_generated_assets, icon: <ArrowDownToLine />, tone: 'cyan' },
  ] : []

  return (
    <main className="campaign-module">
      <header className="campaign-dashboard-heading">
        <div>
          <div className="campaign-eyebrow"><Megaphone size={15} /> Campaign workspace</div>
          <h1>{initialHistory ? 'Campaign History' : 'Campaign Management'}</h1>
          <p>Create, organize, manage, and generate intelligent marketing campaigns using your products and brand identity.</p>
        </div>
        <button className="campaign-button primary" onClick={onCreate}><Plus size={17} /> Create New Campaign</button>
      </header>

      <section className="campaign-stat-grid" aria-label="Campaign statistics">
        {statCards.map(item => <article className="campaign-stat-card" key={item.label}>
          <span className={`campaign-stat-icon ${item.tone}`}>{item.icon}</span>
          <div><strong>{item.value.toLocaleString()}</strong><span>{item.label}</span></div>
        </article>)}
      </section>

      <section className="campaign-panel campaign-list-panel">
        <header className="campaign-list-heading">
          <div><h2>{initialHistory ? 'All campaign activity' : 'Recent campaigns'}</h2><p>{total} saved campaign{total === 1 ? '' : 's'} · Select a campaign to open its workspace.</p></div>
          <div className="campaign-view-toggle" aria-label="Campaign display mode">
            <button type="button" className={viewMode === 'grid' ? 'active' : ''} aria-label="Grid view" onClick={() => setViewMode('grid')}><Grid2X2 size={17} /></button>
            <button type="button" className={viewMode === 'list' ? 'active' : ''} aria-label="List view" onClick={() => setViewMode('list')}><List size={17} /></button>
          </div>
        </header>
        <div className="campaign-filters">
          <label className="campaign-search"><Search size={17} /><input value={query} onChange={event => { setOffset(0); setQuery(event.target.value) }} placeholder="Search campaigns..." /></label>
          <select aria-label="Filter by campaign status" value={status} onChange={event => { setOffset(0); setStatus(event.target.value as CampaignStatus | '') }}>
            {statusOptions.map(item => <option value={item.value} key={item.value}>{item.label}</option>)}
          </select>
          <select aria-label="Filter by campaign type" value={type} onChange={event => { setOffset(0); setType(event.target.value as Campaign['campaign_type'] | '') }}>
            <option value="">All campaign types</option><option value="single_product">Single product</option><option value="multi_product">Multi-product</option>
          </select>
          <select aria-label="Sort campaigns" value={sort} onChange={event => setSort(event.target.value)}>
            <option value="updated_desc">Recently updated</option><option value="created_desc">Newest</option>
            <option value="created_asc">Oldest</option><option value="name_asc">Name A–Z</option><option value="name_desc">Name Z–A</option>
          </select>
          <label className="campaign-archived-filter"><input type="checkbox" checked={includeArchived} onChange={event => setIncludeArchived(event.target.checked)} /> Include archived</label>
        </div>
        {error && <div className="campaign-alert error">{error}<button onClick={() => setError('')}>×</button></div>}
        {loading ? <div className="campaign-loading">Loading campaigns…</div>
          : campaigns.length === 0
            ? <div className="campaign-empty-state"><Megaphone /><h3>{query || status || type ? 'No matching campaigns' : 'No campaigns yet'}</h3><p>{query || status || type ? 'Change or clear your filters and try again.' : 'Create a campaign to start saving product-linked campaign plans.'}</p>{!query && !status && !type && <button className="campaign-button primary" onClick={onCreate}><Plus size={16} /> Create your first campaign</button>}</div>
            : <div className={`campaign-card-grid ${viewMode}`}>
              {campaigns.map(campaign => {
                const firstProduct = campaign.products[0]?.product_snapshot
                const thumbnail = firstProduct?.main_image || (Array.isArray(firstProduct?.images) ? firstProduct.images[0] : null)
                return <article className="campaign-record-card" key={campaign.id}>
                  <button className="campaign-record-open" type="button" onClick={() => onOpen(campaign)} aria-label={`Open ${campaign.campaign_name}`}>
                    <span className="campaign-record-thumbnail">
                      {typeof thumbnail === 'string' ? <img src={assetUrl(thumbnail)} alt="" /> : <Megaphone />}
                      <span className={`campaign-status-badge ${campaign.campaign_status}`}>{statusLabel(campaign.campaign_status)}</span>
                    </span>
                    <span className="campaign-record-main">
                      <strong>{campaign.campaign_name}</strong>
                      <span>{String(campaign.company_snapshot.company_name || 'Company unavailable')} · {campaign.campaign_type === 'single_product' ? 'Single product' : 'Multi-product'}</span>
                      <small>{productNames(campaign)}</small>
                      <span className="campaign-record-meta"><span><CalendarDays size={13} /> {dateLabel(campaign.created_at)}</span><span>{campaign.generated_asset_count} assets</span></span>
                    </span>
                  </button>
                  <div className="campaign-record-footer">
                    <span>{campaign.campaign_objective || 'Objective not set'}</span>
                    <div className="campaign-record-actions">
                      <button title="Edit campaign" aria-label="Edit campaign" onClick={() => onEdit(campaign)}><span>Edit</span></button>
                      <button title="Duplicate campaign" aria-label="Duplicate campaign" disabled={busyId === campaign.id} onClick={() => duplicate(campaign)}><Copy size={15} /></button>
                      <button title="Archive campaign" aria-label="Archive campaign" disabled={busyId === campaign.id} onClick={() => archive(campaign)}><Archive size={15} /></button>
                      <button title="Delete campaign" aria-label="Delete campaign" disabled={busyId === campaign.id} onClick={() => remove(campaign)}><Trash2 size={15} /></button>
                    </div>
                  </div>
                </article>
              })}
            </div>}
        {total > pageSize && (
          <footer className="campaign-pagination">
            <span>Showing {offset + 1}–{Math.min(offset + pageSize, total)} of {total}</span>
            <div><button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}><ArrowLeft size={15} /> Previous</button><button disabled={offset + pageSize >= total} onClick={() => setOffset(offset + pageSize)}>Next <ArrowRight size={15} /></button></div>
          </footer>
        )}
      </section>
    </main>
  )
}

export default function CampaignManagement({ selectedProduct, onConsumeProduct, initialView = 'dashboard' }: Props) {
  const [view, setView] = useState<'dashboard' | 'wizard' | 'workspace'>(selectedProduct ? 'wizard' : 'dashboard')
  const [campaignType, setCampaignType] = useState<Campaign['campaign_type']>('single_product')
  const [activeCampaign, setActiveCampaign] = useState<Campaign | null>(null)
  const [editingCampaign, setEditingCampaign] = useState<Campaign | null>(null)
  const [refreshCount, setRefreshCount] = useState(0)
  const [showTypeSelection, setShowTypeSelection] = useState(false)

  function startCreate(type: Campaign['campaign_type']) {
    setCampaignType(type)
    setEditingCampaign(null)
    setShowTypeSelection(false)
    setView('wizard')
  }

  function editCampaign(campaign: Campaign) {
    setEditingCampaign(campaign)
    setCampaignType(campaign.campaign_type)
    setView('wizard')
  }

  function savedCampaign(campaign: Campaign) {
    setActiveCampaign(campaign)
    setEditingCampaign(null)
    onConsumeProduct()
    setRefreshCount(count => count + 1)
    setView('workspace')
  }

  return (
    <>
      {view === 'dashboard' && <CampaignDashboard
        key={refreshCount}
        onCreate={() => setShowTypeSelection(true)}
        onOpen={campaign => { setActiveCampaign(campaign); setView('workspace') }}
        onEdit={editCampaign}
        onRefresh={() => setRefreshCount(count => count + 1)}
        initialHistory={initialView === 'history'}
      />}
      {view === 'wizard' && <CampaignWizard
        campaignType={campaignType}
        selectedProduct={selectedProduct}
        existingCampaign={editingCampaign}
        onCancel={() => { onConsumeProduct(); setView('dashboard') }}
        onSaved={savedCampaign}
      />}
      {view === 'workspace' && activeCampaign && <CampaignWorkspace
        initialCampaign={activeCampaign}
        onBack={() => { setActiveCampaign(null); setView('dashboard'); setRefreshCount(count => count + 1) }}
        onEdit={editCampaign}
        onChanged={() => setRefreshCount(count => count + 1)}
      />}
      {showTypeSelection && (
        <div className="campaign-modal-backdrop" role="presentation" onClick={() => setShowTypeSelection(false)}>
          <section className="campaign-type-modal" role="dialog" aria-modal="true" aria-labelledby="campaign-type-title" onClick={event => event.stopPropagation()}>
            <button className="campaign-modal-close" aria-label="Close" onClick={() => setShowTypeSelection(false)}>×</button>
            <span className="campaign-modal-icon"><Megaphone /></span>
            <h2 id="campaign-type-title">Choose a campaign workflow</h2>
            <p>Start with one product or coordinate a collection of products.</p>
            <div className="campaign-type-options">
              <button onClick={() => startCreate('single_product')}><span>01</span><strong>Single Product Campaign</strong><small>Build a campaign around one product in your catalog.</small><ArrowRight /></button>
              <button onClick={() => startCreate('multi_product')}><span>02</span><strong>Multi-Product Campaign</strong><small>Coordinate multiple related products with one strategy.</small><ArrowRight /></button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
