import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, ImagePlus } from 'lucide-react'
import { api, assetUrl, type Campaign, type CampaignCompany, type CampaignWritePayload, type CompanyProduct } from './api'
import { CustomChoiceField, OptionPicker } from './components/ui/option-picker'
import {
  ageGroups, audienceInterests, audienceLocations, audienceMarkets, audienceTypes, campaignObjectives,
  campaignPlatforms, campaignTypes, colorPalettes, contentTypes, creativeTones, currencyCodes,
  customPosterPresetId, designLayouts, marketingFrameworks, posterDimensionMax,
  posterDimensionMin, posterDimensionPresets, themeOptions, typographyStyles, visualStyles,
} from './lib/form-options'
const groupingStrategies = [
  'Unified Product Collection', 'Product Bundle Promotion', 'Seasonal Collection',
  'Complementary Products', 'Product Comparison', 'Multiple Product Showcase',
]

type Props = {
  campaignType: Campaign['campaign_type']
  selectedProduct: CompanyProduct | null
  existingCampaign: Campaign | null
  onCancel: () => void
  onSaved: (campaign: Campaign) => void
}

function initialPosterSettings(creative: Record<string, unknown>) {
  const storedWidth = Number(creative.poster_width)
  const storedHeight = Number(creative.poster_height)
  const legacyDimensions = String(creative.poster_dimensions ?? '')
  const legacyMatch = legacyDimensions.match(/(\d+)\s*[x×]\s*(\d+)/i)
  const width = Number.isInteger(storedWidth) && storedWidth > 0 ? storedWidth : Number(legacyMatch?.[1])
  const height = Number.isInteger(storedHeight) && storedHeight > 0 ? storedHeight : Number(legacyMatch?.[2])
  const storedPreset = typeof creative.poster_preset === 'string' ? creative.poster_preset : ''
  const preset = posterDimensionPresets.find(item => item.id === storedPreset)
  const matchingPreset = posterDimensionPresets.find(item => item.width === width && item.height === height)
  const presetId = storedPreset === customPosterPresetId
    ? customPosterPresetId
    : preset?.id ?? matchingPreset?.id ?? (width && height ? customPosterPresetId : 'instagram_portrait')
  const selectedPreset = posterDimensionPresets.find(item => item.id === presetId)
  const selectedWidth = selectedPreset?.width ?? (width || 1080)
  const selectedHeight = selectedPreset?.height ?? (height || 1350)
  return {
    poster_preset: presetId,
    poster_width: selectedWidth,
    poster_height: selectedHeight,
    poster_dimensions: selectedPreset?.label ?? `${selectedWidth} × ${selectedHeight} px`,
  }
}

function initialPayload(type: Campaign['campaign_type'], existing: Campaign | null, product: CompanyProduct | null): CampaignWritePayload {
  const audience = existing?.target_audience ?? {}
  const creative = existing?.creative_settings ?? {}
  const posterSettings = initialPosterSettings(creative)
  return {
    company_id: existing?.company_id ?? product?.company_id ?? undefined,
    campaign_name: existing?.campaign_name ?? '',
    description: existing?.description ?? '',
    campaign_type: existing?.campaign_type ?? type,
    campaign_objective: existing?.campaign_objective ?? '',
    campaign_theme: existing?.campaign_theme ?? '',
    campaign_status: existing?.campaign_status ?? 'ready',
    product_ids: existing?.products.flatMap(item => item.product_id ? [item.product_id] : []) ?? (product ? [product.id] : []),
    start_date: existing?.start_date ?? '',
    end_date: existing?.end_date ?? '',
    target_audience: audience,
    advertising_platforms: existing?.advertising_platforms ?? [],
    creative_settings: {
      ...creative,
      visual_style: creative.visual_style ?? '',
      preferred_color_scheme: creative.preferred_color_scheme ?? '',
      marketing_tone: creative.marketing_tone ?? '',
      design_layout: creative.design_layout ?? '',
      typography_style: creative.typography_style ?? '',
      content_type: creative.content_type ?? '',
      custom_aspect_ratio: creative.custom_aspect_ratio ?? '',
      advertising_language: creative.advertising_language ?? '',
      ...posterSettings,
      aspect_ratio: creative.aspect_ratio ?? '4:5 (Portrait)',
      variations: creative.variations ?? 1,
      include_logo: creative.include_logo ?? true,
      include_product_name: creative.include_product_name ?? true,
      include_product_price: creative.include_product_price ?? false,
      include_cta: creative.include_cta ?? true,
      include_promotional_offer: creative.include_promotional_offer ?? false,
    },
    strategy_settings: existing?.strategy_settings ?? {
      grouping_strategy: groupingStrategies[0],
      overall_theme: '',
      marketing_message: '',
      combined_objective: '',
      featured_product_id: '',
      product_display_order: '',
      individual_product_highlights: '',
      combined_product_benefits: '',
      cross_selling_message: '',
      bundle_promotion: '',
      shared_cta: '',
      creative_types: [],
    },
    budget: existing?.budget ?? null,
    currency: existing?.currency ?? 'USD',
    daily_budget: existing?.daily_budget ?? null,
    duration_days: existing?.duration_days ?? null,
    priority: (existing?.priority as CampaignWritePayload['priority']) ?? 'normal',
  }
}

