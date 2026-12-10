import { useCallback, useEffect, useState } from 'react'
import { ArrowDownToLine, ArrowLeft, Archive, Clock3, Copy, Download, FileText, Image, RefreshCw, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import {
  api,
  assetUrl,
  type Campaign,
  type CampaignAsset,
  type CampaignDownload,
  type CampaignHistoryEntry,
  type CampaignJob,
  type CampaignVersion,
} from './api'
import { CustomChoiceField, OptionPicker } from './components/ui/option-picker'
import { campaignObjectives, campaignTypes, themeOptions } from './lib/form-options'

const tabs = [
  'Overview', 'Selected Products', 'Campaign Configuration', 'AI Strategy',
  'Generated Content', 'Generated Visuals', 'Generation History', 'Versions', 'Downloads',
] as const
type WorkspaceTab = typeof tabs[number]

type Props = {
  initialCampaign: Campaign
  onBack: () => void
  onEdit: (campaign: Campaign) => void
  onChanged: () => void
}

function textValue(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function campaignStatusLabel(status: string) {
  return status.replaceAll('_', ' ')
}

export default function CampaignWorkspace({ initialCampaign, onBack, onEdit, onChanged }: Props) {
  const [campaign, setCampaign] = useState(initialCampaign)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('Overview')
  const [assets, setAssets] = useState<CampaignAsset[]>([])
  const [jobs, setJobs] = useState<CampaignJob[]>([])
  const [history, setHistory] = useState<CampaignHistoryEntry[]>([])
  const [versions, setVersions] = useState<CampaignVersion[]>([])
  const [downloads, setDownloads] = useState<CampaignDownload[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editName, setEditName] = useState(initialCampaign.campaign_name)
  const [editDescription, setEditDescription] = useState(initialCampaign.description ?? '')
  const [editObjective, setEditObjective] = useState(initialCampaign.campaign_objective ?? '')
  const [editTheme, setEditTheme] = useState(initialCampaign.campaign_theme ?? '')
  const [editCampaignType, setEditCampaignType] = useState(textValue(initialCampaign.strategy_settings.campaign_type))
  const [editStatus, setEditStatus] = useState(initialCampaign.campaign_status)

  const loadWorkspace = useCallback(async () => {
    try {
      const [current, campaignAssets, campaignJobs, campaignHistory, campaignVersions, campaignDownloads] = await Promise.all([
        api.getCampaign(initialCampaign.id),
        api.getCampaignAssets(initialCampaign.id),
        api.getCampaignJobs(initialCampaign.id),
        api.getCampaignHistory(initialCampaign.id),
        api.getCampaignVersions(initialCampaign.id),
        api.getCampaignDownloads(initialCampaign.id),
      ])
      setCampaign(current)
      setAssets(campaignAssets)
      setJobs(campaignJobs)
      setHistory(campaignHistory)
      setVersions(campaignVersions)
      setDownloads(campaignDownloads)
      setEditName(current.campaign_name)
      setEditDescription(current.description ?? '')
      setEditObjective(current.campaign_objective ?? '')
      setEditTheme(current.campaign_theme ?? '')
      setEditCampaignType(textValue(current.strategy_settings.campaign_type))
      setEditStatus(current.campaign_status)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load campaign workspace')
    } finally {
      setLoading(false)
    }
  }, [initialCampaign.id])

  useEffect(() => {
    let active = true
    Promise.all([
      api.getCampaign(initialCampaign.id),
      api.getCampaignAssets(initialCampaign.id),
      api.getCampaignJobs(initialCampaign.id),
      api.getCampaignHistory(initialCampaign.id),
      api.getCampaignVersions(initialCampaign.id),
      api.getCampaignDownloads(initialCampaign.id),
    ]).then(([current, campaignAssets, campaignJobs, campaignHistory, campaignVersions, campaignDownloads]) => {
      if (!active) return
      setCampaign(current)
      setAssets(campaignAssets)
      setJobs(campaignJobs)
      setHistory(campaignHistory)
      setVersions(campaignVersions)
      setDownloads(campaignDownloads)
      setEditName(current.campaign_name)
      setEditDescription(current.description ?? '')
      setEditObjective(current.campaign_objective ?? '')
      setEditTheme(current.campaign_theme ?? '')
      setEditCampaignType(textValue(current.strategy_settings.campaign_type))
      setEditStatus(current.campaign_status)
      setError('')
    }).catch(cause => {
      if (active) setError(cause instanceof Error ? cause.message : 'Could not load campaign workspace')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [initialCampaign.id])

  useEffect(() => {
    if (!jobs.some(job => ['pending', 'queued', 'processing'].includes(job.job_status))) return
    const timer = window.setInterval(() => { void loadWorkspace() }, 2500)
    return () => window.clearInterval(timer)
  }, [jobs, loadWorkspace])

  async function saveConfiguration() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await api.updateCampaign(campaign.id, {
        campaign_name: editName,
        description: editDescription,
        campaign_objective: editObjective,
        campaign_theme: editTheme,
        campaign_status: editStatus,
        strategy_settings: { ...campaign.strategy_settings, campaign_type: editCampaignType },
      })
      await loadWorkspace()
      onChanged()
      setNotice('Campaign configuration saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save campaign')
    } finally {
      setBusy(false)
    }
  }

  async function startGeneration() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const job = await api.generateCampaign(campaign.id)
      setNotice(`Generation job #${job.id} was submitted. Check its status in Generation History.`)
      await loadWorkspace()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start campaign generation')
    } finally {
      setBusy(false)
    }
  }

  async function duplicateCampaign() {
    setBusy(true)
    try {
      const copy = await api.duplicateCampaign(campaign.id)
      setNotice(`Created draft copy: ${copy.campaign_name}`)
      onChanged()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not duplicate campaign')
    } finally {
      setBusy(false)
    }
  }

  async function archiveCampaign() {
    if (!window.confirm(`Archive “${campaign.campaign_name}”?`)) return
    try {
      await api.archiveCampaign(campaign.id)
      onChanged()
      onBack()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not archive campaign')
    }
  }

  async function deleteCampaign() {
    if (!window.confirm(`Move “${campaign.campaign_name}” to deleted campaigns? Its history and assets are retained.`)) return
    try {
      await api.deleteCampaign(campaign.id)
      onChanged()
      onBack()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete campaign')
    }
  }

  async function exportCampaign() {
    setBusy(true)
    setError('')
    try {
      const download = await api.exportCampaign(campaign.id)
      await loadWorkspace()
      setNotice(`Export ready: ${download.download_name}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not export campaign')
    } finally {
      setBusy(false)
    }
  }

  async function deleteAsset(asset: CampaignAsset) {
    if (!window.confirm(`Delete “${asset.asset_name}”?`)) return
    try {
      await api.deleteCampaignAsset(asset.id)
      await loadWorkspace()
      onChanged()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete asset')
    }
  }

  async function regenerateAsset(asset: CampaignAsset) {
    setBusy(true)
    try {
      const job = await api.regenerateCampaignAsset(asset.id)
      setNotice(`Regeneration job #${job.id} submitted.`)
      await loadWorkspace()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not regenerate asset')
    } finally {
      setBusy(false)
    }
  }

  async function restoreVersion(version: CampaignVersion) {
    if (!window.confirm(`Restore version ${version.version_number}? This creates a new version and keeps generated assets.`)) return
    try {
      await api.restoreCampaignVersion(campaign.id, version.version_number)
      await loadWorkspace()
      onChanged()
      setNotice(`Restored version ${version.version_number}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not restore campaign version')
    }
  }

  if (loading) return <main className="campaign-module"><div className="campaign-loading">Loading campaign workspace…</div></main>
  if (error && !campaign) return <main className="campaign-module"><p className="campaign-error">{error}</p><button className="campaign-button secondary" onClick={onBack}>Back to campaigns</button></main>

  const company = campaign.company_snapshot
  const productLinks = campaign.products
  const textAssets = assets.filter(asset => asset.mime_type?.startsWith('text/') || ['marketing_copy', 'campaign_headline', 'campaign_caption', 'campaign_strategy'].includes(asset.asset_type))
  const imageAssets = assets.filter(asset => asset.mime_type?.startsWith('image/'))

  return (
    <main className="campaign-module">
      <header className="campaign-workspace-heading">
        <div>
          <button className="campaign-back-link" type="button" onClick={onBack}><ArrowLeft size={16} /> All campaigns</button>
          <div className="campaign-workspace-title">
            <div><h1>{campaign.campaign_name}</h1><p>{textValue(company.company_name)} · Campaign #{campaign.id} · Version {campaign.version_number}</p></div>
            <span className={`campaign-status-badge ${campaign.campaign_status}`}>{campaignStatusLabel(campaign.campaign_status)}</span>
          </div>
        </div>
        <div className="campaign-header-actions">
          <button className="campaign-button secondary" onClick={() => onEdit(campaign)}>Edit</button>
          <button className="campaign-button secondary" onClick={duplicateCampaign} disabled={busy}><Copy size={15} /> Duplicate</button>
          <button className="campaign-button secondary" onClick={archiveCampaign}><Archive size={15} /> Archive</button>
          <button className="campaign-button danger" onClick={deleteCampaign}><Trash2 size={15} /> Delete</button>
        </div>
      </header>
      {(error || notice) && <div className={error ? 'campaign-alert error' : 'campaign-alert success'}>{error || notice}<button type="button" onClick={() => { setError(''); setNotice('') }}>×</button></div>}
      <nav className="campaign-workspace-tabs" aria-label="Campaign workspace tabs">
        {tabs.map(tab => <button key={tab} type="button" className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab}</button>)}
      </nav>

      {activeTab === 'Overview' && (
        <section className="campaign-workspace-grid">
          <article className="campaign-panel campaign-overview-main">
            <div className="campaign-panel-title"><div><h2>Campaign overview</h2><p>{campaign.description || 'No description provided.'}</p></div><button className="campaign-button primary" onClick={startGeneration} disabled={busy || ['queued', 'generating'].includes(campaign.campaign_status)}><Sparkles size={16} /> Generate</button></div>
            <div className="campaign-overview-facts">
              <div><span>Type</span><strong>{campaign.campaign_type === 'single_product' ? 'Single product' : 'Multi-product'}</strong></div>
              <div><span>Objective</span><strong>{campaign.campaign_objective || 'Not set'}</strong></div>
              <div><span>Selected products</span><strong>{productLinks.length}</strong></div>
              <div><span>Generated assets</span><strong>{assets.length}</strong></div>
              <div><span>Platforms</span><strong>{campaign.advertising_platforms.join(', ') || 'Not set'}</strong></div>
              <div><span>Dates</span><strong>{campaign.start_date || '—'} to {campaign.end_date || '—'}</strong></div>
              <div><span>Created</span><strong>{new Date(campaign.created_at).toLocaleString()}</strong></div>
              <div><span>Last updated</span><strong>{new Date(campaign.updated_at).toLocaleString()}</strong></div>
            </div>
          </article>
          <article className="campaign-panel campaign-overview-side">
            <h2>Company</h2>
            <strong>{textValue(company.company_name) || 'Company profile deleted'}</strong>
            <span>{textValue(company.brand_name)}</span>
            <small>{textValue(company.primary_industry)} · {textValue(company.business_niche)}</small>
            <hr />
            <h3>Audience</h3>
            <p>{textValue(campaign.target_audience.description) || 'No audience description.'}</p>
            <small>{textValue(campaign.target_audience.geographic_location)}</small>
          </article>
          <article className="campaign-panel campaign-latest-jobs">
            <div className="campaign-panel-title"><div><h2>Latest generation activity</h2><p>Job state is recorded independently from the campaign configuration.</p></div><button className="campaign-text-button" onClick={() => setActiveTab('Generation History')}>View history →</button></div>
            {jobs.slice(0, 3).map(job => <div className="campaign-job-row" key={job.id}><Clock3 size={16} /><div><strong>{job.generation_type.replaceAll('_', ' ')}</strong><span>Job #{job.id} · {new Date(job.created_at).toLocaleString()}</span></div><span className={`campaign-status-badge ${job.job_status}`}>{campaignStatusLabel(job.job_status)}</span></div>)}
            {jobs.length === 0 && <p className="campaign-muted">No generation jobs have been submitted.</p>}
          </article>
        </section>
      )}

      {activeTab === 'Selected Products' && (
        <section className="campaign-panel">
          <div className="campaign-panel-title"><div><h2>Selected products</h2><p>Linked by database ID. Product snapshots preserve the details used for this campaign.</p></div><button className="campaign-button secondary" onClick={() => onEdit(campaign)}>Edit selection</button></div>
          <div className="campaign-linked-products">
            {productLinks.map(link => {
              const product = link.product_snapshot
              const imagePath = textValue(product.main_image) || (Array.isArray(product.images) ? textValue(product.images[0]) : '')
              return <article className="campaign-linked-product" key={link.id}>
                {imagePath ? <img src={assetUrl(imagePath)} alt="" /> : <div className="campaign-product-placeholder"><Image /></div>}
                <div><h3>{textValue(product.name) || 'Deleted product'}</h3><span>{textValue(product.category)} · Product ID {link.product_id ?? 'removed'}</span><p>{textValue(product.description) || 'No snapshot description.'}</p>
                  <small>Price: {product.price == null ? 'Not set' : `${textValue(product.currency)} ${textValue(product.price)}`}</small>
                  {Array.isArray(product.benefits) && <small>Benefits: {product.benefits.map(textValue).filter(Boolean).join(', ') || 'Not recorded'}</small>}
                </div>
                {link.is_featured && <span className="campaign-featured-label">Featured</span>}
              </article>
            })}
            {productLinks.length === 0 && <div className="campaign-empty-state"><h3>No product links</h3><p>This draft can be edited to select company products.</p></div>}
          </div>
        </section>
      )}

      {activeTab === 'Campaign Configuration' && (
        <section className="campaign-panel">
          <div className="campaign-panel-title"><div><h2>Campaign configuration</h2><p>Changes are persisted and recorded as a new campaign version.</p></div></div>
          <div className="campaign-fields-grid">
            <label className="campaign-field"><span>Campaign name</span><input value={editName} onChange={event => setEditName(event.target.value)} /></label>
            <label className="campaign-field"><span>Objective</span><OptionPicker options={campaignObjectives} value={editObjective} onChange={value => setEditObjective(String(value))} allowCustom placeholder="Choose objective" ariaLabel="Campaign objective" /></label>
            <label className="campaign-field"><span>Theme</span><CustomChoiceField options={themeOptions.filter(item => item !== 'Other / Custom Theme')} customLabel="Other / Custom Theme" customPlaceholder="Enter a custom theme" value={editTheme} onChange={setEditTheme} placeholder="Choose a theme" ariaLabel="Campaign theme" /></label>
            <label className="campaign-field"><span>Campaign type</span><OptionPicker options={campaignTypes} value={editCampaignType} onChange={value => setEditCampaignType(String(value))} allowCustom placeholder="Choose campaign type" ariaLabel="Campaign type" /></label>
            <label className="campaign-field"><span>Status</span><select value={editStatus} onChange={event => setEditStatus(event.target.value as Campaign['campaign_status'])}>{['draft', 'ready', 'completed', 'partially_completed', 'failed', 'archived'].map(item => <option value={item} key={item}>{campaignStatusLabel(item)}</option>)}</select></label>
            <label className="campaign-field campaign-wide-field"><span>Description</span><textarea rows={4} value={editDescription} onChange={event => setEditDescription(event.target.value)} /></label>
          </div>
          <button className="campaign-button primary" onClick={saveConfiguration} disabled={busy}>Save configuration</button>
        </section>
      )}

      {activeTab === 'AI Strategy' && (
        <section className="campaign-panel campaign-strategy-empty">
          <Sparkles size={28} />
          <h2>Campaign context is ready</h2>
          <p>Company brand information, target audience, configuration, and linked product snapshots are assembled into a structured request when generation starts.</p>
          <p className="campaign-provider-notice">No AI provider is configured in this installation. The app will record a failed job with the provider error instead of displaying invented strategy or creative output.</p>
          <button className="campaign-button primary" onClick={startGeneration} disabled={busy || ['queued', 'generating'].includes(campaign.campaign_status)}>Submit generation job</button>
        </section>
      )}

      {activeTab === 'Generated Content' && (
        <section className="campaign-panel">
          <div className="campaign-panel-title"><div><h2>Generated content</h2><p>Headlines, captions, copy, and strategy text from completed generation jobs.</p></div></div>
          <div className="campaign-asset-list">
            {textAssets.map(asset => <article className="campaign-asset-row" key={asset.id}><FileText /><div><strong>{asset.asset_name}</strong><span>{asset.asset_type.replaceAll('_', ' ')} · {asset.model_name || 'Model not recorded'} · Version {asset.version_number}</span></div><a className="campaign-icon-link" href={assetUrl(asset.download_url)} download><ArrowDownToLine size={17} /></a></article>)}
            {textAssets.length === 0 && <div className="campaign-empty-state"><FileText /><h3>No generated content yet</h3><p>Only content actually returned by a configured provider will appear here.</p></div>}
          </div>
        </section>
      )}

      {activeTab === 'Generated Visuals' && (
        <section className="campaign-panel">
          <div className="campaign-panel-title"><div><h2>Generated visuals</h2><p>Privately stored image assets with authorized download links.</p></div></div>
          <div className="campaign-visual-grid">
            {imageAssets.map(asset => <article className="campaign-visual-card" key={asset.id}>
              <a href={assetUrl(asset.download_url)} target="_blank" rel="noreferrer"><img src={assetUrl(asset.download_url)} alt={asset.asset_name} /></a>
              <div><strong>{asset.asset_name}</strong><span>{asset.platform || 'No platform'} · {asset.width && asset.height ? `${asset.width} × ${asset.height}` : asset.mime_type}</span></div>
              <div className="campaign-visual-actions"><a className="campaign-button secondary" href={assetUrl(asset.download_url)} download><Download size={15} /> Download</a><button className="campaign-button secondary" onClick={() => regenerateAsset(asset)} disabled={busy}><RefreshCw size={15} /> Regenerate</button><button className="campaign-button danger" onClick={() => deleteAsset(asset)}><Trash2 size={15} /> Delete</button></div>
            </article>)}
          </div>
          {imageAssets.length === 0 && <div className="campaign-empty-state"><Image /><h3>No generated visuals yet</h3><p>Generated image assets will be shown here when an image provider is configured.</p></div>}
        </section>
      )}

      {activeTab === 'Generation History' && (
        <section className="campaign-panel">
          <div className="campaign-panel-title"><div><h2>Generation history</h2><p>Provider status and errors remain visible for every attempt.</p></div></div>
          <div className="campaign-timeline">
            {jobs.map(job => <article className="campaign-timeline-entry" key={job.id}>
              <span className={`campaign-timeline-dot ${job.job_status}`} />
              <div><div className="campaign-timeline-title"><strong>{job.generation_type.replaceAll('_', ' ')}</strong><span className={`campaign-status-badge ${job.job_status}`}>{campaignStatusLabel(job.job_status)}</span></div>
                <p>{job.provider || 'Provider not configured'}{job.model_name ? ` · ${job.model_name}` : ''} · {job.generated_asset_count} asset(s)</p>
                <small>Started: {job.started_at ? new Date(job.started_at).toLocaleString() : 'Not started'} · Finished: {job.completed_at ? new Date(job.completed_at).toLocaleString() : 'Pending'}</small>
                {job.error_message && <p className="campaign-error-detail">{job.error_message}</p>}
              </div>
            </article>)}
            {jobs.length === 0 && <div className="campaign-empty-state"><Clock3 /><h3>No generation history</h3><p>Generation attempts and outcomes will be recorded here.</p></div>}
          </div>
        </section>
      )}

      {activeTab === 'Versions' && (
        <section className="campaign-panel">
          <div className="campaign-panel-title"><div><h2>Campaign versions</h2><p>Each saved configuration is retained independently from generated assets.</p></div></div>
          <div className="campaign-version-list">
            {versions.map(version => <article className="campaign-version-row" key={version.id}>
              <div><strong>Version {version.version_number}</strong><span>{version.change_summary}</span><small>{new Date(version.created_at).toLocaleString()}</small></div>
              <details><summary>Inspect snapshot</summary><pre>{JSON.stringify(version.campaign_snapshot, null, 2)}</pre></details>
              {version.version_number !== campaign.version_number && <button className="campaign-button secondary" onClick={() => restoreVersion(version)}><RotateCcw size={15} /> Restore</button>}
            </article>)}
            {versions.length === 0 && <p className="campaign-muted">No saved versions.</p>}
          </div>
        </section>
      )}

      {activeTab === 'Downloads' && (
        <section className="campaign-panel">
          <div className="campaign-panel-title"><div><h2>Downloads</h2><p>Export campaign details, product snapshots, available assets, and a manifest as an authorized ZIP.</p></div><button className="campaign-button primary" onClick={exportCampaign} disabled={busy}><Download size={16} /> {busy ? 'Preparing…' : 'Download Complete Campaign'}</button></div>
          <div className="campaign-download-list">
            {downloads.map(download => <article className="campaign-download-row" key={download.id}><div><strong>{download.download_name}</strong><span>ZIP · {Math.ceil(download.file_size / 1024)} KB · {new Date(download.created_at).toLocaleString()}</span></div><a className="campaign-button secondary" href={assetUrl(download.file_url)}><ArrowDownToLine size={15} /> Download</a></article>)}
            {downloads.length === 0 && <div className="campaign-empty-state"><Download /><h3>No campaign exports yet</h3><p>Exports are generated from the real campaign data and files currently available.</p></div>}
          </div>
        </section>
      )}

      <section className="campaign-history-footer">
        <h3><Clock3 size={16} /> Recent campaign changes</h3>
        {history.slice(0, 4).map(entry => <div key={entry.id}><span>{entry.action_description}</span><small>{new Date(entry.created_at).toLocaleString()}</small></div>)}
        {history.length === 0 && <p className="campaign-muted">No campaign activity recorded.</p>}
      </section>
    </main>
  )
}
