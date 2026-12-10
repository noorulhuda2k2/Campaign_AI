import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import { api, type CompanyProduct } from './api'
import { OptionPicker } from './components/ui/option-picker'
import { ageGroups, audienceInterests, audienceTypes, commonCountries, currencyCodes, genderOptions, productCategories, productPositionings, productTypesByCategory, targetMarkets } from './lib/form-options'

const industries = [
  'Fashion and Apparel','Beauty and Cosmetics','Food and Beverages','Health and Wellness',
  'Technology and Electronics','Education and E-learning','Travel and Tourism','Real Estate',
  'Automotive','Home and Furniture','Sports and Fitness','Retail and E-commerce',
  'Professional Services','Digital Products','Entertainment','Other',
]

const emptyCompany: Record<string, unknown> = {
  company_name: '', brand_name: '', website: '', business_email: '', business_phone: '',
  year_established: '', short_description: '', biography: '', mission: '', vision: '',
  unique_selling_proposition: '', core_values: [], primary_industry: '',
  secondary_industries: [], business_niche: '', business_type: '', business_model: '',
  country: '', state: '', city: '', area: '', address: '', postal_code: '',
  is_online_business: false, operating_regions: [], target_customer_type: '',
  target_age_groups: [], target_gender: '', target_locations: [], customer_interests: [],
  audience_description: '', brand_colors: { primary: '', secondary: '', accent: '' },
  brand_font: '', brand_personality: [], brand_tone: [],
}