export default function CampaignWizard({ campaignType, selectedProduct, existingCampaign, onCancel, onSaved }: Props) {
  const [form, setForm] = useState<CampaignWritePayload>(() => initialPayload(campaignType, existingCampaign, selectedProduct))
  const [companies, setCompanies] = useState<CampaignCompany[]>([])
  const [products, setProducts] = useState<CompanyProduct[]>([])
  const [companyError, setCompanyError] = useState('')
  const [productError, setProductError] = useState('')
  const [productQuery, setProductQuery] = useState('')
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api.listCampaignCompanies()
      .then(items => {
        if (!active) return
        setCompanies(items)
        setForm(current => {
          const selected = current.company_id && items.some(item => item.id === current.company_id)
            ? current.company_id
            : items[0]?.id
          return { ...current, company_id: selected }
        })
      })
      .catch(cause => {
        if (active) setCompanyError(cause instanceof Error ? cause.message : 'Could not load companies')
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!form.company_id) {
      return
    }
    let active = true
    async function loadCompanyProducts() {
      const allProducts: CompanyProduct[] = []
      let offset = 0
      let page: CompanyProduct[]
      do {
        page = await api.listProducts({ limit: 100, offset, sort: 'name_asc' })
        allProducts.push(...page)
        offset += page.length
      } while (page.length === 100)
      return allProducts
    }
    loadCompanyProducts()
      .then(items => {
        if (active) {
          setProducts(items.filter(item => item.company_id === form.company_id))
          setProductError('')
        }
      })
      .catch(cause => {
        if (active) setProductError(cause instanceof Error ? cause.message : 'Could not load products')
      })
    return () => { active = false }
  }, [form.company_id])

  const selectedIds = useMemo(() => form.product_ids ?? [], [form.product_ids])
  const selectedProducts = useMemo(
    () => products.filter(product => selectedIds.includes(product.id)),
    [products, selectedIds],
  )
  const visibleProducts = useMemo(() => {
    const query = productQuery.trim().toLowerCase()
    const companyProducts = products.filter(product => product.company_id === form.company_id)
    if (!query) return companyProducts
    return companyProducts.filter(product =>
      `${product.product_name} ${product.category ?? ''} ${product.short_description ?? ''}`.toLowerCase().includes(query),
    )
  }, [form.company_id, products, productQuery])
  const selectedCompany = companies.find(company => company.id === form.company_id)
  const audience = form.target_audience ?? {}
  const creative = form.creative_settings ?? {}
  const strategy = form.strategy_settings ?? {}

  function updateForm(values: Partial<CampaignWritePayload>) {
    setForm(current => ({ ...current, ...values }))
  }

  function updateAudience(key: string, value: unknown) {
    setForm(current => ({ ...current, target_audience: { ...(current.target_audience ?? {}), [key]: value } }))
  }

  function updateCreative(key: string, value: unknown) {
    setForm(current => ({ ...current, creative_settings: { ...(current.creative_settings ?? {}), [key]: value } }))
  }

  function updatePosterPreset(label: string) {
    if (label === 'Custom Dimensions') {
      updateCreative('poster_preset', customPosterPresetId)
      updateCreative('poster_dimensions', label)
      return
    }
    const preset = posterDimensionPresets.find(item => item.label === label)
    if (preset) {
      updateCreative('poster_preset', preset.id)
      updateCreative('poster_width', preset.width)
      updateCreative('poster_height', preset.height)
      updateCreative('poster_dimensions', preset.label)
    }
  }

  function updateStrategy(key: string, value: unknown) {
    setForm(current => ({ ...current, strategy_settings: { ...(current.strategy_settings ?? {}), [key]: value } }))
  }

  function toggleProduct(id: number) {
    const next = campaignType === 'single_product'
      ? [id]
      : selectedIds.includes(id) ? selectedIds.filter(item => item !== id) : [...selectedIds, id]
    updateForm({ product_ids: next })
  }

  function validateSubmission(status: 'draft' | 'ready' | 'generate'): string {
    if (!form.company_id) return 'Create a company profile before starting a campaign.'
    if (!form.campaign_name?.trim()) return 'Enter a campaign name.'
    if (campaignType === 'single_product' && selectedIds.length !== 1) return 'Select exactly one product.'
    if (campaignType === 'multi_product' && status !== 'draft' && selectedIds.length < 2) {
      return 'Select at least two products for a multi-product campaign.'
    }
    if (form.advertising_platforms?.length === 0 && status !== 'draft') return 'Select at least one advertising platform.'
    if (creative.poster_preset === customPosterPresetId) {
      const width = Number(creative.poster_width)
      const height = Number(creative.poster_height)
      if (!Number.isInteger(width) || width < posterDimensionMin || width > posterDimensionMax ||
        !Number.isInteger(height) || height < posterDimensionMin || height > posterDimensionMax) {
        return `Custom poster width and height must be whole numbers from ${posterDimensionMin} to ${posterDimensionMax} pixels.`
      }
    }
    return ''
  }

  async function submit(status: 'draft' | 'ready' | 'generate', event?: FormEvent) {
    event?.preventDefault()
    const message = validateSubmission(status)
    if (message) {
      setError(message)
      return
    }
    setSaving(true)
    setError('')
    const payload: CampaignWritePayload = {
      ...form,
      company_id: form.company_id,
      campaign_name: form.campaign_name?.trim(),
      campaign_type: campaignType,
      campaign_status: status === 'draft' ? 'draft' : 'ready',
      product_ids: selectedIds,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
    }
    try {
      const saved = existingCampaign
        ? await api.updateCampaign(existingCampaign.id, payload)
        : await api.createCampaign(payload)
      if (status === 'generate') {
        try {
          await api.generateCampaign(saved.id)
        } catch (cause) {
          setError(`Campaign saved, but generation could not start: ${cause instanceof Error ? cause.message : 'Unknown error'}`)
        }
      }
      onSaved(saved)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save campaign')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="campaign-module">
      <header className="campaign-module-heading">
        <div>
          <button className="campaign-back-link" type="button" onClick={onCancel}><ArrowLeft size={16} /> Campaign Management</button>
          <h1>{existingCampaign ? 'Edit Campaign' : campaignType === 'single_product' ? 'Single Product Campaign' : 'Multi-Product Campaign'}</h1>
          <p>Configure a campaign using your company profile, existing products, and brand identity.</p>
        </div>
      </header>
      <div className="campaign-stepper" aria-label="Campaign creation steps">
        {['Products', 'Configuration', 'Review & Save'].map((label, index) => (
          <button key={label} type="button" className={index === step ? 'active' : index < step ? 'complete' : ''} onClick={() => index < step && setStep(index)}>
            <span>{index < step ? <Check size={14} /> : index + 1}</span>{label}
          </button>
        ))}
      </div>

      {step === 0 && (
        <section className="campaign-panel">
          <div className="campaign-panel-title">
            <div><h2>Select company and products</h2><p>Products remain linked to their database records; campaign snapshots preserve their details.</p></div>
          </div>
          {companyError && <p className="campaign-error">{companyError}</p>}
          {companies.length > 0 && (
            <label className="campaign-field campaign-company-select">
              <span>Company</span>
              <select value={form.company_id ?? ''} onChange={event => {
                updateForm({ company_id: Number(event.target.value), product_ids: [] })
              }}>
                {companies.map(company => <option value={company.id} key={company.id}>{company.company_name} — {company.brand_name || company.company_name}</option>)}
              </select>
            </label>
          )}
          {companies.length === 0 && !companyError && (
            <div className="campaign-empty-state"><h3>No company profile found</h3><p>Create your company profile before building a campaign.</p></div>
          )}
          {selectedCompany && (
            <div className="campaign-company-card">
              {selectedCompany.company_logo
                ? <img src={assetUrl(selectedCompany.company_logo)} alt="" />
                : <span className="campaign-company-initial">{selectedCompany.company_name.slice(0, 1).toUpperCase()}</span>}
              <div><strong>{selectedCompany.company_name}</strong><span>{selectedCompany.brand_name || 'Brand name not set'} · {selectedCompany.primary_industry || selectedCompany.business_niche || 'Industry not set'}</span></div>
            </div>
          )}
          <div className="campaign-product-toolbar">
            <div><h3>Choose products</h3><span>{selectedIds.length} selected {campaignType === 'single_product' ? '(select one)' : '(select two or more to submit)'}</span></div>
            <input aria-label="Search products" placeholder="Search products..." value={productQuery} onChange={event => setProductQuery(event.target.value)} />
          </div>
          {productError && <p className="campaign-error">{productError}</p>}
          {visibleProducts.length === 0 && !productError
            ? <div className="campaign-empty-state"><ImagePlus /><h3>No products available</h3><p>Add products to this company before creating a campaign.</p></div>
            : <div className="campaign-product-picker">
              {visibleProducts.map(product => {
                const selected = selectedIds.includes(product.id)
                return (
                  <button type="button" key={product.id} className={`campaign-product-option ${selected ? 'selected' : ''}`} onClick={() => toggleProduct(product.id)} aria-pressed={selected}>
                    <span className="campaign-product-check">{selected && <Check size={14} />}</span>
                    {product.main_image
                      ? <img src={assetUrl(product.main_image)} alt="" />
                      : <span className="campaign-product-placeholder"><ImagePlus /></span>}
                    <strong>{product.product_name}</strong>
                    <span>{product.category || 'Uncategorized'} · {product.product_status || 'Active'}</span>
                    <b>{product.price == null ? 'Price not set' : `${product.currency || ''} ${product.price}`}</b>
                    <small>{product.short_description || product.description || 'No description available'}</small>
                  </button>
                )
              })}
            </div>}
          {selectedProducts.length > 0 && (
            <aside className="campaign-selected-summary">
              <strong>Selected products ({selectedProducts.length})</strong>
              {selectedProducts.map((product, index) => <span key={product.id}>{index + 1}. {product.product_name} <button type="button" aria-label={`Remove ${product.product_name}`} onClick={() => toggleProduct(product.id)}>Remove</button></span>)}
            </aside>
          )}
          {campaignType === 'multi_product' && (
            <div className="campaign-fields-grid">
              <label className="campaign-field"><span>Product grouping strategy</span><select value={String(strategy.grouping_strategy ?? groupingStrategies[0])} onChange={event => updateStrategy('grouping_strategy', event.target.value)}>{groupingStrategies.map(item => <option key={item}>{item}</option>)}</select></label>
              <label className="campaign-field"><span>Featured product (optional)</span><select value={String(strategy.featured_product_id ?? '')} onChange={event => updateStrategy('featured_product_id', event.target.value)}><option value="">None</option>{selectedProducts.map(product => <option key={product.id} value={product.id}>{product.product_name}</option>)}</select></label>
            </div>
          )}
          <div className="campaign-form-actions">
            <button type="button" className="campaign-button secondary" onClick={onCancel}>Cancel</button>
            <button type="button" className="campaign-button primary" disabled={!companies.length || (campaignType === 'single_product' && selectedIds.length !== 1)} onClick={() => { setError(''); setStep(1) }}>Continue <ArrowRight size={16} /></button>
          </div>
        </section>
      )}

      {step === 1 && (
        <form className="campaign-panel" onSubmit={event => { event.preventDefault(); setStep(2) }}>
          <div className="campaign-panel-title"><div><h2>Campaign configuration</h2><p>Set the objective, audience, platform, creative, and planning budget.</p></div></div>
          <div className="campaign-form-section">
            <h3>Campaign information</h3>
            <div className="campaign-fields-grid">
              <label className="campaign-field"><span>Campaign name *</span><input required maxLength={180} value={form.campaign_name ?? ''} onChange={event => updateForm({ campaign_name: event.target.value })} /></label>
              <label className="campaign-field"><span>Objective</span><OptionPicker options={campaignObjectives} value={form.campaign_objective ?? ''} onChange={selected => updateForm({ campaign_objective: String(selected) })} allowCustom placeholder="Choose objective" ariaLabel="Campaign objective" /></label>
              <label className="campaign-field"><span>Campaign theme</span><CustomChoiceField options={themeOptions.filter(item => item !== 'Other / Custom Theme')} customLabel="Other / Custom Theme" customPlaceholder="Enter a custom theme" value={form.campaign_theme ?? ''} onChange={selected => updateForm({ campaign_theme: selected })} placeholder="Choose a theme" ariaLabel="Campaign theme" /></label>
              <label className="campaign-field"><span>Start date</span><input type="date" value={form.start_date ?? ''} onChange={event => updateForm({ start_date: event.target.value })} /></label>
              <label className="campaign-field"><span>End date</span><input type="date" value={form.end_date ?? ''} onChange={event => updateForm({ end_date: event.target.value })} /></label>
              <label className="campaign-field"><span>Description</span><textarea rows={3} value={form.description ?? ''} onChange={event => updateForm({ description: event.target.value })} /></label>
            </div>
          </div>
          {campaignType === 'multi_product' && (
            <div className="campaign-form-section">
              <h3>Coordinated product strategy</h3>
              <div className="campaign-fields-grid">
                {[
                  ['overall_theme', 'Overall campaign theme'],
                  ['marketing_message', 'Overall marketing message'],
                  ['combined_objective', 'Combined campaign objective'],
                  ['cross_selling_message', 'Cross-selling message'],
                  ['bundle_promotion', 'Bundle promotion (optional)'],
                  ['shared_cta', 'Shared call to action'],
                  ['individual_product_highlights', 'Individual product highlights'],
                  ['combined_product_benefits', 'Combined product benefits'],
                  ['product_display_order', 'Product display order'],
                ].map(([key, label]) => (
                  <label className="campaign-field" key={key}><span>{label}</span><input value={String(strategy[key] ?? '')} onChange={event => updateStrategy(key, event.target.value)} /></label>
                ))}
              </div>
            </div>
          )}
          <div className="campaign-form-section">
            <h3>Target audience</h3>
            <div className="campaign-fields-grid">
              <label className="campaign-field"><span>Audience description</span><textarea rows={2} value={String(audience.description ?? '')} onChange={event => updateAudience('description', event.target.value)} /></label>
              <label className="campaign-field"><span>Location type</span><OptionPicker options={audienceLocations} value={String(audience.location_type ?? '')} onChange={selected => {
                const locationType = String(selected)
                updateAudience('location_type', locationType)
                if (locationType === 'Global Audience') updateAudience('geographic_location', locationType)
                else if (audience.geographic_location === 'Global Audience') updateAudience('geographic_location', '')
              }} allowCustom placeholder="Choose a location type" ariaLabel="Location type" /></label>
              {audience.location_type !== 'Global Audience' && <label className="campaign-field"><span>Country / Region / City</span><input value={String(audience.geographic_location ?? '')} onChange={event => updateAudience('geographic_location', event.target.value)} placeholder="Enter a country, region, or city" /></label>}
              <label className="campaign-field"><span>Target market</span><OptionPicker options={audienceMarkets} value={String(audience.target_market ?? '')} onChange={selected => updateAudience('target_market', selected)} allowCustom placeholder="Choose target market" ariaLabel="Target market" /></label>
              <label className="campaign-field"><span>Audience type</span><OptionPicker options={audienceTypes} value={String(audience.audience_type ?? '')} onChange={selected => updateAudience('audience_type', selected)} allowCustom placeholder="Choose audience type" ariaLabel="Audience type" /></label>
              <label className="campaign-field"><span>Age group</span><OptionPicker options={ageGroups} value={String(audience.age_group ?? '')} onChange={selected => updateAudience('age_group', selected)} allowCustom placeholder="Choose age group" ariaLabel="Age group" /></label>
              <label className="campaign-field"><span>Gender (optional)</span><OptionPicker options={['Male','Female','All Genders','Other']} value={String(audience.gender ?? '')} onChange={selected => updateAudience('gender', selected)} allowCustom placeholder="Choose gender" ariaLabel="Gender" /></label>
              <label className="campaign-field"><span>Minimum age</span><input type="number" min="13" max="120" value={String(audience.minimum_age ?? '')} onChange={event => updateAudience('minimum_age', event.target.value ? Number(event.target.value) : null)} /></label>
              <label className="campaign-field"><span>Maximum age</span><input type="number" min="13" max="120" value={String(audience.maximum_age ?? '')} onChange={event => updateAudience('maximum_age', event.target.value ? Number(event.target.value) : null)} /></label>
              <label className="campaign-field"><span>Audience interests</span><OptionPicker options={audienceInterests} value={Array.isArray(audience.interests) ? audience.interests as string[] : []} onChange={selected => updateAudience('interests', selected)} multiple allowCustom placeholder="Select interests" ariaLabel="Audience interests" /></label>
              <label className="campaign-field"><span>Audience type segments</span><OptionPicker options={audienceTypes} value={Array.isArray(audience.segments) ? audience.segments as string[] : []} onChange={selected => updateAudience('segments', selected)} multiple allowCustom placeholder="Select audience segments" ariaLabel="Audience segments" /></label>
              <label className="campaign-field"><span>Customer pain points</span><textarea rows={2} value={String(audience.customer_pain_points ?? '')} onChange={event => updateAudience('customer_pain_points', event.target.value)} /></label>
            </div>
          </div>
          <div className="campaign-form-section">
            <h3>Advertising platforms</h3>
            <div className="campaign-choice-grid">
              <label className="campaign-field"><span>Campaign platforms</span><OptionPicker options={campaignPlatforms} value={form.advertising_platforms ?? []} onChange={selected => updateForm({ advertising_platforms: Array.isArray(selected) ? selected : [] })} multiple placeholder="Select platforms" ariaLabel="Campaign platforms" /></label>
            </div>
          </div>
          <div className="campaign-form-section">
            <h3>Creative configuration</h3>
            <div className="campaign-fields-grid">
              <label className="campaign-field"><span>Visual style</span><CustomChoiceField options={visualStyles.filter(item => item !== 'Custom')} value={String(creative.visual_style ?? '')} onChange={selected => updateCreative('visual_style', selected)} customPlaceholder="Enter a visual style" placeholder="Choose visual style" ariaLabel="Visual style" /></label>
              <label className="campaign-field"><span>Color palette</span><CustomChoiceField options={colorPalettes.filter(item => item !== 'Custom')} value={String(creative.preferred_color_scheme ?? '')} onChange={selected => updateCreative('preferred_color_scheme', selected)} customPlaceholder="Describe a custom palette" placeholder="Choose a color palette" ariaLabel="Color palette" /></label>
              <label className="campaign-field"><span>Design layout</span><CustomChoiceField options={designLayouts.filter(item => item !== 'Custom')} value={String(creative.design_layout ?? '')} onChange={selected => updateCreative('design_layout', selected)} customPlaceholder="Describe a custom layout" placeholder="Choose a design layout" ariaLabel="Design layout" /></label>
              <label className="campaign-field"><span>Typography style</span><CustomChoiceField options={typographyStyles.filter(item => item !== 'Custom')} value={String(creative.typography_style ?? '')} onChange={selected => updateCreative('typography_style', selected)} customPlaceholder="Describe a typography style" placeholder="Choose typography" ariaLabel="Typography style" /></label>
              <label className="campaign-field"><span>Creative tone</span><CustomChoiceField options={creativeTones.filter(item => item !== 'Custom')} value={String(creative.marketing_tone ?? '')} onChange={selected => updateCreative('marketing_tone', selected)} customPlaceholder="Enter a creative tone" placeholder="Choose a tone" ariaLabel="Creative tone" /></label>
              <label className="campaign-field"><span>Content type</span><OptionPicker options={contentTypes} value={String(creative.content_type ?? '')} onChange={selected => updateCreative('content_type', selected)} allowCustom placeholder="Choose content type" ariaLabel="Content type" /></label>
              <label className="campaign-field"><span>Advertising language</span><input value={String(creative.advertising_language ?? '')} onChange={event => updateCreative('advertising_language', event.target.value)} /></label>
              <label className="campaign-field"><span>Poster Dimensions / Output Size</span><OptionPicker
                options={[...posterDimensionPresets.map(item => item.label), 'Custom Dimensions']}
                value={posterDimensionPresets.find(item => item.id === creative.poster_preset)?.label ?? (creative.poster_preset === customPosterPresetId ? 'Custom Dimensions' : '')}
                onChange={value => updatePosterPreset(String(value))}
                placeholder="Select output size"
                ariaLabel="Poster dimensions"
                required
                clearable={false}
              /></label>
              {creative.poster_preset === customPosterPresetId && <>
                <label className="campaign-field"><span>Width (pixels)</span><input type="number" min={posterDimensionMin} max={posterDimensionMax} step="1" required value={String(creative.poster_width ?? '')} onChange={event => updateCreative('poster_width', event.target.value === '' ? '' : Number(event.target.value))} /></label>
                <label className="campaign-field"><span>Height (pixels)</span><input type="number" min={posterDimensionMin} max={posterDimensionMax} step="1" required value={String(creative.poster_height ?? '')} onChange={event => updateCreative('poster_height', event.target.value === '' ? '' : Number(event.target.value))} /></label>
              </>}
              <label className="campaign-field"><span>Aspect ratio</span><CustomChoiceField options={['1:1 (Square)','4:5 (Portrait)','9:16 (Story/Reel)','16:9 (Landscape)','3:2']} value={String(creative.aspect_ratio ?? '4:5 (Portrait)')} onChange={selected => updateCreative('aspect_ratio', selected)} customLabel="Custom" customPlaceholder="Enter aspect ratio" placeholder="Choose aspect ratio" ariaLabel="Aspect ratio" /></label>
              <label className="campaign-field"><span>Creative variations</span><OptionPicker options={['1','2','3','4','5']} value={String(creative.variations ?? 1)} onChange={selected => updateCreative('variations', Number(Array.isArray(selected) ? selected[0] ?? 1 : selected))} searchable={false} placeholder="Choose variations" ariaLabel="Creative variations" /></label>
            </div>
            <div className="campaign-choice-grid">
              {[
                ['include_logo', 'Include company logo'], ['include_product_name', 'Include product name'],
                ['include_product_price', 'Include product price'], ['include_cta', 'Include call to action'],
                ['include_promotional_offer', 'Include promotional offer'],
              ].map(([key, label]) => <label key={key}><input type="checkbox" checked={Boolean(creative[key])} onChange={event => updateCreative(key, event.target.checked)} />{label}</label>)}
            </div>
            {campaignType === 'multi_product' && (
              <label className="campaign-field campaign-wide-field"><span>Multi-product creative types</span>
                <select multiple value={Array.isArray(strategy.creative_types) ? strategy.creative_types as string[] : []} onChange={event => updateStrategy('creative_types', Array.from(event.target.selectedOptions, option => option.value))}>
                  {['Individual product spotlight', 'Combined product showcase', 'Product collection advertisement', 'Multi-product promotion', 'Product comparison'].map(item => <option key={item}>{item}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="campaign-form-section">
            <h3>Budget and planning</h3>
            <p className="campaign-help">Budget is for campaign planning only; it does not spend money on advertising platforms.</p>
            <div className="campaign-fields-grid">
              <label className="campaign-field"><span>Total campaign budget</span><input type="number" min="0" step="0.01" value={form.budget ?? ''} onChange={event => updateForm({ budget: event.target.value ? Number(event.target.value) : null })} /></label>
              <label className="campaign-field"><span>Currency</span><OptionPicker options={currencyCodes} value={form.currency ?? 'USD'} onChange={selected => updateForm({ currency: String(selected).toUpperCase() })} allowCustom placeholder="Choose or enter currency" ariaLabel="Campaign currency" /></label>
              <label className="campaign-field"><span>Daily budget</span><input type="number" min="0" step="0.01" value={form.daily_budget ?? ''} onChange={event => updateForm({ daily_budget: event.target.value ? Number(event.target.value) : null })} /></label>
              <label className="campaign-field"><span>Duration in days</span><input type="number" min="1" max="3650" value={form.duration_days ?? ''} onChange={event => updateForm({ duration_days: event.target.value ? Number(event.target.value) : null })} /></label>
              <label className="campaign-field"><span>Priority</span><select value={form.priority ?? 'normal'} onChange={event => updateForm({ priority: event.target.value as CampaignWritePayload['priority'] })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
              <label className="campaign-field"><span>Campaign type</span><OptionPicker options={campaignTypes} value={String(strategy.campaign_type ?? '')} onChange={selected => updateStrategy('campaign_type', selected)} allowCustom placeholder="Choose campaign type" ariaLabel="Campaign type" /></label>
              <label className="campaign-field"><span>Marketing framework</span><OptionPicker options={marketingFrameworks} value={String(strategy.marketing_framework ?? 'Auto Select')} onChange={selected => updateStrategy('marketing_framework', selected)} allowCustom placeholder="Choose framework" ariaLabel="Marketing framework" /></label>
            </div>
          </div>
          <div className="campaign-form-actions">
            <button type="button" className="campaign-button secondary" onClick={() => setStep(0)}><ArrowLeft size={16} /> Back</button>
            <button type="submit" className="campaign-button primary">Review campaign <ArrowRight size={16} /></button>
          </div>
        </form>
      )}

      {step === 2 && (
        <section className="campaign-panel">
          <div className="campaign-panel-title"><div><h2>Review and save</h2><p>Confirm this saved campaign configuration before generation or future AI integration.</p></div></div>
          <div className="campaign-review">
            <section><h3>Company</h3><strong>{selectedCompany?.company_name || 'Company unavailable'}</strong><span>{selectedCompany?.brand_name}</span></section>
            <section><h3>Campaign</h3><strong>{form.campaign_name || 'Untitled campaign'}</strong><span>{campaignType === 'single_product' ? 'Single product' : 'Multi-product'} · {form.campaign_objective || 'Objective not set'}</span><p>{form.description || 'No description provided.'}</p></section>
            <section><h3>Selected products ({selectedProducts.length})</h3>{selectedProducts.map(product => <div className="campaign-review-product" key={product.id}>
              {product.main_image ? <img src={assetUrl(product.main_image)} alt="" /> : <span />}
              <div><strong>{product.product_name}</strong><span>{product.category} · ID {product.id}</span></div>
              <b>{product.price == null ? '—' : `${product.currency || ''} ${product.price}`}</b>
            </div>)}</section>
            {campaignType === 'multi_product' && <section><h3>Product coordination</h3><span>{String(strategy.grouping_strategy || groupingStrategies[0])}</span><p>{String(strategy.marketing_message || 'No combined message added.')}</p></section>}
            <section><h3>Audience</h3><span>{String(audience.description || 'Audience not specified')}</span><p>{String(audience.geographic_location || '')}{Array.isArray(audience.interests) && audience.interests.length ? ` · ${audience.interests.join(', ')}` : ''}</p></section>
            <section><h3>Platforms and creative</h3><span>{form.advertising_platforms?.join(', ') || 'No platforms selected'}</span><p>{String(creative.visual_style || 'Style not set')} · {String(creative.poster_dimensions || 'Output size not set')} · {String(creative.aspect_ratio || '4:5')} · {String(creative.variations || 1)} variation(s)</p></section>
            <section><h3>Schedule and budget</h3><span>{form.start_date || 'No start date'} – {form.end_date || 'No end date'}</span><p>{form.budget == null ? 'No budget' : `${form.currency || 'USD'} ${form.budget}`} · Planning only</p></section>
          </div>
          {error && <p className="campaign-error">{error}</p>}
          <div className="campaign-form-actions">
            <button type="button" className="campaign-button secondary" onClick={() => setStep(1)}><ArrowLeft size={16} /> Edit details</button>
            <div>
              <button type="button" className="campaign-button secondary" disabled={saving} onClick={() => submit('draft')}>{saving ? 'Saving…' : 'Save as Draft'}</button>
              <button type="button" className="campaign-button primary" disabled={saving} onClick={() => submit('ready')}>{saving ? 'Saving…' : existingCampaign ? 'Save Changes' : 'Create Campaign'}</button>
              <button type="button" className="campaign-button generate" disabled={saving} onClick={() => submit('generate')}>{saving ? 'Saving…' : 'Generate Campaign'}</button>
            </div>
          </div>
        </section>
      )}
      {step < 2 && error && <p className="campaign-error campaign-inline-error">{error}</p>}
    </main>
  )
}