export default function CompanyProfilePage() {
  const [tab, setTab] = useState('Overview')
  const [company, setCompany] = useState<Record<string, unknown>>(emptyCompany)
  const [exists, setExists] = useState(false)
  const [products, setProducts] = useState<CompanyProduct[]>([])
  const [assets, setAssets] = useState<Array<{id:number;asset_name:string;asset_type:string;file_path:string}>>([])
  const [completion, setCompletion] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [pendingLogo, setPendingLogo] = useState<File | null>(null)
  const [productSearch, setProductSearch] = useState('')
  const [productCategory, setProductCategory] = useState('')
  const [showProductForm, setShowProductForm] = useState(false)
  const [editingProduct, setEditingProduct] = useState<CompanyProduct | null>(null)

  async function refresh() {
    setLoading(true)
    try {
      const profile = await api.getCompany()
      setCompany(profile)
      setExists(true)
      const [completionResult, productList, assetList] = await Promise.all([
        api.companyCompletion(), api.listProducts(), api.listBrandAssets(),
      ])
      setCompletion(completionResult)
      setProducts(productList)
      setAssets(assetList)
    } catch (err) {
      if (err instanceof Error && err.message.includes('not found')) setExists(false)
      else setMessage(err instanceof Error ? err.message : 'Could not load company profile')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void refresh() }, [])

  async function saveCompany(event?: FormEvent) {
    event?.preventDefault()
    setMessage('')
    const payload = { ...company }
    if (!payload.year_established) delete payload.year_established
    else payload.year_established = Number(payload.year_established)
    if (!payload.website) delete payload.website
    try {
      let saved = exists ? await api.updateCompany(payload) : await api.createCompany(payload)
      setCompany(saved)
      setExists(true)
      if (pendingLogo) {
        try {
          saved = await api.uploadCompanyLogo(pendingLogo)
          setCompany(saved)
          setPendingLogo(null)
        } catch (err) {
          setMessage(`Company profile saved, but logo upload failed: ${err instanceof Error ? err.message : 'Could not upload logo'}`)
          await refresh()
          return
        }
      }
      setMessage('Company profile saved successfully')
      await refresh()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save company profile')
    }
  }

  function setField(field: string, value: unknown) {
    setCompany(current => ({ ...current, [field]: value }))
  }

  function setList(field: string, value: string) {
    setField(field, value.split(',').map(item => item.trim()).filter(Boolean))
  }

  async function uploadLogo(file: File) {
    if (!exists) {
      setPendingLogo(file)
      setMessage('Logo selected. Save the company profile to upload it.')
      return
    }
    try {
      const saved = await api.uploadCompanyLogo(file)
      setCompany(saved)
      setMessage('Company logo updated')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not upload logo')
    }
  }

  async function removeLogo() {
    try {
      const saved = await api.removeCompanyLogo()
      setCompany(saved)
      setMessage('Company logo removed')
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not remove logo')
    }
  }

  async function uploadAsset(file: File, assetType: string) {
    try {
      await api.uploadBrandAsset(company.brand_name?.toString() || company.company_name?.toString() || 'Brand asset', assetType, file)
      setMessage('Brand asset uploaded')
      await refresh()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not upload brand asset')
    }
  }

  const filteredProducts = products.filter(product => {
    const matchesSearch = product.product_name.toLowerCase().includes(productSearch.toLowerCase())
    return matchesSearch && (!productCategory || product.category === productCategory)
  })
  const categories = [...new Set(products.map(product => product.category).filter((category): category is string => Boolean(category)))]

  if (loading) return <main className="company-page"><div className="company-loading">Loading company profile...</div></main>

  return (
    <main className="company-page">
      <header className="company-heading">
        <div>
          <h2>Company Profile</h2>
          <p>Build the business context CampaignAI uses for your campaigns</p>
        </div>
        {exists && <button className="primary" onClick={() => setTab('Edit')}>Edit Profile</button>}
      </header>

      {message && <div className="company-message">{message}</div>}
      <div className="company-tabs">
        {['Overview','Edit','Products','Brand Identity'].map(item =>
          <button className={tab === item ? 'active' : ''} onClick={() => setTab(item)} key={item}>{item}</button>
        )}
      </div>

      {tab === 'Overview' && (
        <>
          {!exists ? (
            <section className="company-empty">
              <h3>Create your company profile</h3>
              <p>Add your business information once, then reuse it across CampaignAI.</p>
              <button className="primary" onClick={() => setTab('Edit')}>Create Company Profile</button>
            </section>
          ) : (
            <>
              <section className="company-overview-header">
                {Boolean(company.company_logo)
                  ? <img src={`http://localhost:8000${String(company.company_logo)}`} alt={String(company.company_name)} />
                  : <div className="company-logo-placeholder">{String(company.company_name || 'C').slice(0, 2).toUpperCase()}</div>}
                <div><h3>{String(company.company_name)}</h3><p>{String(company.brand_name || 'No brand name')} · {String(company.primary_industry || 'Industry not set')}</p>{Boolean(company.website) && <a href={String(company.website)} target="_blank" rel="noreferrer">{String(company.website)}</a>}</div>
                <div className="completion-ring" style={{ '--completion': `${Number(completion.completion || 0) * 3.6}deg` } as CSSProperties}>
                  <strong>{Number(completion.completion || 0)}%</strong><small>complete</small>
                </div>
              </section>
              <section className="company-card-grid">
                <article><h3>Company Overview</h3><p>{String(company.short_description || company.biography || 'No company description yet.')}</p></article>
                <article><h3>Business Niche</h3><p><b>{String(company.primary_industry || 'Not set')}</b><br />{String(company.business_niche || 'No niche specified')}</p></article>
                <article><h3>Location</h3><p>{Boolean(company.is_online_business) ? 'Online business' : [company.city, company.state, company.country].map(value => String(value || '')).filter(Boolean).join(', ') || 'Location not set'}</p></article>
                <article><h3>Target Audience</h3><p>{String(company.target_customer_type || 'Not specified')}<br />{(company.target_locations as string[] | undefined)?.join(', ') || 'No target locations'}</p></article>
                <article><h3>Brand Identity</h3><p>{(company.brand_personality as string[] | undefined)?.join(', ') || 'No brand personality'}<br />{(company.brand_tone as string[] | undefined)?.join(', ') || 'No brand tone'}</p></article>
                <article><h3>Products & Services</h3><p>{products.length} registered item(s)</p></article>
              </section>
              {products.length > 0 && <section className="company-products-preview"><h3>Products & Services</h3><div className="company-product-grid">{products.slice(0, 6).map(product => <article key={product.id}><div className="company-product-image">{product.main_image ? <img src={`http://localhost:8000${product.main_image}`} alt={product.product_name} /> : <span>{product.product_name.slice(0, 1)}</span>}</div><b>{product.product_name}</b><small>{product.category || 'Uncategorized'}</small><strong>{product.price != null ? `${product.currency || ''} ${product.price}` : 'Price on request'}</strong></article>)}</div></section>}
            </>
          )}
        </>
      )}

      {tab === 'Edit' && (
        <form className="company-edit" onSubmit={saveCompany}>
          <section className="company-form-section"><h3>Company Identity</h3><div className="company-logo-editor">
            {Boolean(company.company_logo)
              ? <img src={`http://localhost:8000${String(company.company_logo)}`} alt="Company logo" />
              : <div className="company-logo-placeholder">{String(company.company_name || 'C').slice(0, 2).toUpperCase()}</div>}
            <label className="secondary">Upload Logo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => e.target.files?.[0] && uploadLogo(e.target.files[0])} /></label>
            {pendingLogo && <small>{pendingLogo.name} will upload when you save the profile.</small>}
            {Boolean(company.company_logo) && <button type="button" className="ghost" onClick={removeLogo}>Remove Logo</button>}
          </div><div className="company-fields">
            <label>Company Name *<input required maxLength={150} value={String(company.company_name || '')} onChange={e => setField('company_name', e.target.value)} /></label>
            <label>Brand Name<input maxLength={150} value={String(company.brand_name || '')} onChange={e => setField('brand_name', e.target.value)} /></label>
            <label>Company Website<input type="url" value={String(company.website || '')} onChange={e => setField('website', e.target.value)} /></label>
            <label>Business Email<input type="email" value={String(company.business_email || '')} onChange={e => setField('business_email', e.target.value)} /></label>
            <label>Business Phone<input value={String(company.business_phone || '')} onChange={e => setField('business_phone', e.target.value)} /></label>
            <label>Year Established<input type="number" min={1800} max={new Date().getFullYear()} value={String(company.year_established || '')} onChange={e => setField('year_established', e.target.value)} /></label>
          </div></section>

          <section className="company-form-section"><h3>Company Description</h3><div className="company-fields">
            <label>Short Business Description<textarea maxLength={300} rows={3} value={String(company.short_description || '')} onChange={e => setField('short_description', e.target.value)} /><small>{String(company.short_description || '').length}/300</small></label>
            <label>Detailed Company Biography<textarea maxLength={2000} rows={5} value={String(company.biography || '')} onChange={e => setField('biography', e.target.value)} /><small>{String(company.biography || '').length}/2000</small></label>
            <label>Mission<textarea maxLength={1000} value={String(company.mission || '')} onChange={e => setField('mission', e.target.value)} /></label>
            <label>Vision<textarea maxLength={1000} value={String(company.vision || '')} onChange={e => setField('vision', e.target.value)} /></label>
            <label>Unique Selling Proposition<textarea maxLength={1000} value={String(company.unique_selling_proposition || '')} onChange={e => setField('unique_selling_proposition', e.target.value)} /></label>
            <label>Core Values (comma separated)<input value={(company.core_values as string[] || []).join(', ')} onChange={e => setList('core_values', e.target.value)} /></label>
          </div></section>

          <section className="company-form-section"><h3>Industry & Business</h3><div className="company-fields">
            <label>Primary Industry<OptionPicker options={industries} value={String(company.primary_industry || '')} onChange={value => setField('primary_industry', value)} allowCustom placeholder="Select or enter industry" ariaLabel="Primary industry" /></label>
            <label>Business Niche<input value={String(company.business_niche || '')} onChange={e => setField('business_niche', e.target.value)} /></label>
            <label>Secondary Industries<OptionPicker options={industries} value={(company.secondary_industries as string[] || [])} onChange={value => setField('secondary_industries', value)} multiple allowCustom placeholder="Select or add industries" ariaLabel="Secondary industries" /></label>
            <label>Business Type<OptionPicker options={['Manufacturer','Retailer','Wholesaler','Service Provider','Agency','Startup','Freelancer','Other']} value={String(company.business_type || '')} onChange={value => setField('business_type', value)} allowCustom placeholder="Select type" ariaLabel="Business type" /></label>
            <label>Business Model<OptionPicker options={['B2B','B2C','B2B and B2C','D2C','Marketplace','Subscription-based']} value={String(company.business_model || '')} onChange={value => setField('business_model', value)} allowCustom placeholder="Select model" ariaLabel="Business model" /></label>
          </div></section>

          <section className="company-form-section"><h3>Location & Target Audience</h3><label className="company-check"><input type="checkbox" checked={Boolean(company.is_online_business)} onChange={e => setField('is_online_business', e.target.checked)} /> Online Business – No Physical Location</label><div className="company-fields">
            <label>Country<OptionPicker options={commonCountries} value={String(company.country || '')} onChange={value => setField('country', value)} allowCustom placeholder="Choose or enter a country" ariaLabel="Company country" /></label><label>State / Province<input value={String(company.state || '')} onChange={e => setField('state', e.target.value)} /></label><label>City<input value={String(company.city || '')} onChange={e => setField('city', e.target.value)} /></label><label>Area / District<input value={String(company.area || '')} onChange={e => setField('area', e.target.value)} /></label>
            <label>Complete Address<input value={String(company.address || '')} onChange={e => setField('address', e.target.value)} /></label><label>Postal Code<input value={String(company.postal_code || '')} onChange={e => setField('postal_code', e.target.value)} /></label>
            <label>Operating Regions<OptionPicker options={['Global', 'North America', 'South America', 'Europe', 'Africa', 'Asia', 'Middle East', 'Oceania']} value={(company.operating_regions as string[] || [])} onChange={value => setField('operating_regions', value)} multiple allowCustom placeholder="Select or add regions" ariaLabel="Operating regions" /></label>
            <label>Target Customer Type<OptionPicker options={audienceTypes} value={String(company.target_customer_type || '')} onChange={value => setField('target_customer_type', value)} allowCustom placeholder="Any audience" ariaLabel="Target customer type" /></label>
            <label>Age Groups<OptionPicker options={ageGroups} value={(company.target_age_groups as string[] || [])} onChange={value => setField('target_age_groups', value)} multiple allowCustom placeholder="Select age groups" ariaLabel="Target age groups" /></label>
            <label>Gender<OptionPicker options={genderOptions} value={String(company.target_gender || '')} onChange={value => setField('target_gender', value)} allowCustom placeholder="Not specified" ariaLabel="Target gender" /></label>
            <label>Target Locations<OptionPicker options={['Global Audience', ...commonCountries]} value={(company.target_locations as string[] || [])} onChange={value => setField('target_locations', value)} multiple allowCustom placeholder="Select or enter locations" ariaLabel="Target locations" /></label>
            <label>Customer Interests<OptionPicker options={audienceInterests} value={(company.customer_interests as string[] || [])} onChange={value => setField('customer_interests', value)} multiple allowCustom placeholder="Select interests" ariaLabel="Customer interests" /></label>
            <label>Audience Description<textarea maxLength={1000} value={String(company.audience_description || '')} onChange={e => setField('audience_description', e.target.value)} /></label>
          </div></section>
          <div className="company-save-row"><button className="primary" type="submit">{exists ? 'Save Changes' : 'Create Company Profile'}</button></div>
        </form>
      )}

      {tab === 'Brand Identity' && (
        <section className="company-form-section brand-tab">
          <h3>Brand Identity & Assets</h3>
          <div className="company-fields">
            {['primary','secondary','accent'].map(color => <label key={color}>{color[0].toUpperCase() + color.slice(1)} Brand Color<input type="color" value={String((company.brand_colors as Record<string,string> || {})[color] || '#5148dc')} onChange={e => setField('brand_colors', { ...(company.brand_colors as Record<string,string> || {}), [color]: e.target.value })} /></label>)}
            <label>Brand Font<input value={String(company.brand_font || '')} onChange={e => setField('brand_font', e.target.value)} /></label>
            <label>Brand Personality<OptionPicker options={['Professional','Friendly','Innovative','Trustworthy','Playful','Bold','Elegant','Authentic','Other']} value={(company.brand_personality as string[] || [])} onChange={value => setField('brand_personality', value)} multiple allowCustom placeholder="Select or add personality traits" ariaLabel="Brand personality" /></label>
            <label>Brand Tone of Voice<OptionPicker options={['Professional','Friendly','Persuasive','Inspirational','Informative','Playful','Luxury','Urgent','Other']} value={(company.brand_tone as string[] || [])} onChange={value => setField('brand_tone', value)} multiple allowCustom placeholder="Select or add brand tones" ariaLabel="Brand tone" /></label>
          </div>
          <div className="brand-save-row"><button className="primary" type="button" onClick={() => void saveCompany()}>Save Brand Identity</button></div>
          <div className="brand-assets">
            <h3>Brand Assets</h3>
            {['logo','alternative_logo','banner','guidelines','image'].map(type => <label className="brand-upload" key={type}>{type.replace('_',' ')}<input type="file" accept={type === 'guidelines' ? 'application/pdf' : 'image/png,image/jpeg,image/webp'} onChange={e => e.target.files?.[0] && uploadAsset(e.target.files[0], type)} /></label>)}
            <div className="brand-assets-grid">{assets.map(asset => <article key={asset.id}><b>{asset.asset_name}</b><small>{asset.asset_type}</small><a href={`http://localhost:8000${asset.file_path}`} target="_blank" rel="noreferrer">Open</a><button onClick={async () => { await api.deleteBrandAsset(asset.id); await refresh() }}>Delete</button></article>)}</div>
          </div>
        </section>
      )}

      {tab === 'Products' && (
        <section className="company-products-page">
          <div className="company-products-toolbar"><div><input placeholder="Search products..." value={productSearch} onChange={e => setProductSearch(e.target.value)} /><select value={productCategory} onChange={e => setProductCategory(e.target.value)}><option value="">All categories</option>{categories.map(category => <option key={category}>{category}</option>)}</select></div><button className="primary" onClick={() => { setEditingProduct(null); setShowProductForm(true) }}>Add New Product</button></div>
          {filteredProducts.length === 0 ? <div className="company-empty small"><h3>No products found</h3><p>Add a product or adjust your search.</p></div> : <div className="company-product-grid">{filteredProducts.map(product => <article key={product.id}>
            <div className="company-product-image">{product.main_image ? <img src={`http://localhost:8000${product.main_image}`} alt={product.product_name} /> : <span>{product.product_name.slice(0, 1)}</span>}</div>
            <b>{product.product_name}</b><small>{product.category || 'Uncategorized'} · {product.availability_status || 'Status not set'}</small><strong>{product.price != null ? `${product.currency || ''} ${product.price}` : 'Price on request'}</strong>
            <div className="company-product-actions"><button onClick={() => { setEditingProduct(product); setShowProductForm(true) }}>Edit</button><button onClick={async () => { if (window.confirm('Delete this product?')) { await api.deleteProduct(product.id); await refresh() } }}>Delete</button></div>
          </article>)}</div>}
        </section>
      )}

      {showProductForm && <ProductForm product={editingProduct} onClose={() => setShowProductForm(false)} onSaved={async () => { setShowProductForm(false); await refresh() }} />}
    </main>
  )
}

function ProductForm({ product, onClose, onSaved }: { product: CompanyProduct | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<Record<string, unknown>>({
    product_name: product?.product_name || '',
    category: product?.category || '',
    description: product?.description || '',
    product_type: product?.product_type || 'Physical Product',
    target_market: product?.target_market || '',
    product_positioning: product?.product_positioning || '',
    product_status: product?.product_status || 'Active',
    brand_name: product?.brand_name || '',
    price: product?.price ?? '',
    currency: product?.currency || '',
    discounted_price: product?.discounted_price ?? '',
    price_type: product?.price_type || 'Fixed',
    features: product?.features || [],
    benefits: product?.benefits || [],
    selling_points: product?.selling_points || [],
    variants: product?.variants || [],
    availability_status: product?.availability_status || 'Available',
    purchase_url: product?.purchase_url || '',
  })
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState('')

  function setField(field: string, value: unknown) { setForm(current => ({ ...current, [field]: value })) }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!String(form.category || '').trim()) {
      setError('Product category is required')
      return
    }
    try {
      const payload = { ...form }
      if (!payload.price) delete payload.price
      else payload.price = Number(payload.price)
      if (!payload.discounted_price) delete payload.discounted_price
      else payload.discounted_price = Number(payload.discounted_price)
      if (!payload.purchase_url) delete payload.purchase_url
      const saved = product ? await api.updateProduct(product.id, payload) : await api.createProduct(payload)
      if (files.length) await api.uploadProductImages(saved.id, files)
      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save product')
    }
  }

  return (
    <div className="company-modal-backdrop"><form className="company-modal" onSubmit={submit}>
      <div className="company-modal-header"><h3>{product ? 'Edit Product' : 'Add New Product'}</h3><button type="button" onClick={onClose}>×</button></div>
      {error && <div className="company-message">{error}</div>}
      <div className="company-fields">
        <label>Product Name *<input required maxLength={150} value={String(form.product_name)} onChange={e => setField('product_name', e.target.value)} /></label>
        <label>Category *<OptionPicker options={productCategories} value={String(form.category)} onChange={value => setField('category', value)} allowCustom required placeholder="Choose or enter a category" ariaLabel="Product category" /></label>
        <label>Product Type<OptionPicker options={productTypesByCategory[String(form.category)] || ['Physical Product','Digital Product','Service','Subscription','Other']} value={String(form.product_type)} onChange={value => setField('product_type', value)} allowCustom placeholder="Choose or enter a type" ariaLabel="Product type" /></label>
        <label>Target Market<OptionPicker options={targetMarkets} value={String(form.target_market)} onChange={value => setField('target_market', value)} allowCustom placeholder="Choose target market" ariaLabel="Target market" /></label>
        <label>Product Positioning<OptionPicker options={productPositionings} value={String(form.product_positioning)} onChange={value => setField('product_positioning', value)} allowCustom placeholder="Choose positioning" ariaLabel="Product positioning" /></label>
        <label>Product Status<select value={String(form.product_status)} onChange={e => setField('product_status', e.target.value)}><option>Active</option><option>Draft</option><option>Archived</option></select></label>
        <label>Brand Name<input value={String(form.brand_name)} onChange={e => setField('brand_name', e.target.value)} /></label>
        <label className="company-span">Product Description<textarea maxLength={2000} rows={4} value={String(form.description)} onChange={e => setField('description', e.target.value)} /></label>
        <label>Price<input type="number" min={0} step="0.01" value={String(form.price)} onChange={e => setField('price', e.target.value)} /></label>
        <label>Currency<OptionPicker options={currencyCodes} value={String(form.currency)} onChange={value => setField('currency', String(value).toUpperCase())} allowCustom placeholder="Choose or enter currency" ariaLabel="Product currency" /></label>
        <label>Discounted Price<input type="number" min={0} step="0.01" value={String(form.discounted_price)} onChange={e => setField('discounted_price', e.target.value)} /></label>
        <label>Price Type<select value={String(form.price_type)} onChange={e => setField('price_type', e.target.value)}>{['Fixed','Starting From','Price on Request','Free'].map(type => <option key={type}>{type}</option>)}</select></label>
        <label>Features (comma separated)<input value={(form.features as string[] || []).join(', ')} onChange={e => setField('features', e.target.value.split(',').map(v => v.trim()).filter(Boolean))} /></label>
        <label>Benefits (comma separated)<input value={(form.benefits as string[] || []).join(', ')} onChange={e => setField('benefits', e.target.value.split(',').map(v => v.trim()).filter(Boolean))} /></label>
        <label>Key Selling Points (comma separated)<input value={(form.selling_points as string[] || []).join(', ')} onChange={e => setField('selling_points', e.target.value.split(',').map(v => v.trim()).filter(Boolean))} /></label>
        <label>Availability<select value={String(form.availability_status)} onChange={e => setField('availability_status', e.target.value)}>{['Available','Out of Stock','Pre-order','Discontinued'].map(type => <option key={type}>{type}</option>)}</select></label>
        <label>Purchase URL<input type="url" value={String(form.purchase_url)} onChange={e => setField('purchase_url', e.target.value)} /></label>
        <label>Product Images<input type="file" multiple accept="image/png,image/jpeg,image/webp" onChange={e => setFiles(Array.from(e.target.files || []))} /></label>
      </div>
      <div className="company-modal-actions"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button className="primary" type="submit">{product ? 'Save Changes' : 'Add Product'}</button></div>
    </form></div>
  )
}
