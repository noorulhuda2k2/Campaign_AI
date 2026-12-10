import { useCallback, useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react'
import { api, assetUrl, type CompanyProduct, type CompanyProfile, type ProductStatistics } from './api'
import { OptionPicker } from './components/ui/option-picker'
import { ageGroups, audienceInterests, audienceTypes, commonCountries, creativeTones, currencyCodes, genderOptions, productCategories, productPositionings, productTypesByCategory, targetMarkets } from './lib/form-options'
import './ProductManagement.css'

type ImageKind = 'main' | 'gallery' | 'packaging' | 'lifestyle' | 'demonstration'
type FormData = Record<string, unknown>

const imageKinds: { id: ImageKind; label: string }[] = [
  { id: 'main', label: 'Main product image' },
  { id: 'gallery', label: 'Gallery images' },
  { id: 'packaging', label: 'Packaging images' },
  { id: 'lifestyle', label: 'Lifestyle images' },
  { id: 'demonstration', label: 'Demonstration images' },
]
const formSections = ['Basic information', 'Images & media', 'Pricing & inventory', 'Specifications', 'Marketing', 'Skincare', 'Usage', 'SEO']
const emptyStats: ProductStatistics = {
  total_products: 0,
  active_products: 0,
  draft_products: 0,
  out_of_stock_products: 0,
  total_categories: 0,
}
const text = (value: unknown) => value == null ? '' : String(value)
const recordOf = (value: unknown): FormData =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as FormData : {}
const stringArray = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

function createForm(product: CompanyProduct | null, company: CompanyProfile): FormData {
  const defaults: FormData = {
    product_name: '',
    slug: '',
    sku: '',
    brand_name: company.brand_name || '',
    category: '',
    subcategory: '',
    product_type: 'Physical Product',
    target_market: '',
    product_positioning: '',
    short_description: '',
    description: '',
    product_status: 'Active',
    price: '',
    discounted_price: '',
    currency: 'USD',
    cost_price: '',
    stock_quantity: 0,
    stock_status: 'In Stock',
    min_order_quantity: 1,
    max_order_quantity: '',
    price_type: 'Fixed',
    availability_status: 'Available',
    purchase_url: '',
    features: [],
    benefits: [],
    selling_points: [],
    variants: [],
    specifications: {
      size: '', weight: '', dimensions: '', material: '', color: '', texture: '',
      packaging_type: '', country_of_origin: '', manufacturing_information: '',
      expiry_date: '', shelf_life: '', custom_fields: [],
    },
    marketing_information: {
      primary_benefit: '', secondary_benefits: [], key_features: [], usp: '',
      target_audience: [], target_age_groups: [], target_gender: '',
      customer_pain_points: [], problems_solved: [], differentiation: '',
      main_marketing_message: '', call_to_action: '', keywords: [], marketing_tone: [],
    },
    skincare_information: {
      skin_type_compatibility: [], skin_concerns: [], active_ingredients: [],
      ingredient_concentration: '', spf_rating: '', formulation: '',
      fragrance_information: '', dermatologically_tested: false,
      suitable_usage_time: '', application_instructions: '', precautions: [],
      product_claims: [], certifications: [],
    },
    usage_information: {
      how_to_use: '', recommended_frequency: '', best_time_to_use: '',
      instructions: [], storage_instructions: '', warnings_and_precautions: '',
      product_care_instructions: '',
    },
    seo_information: {
      seo_title: '', meta_description: '', product_url: '', search_keywords: [],
      social_sharing_image: '', website_product_link: '',
    },
  }
  if (!product) return defaults
  const merged: FormData = { ...defaults, ...product }
  for (const key of ['specifications', 'marketing_information', 'skincare_information', 'usage_information', 'seo_information']) {
    merged[key] = { ...recordOf(defaults[key]), ...recordOf(product[key]) }
  }
  return merged
}

export default function ProductManagementPage({ onOpenCompanyProfile, onAddToCampaign }: {
  onOpenCompanyProfile: () => void
  onAddToCampaign: (product: CompanyProduct) => void
}) {
  const [company, setCompany] = useState<CompanyProfile | null>(null)
  const [products, setProducts] = useState<CompanyProduct[]>([])
  const [stats, setStats] = useState<ProductStatistics>(emptyStats)
  const [matchingCount, setMatchingCount] = useState(0)
  const [categories, setCategories] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [stockStatus, setStockStatus] = useState('')
  const [sort, setSort] = useState('updated_desc')
  const [offset, setOffset] = useState(0)
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState<CompanyProduct | null | undefined>(undefined)
  const [viewing, setViewing] = useState<CompanyProduct | null>(null)
  const pageSize = 12

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const currentCompany = await api.getCompany() as CompanyProfile
      setCompany(currentCompany)
      const params = {
        q: search.trim() || undefined,
        category: category || undefined,
        product_status: status || undefined,
        stock_status: stockStatus || undefined,
        sort,
        offset,
        limit: pageSize,
      }
      const [productList, productStats, categoryResult, countResult] = await Promise.all([
        api.listProducts(params) as Promise<CompanyProduct[]>,
        api.productStatistics() as Promise<ProductStatistics>,
        api.productCategories() as Promise<{ categories: string[] }>,
        api.productCount(params) as Promise<{ total: number }>,
      ])
      setProducts(productList)
      setStats(productStats)
      setCategories(categoryResult.categories)
      setMatchingCount(countResult.total)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load products')
      setCompany(null)
      setProducts([])
    } finally {
      setLoading(false)
    }
  }, [search, category, status, stockStatus, sort, offset])

  useEffect(() => { void Promise.resolve().then(refresh) }, [refresh])

  async function removeProduct(product: CompanyProduct) {
    if (!window.confirm(`Delete "${product.product_name}"? This will permanently remove its images too.`)) return
    try {
      await api.deleteProduct(product.id)
      setNotice('Product deleted')
      if (products.length === 1 && offset > 0) setOffset(current => Math.max(0, current - pageSize))
      else await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete product')
    }
  }

  async function duplicateProduct(product: CompanyProduct) {
    try {
      await api.duplicateProduct(product.id)
      setNotice('Product duplicated as a draft')
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not duplicate product')
    }
  }

  const categoryOptions = useMemo(() => [...new Set([...categories, ...products.map(item => item.category).filter((value): value is string => Boolean(value))])].sort(), [categories, products])

  if (loading && !company) return <main className="product-page"><div className="product-loading">Loading product catalog...</div></main>
  if (!company) return (
    <main className="product-page">
      <header className="product-heading"><div><h1>Product Management</h1><p>Manage your products, organize your catalog, and prepare them for AI-powered campaigns.</p></div></header>
      {error && <div className="product-alert error">{error}</div>}
      <section className="product-empty"><h2>Create a company profile first</h2><p>Products are securely associated with your company profile.</p><button className="primary" onClick={onOpenCompanyProfile}>Open Company Profile</button></section>
    </main>
  )

  return (
    <main className="product-page">
      <header className="product-heading">
        <div><h1>Product Management</h1><p>Manage your products, organize your catalog, and prepare your products for AI-powered marketing campaigns.</p></div>
        <button className="primary" onClick={() => setEditing(null)}>+ Add New Product</button>
      </header>
      {error && <div className="product-alert error" role="alert">{error}</div>}
      {notice && <div className="product-alert success" role="status">{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification">×</button></div>}

      <section className="product-company-context">
        {company.company_logo
          ? <img src={assetUrl(company.company_logo)} alt={`${company.company_name} logo`} />
          : <span className="product-company-placeholder">{company.company_name.slice(0, 1).toUpperCase()}</span>}
          <div><strong>{company.company_name}</strong><span>{text(company.brand_name || 'Brand not set')} · {text(company.primary_industry || company.business_niche || 'Industry not set')}</span></div>
        {company.website && <a href={company.website} target="_blank" rel="noreferrer">Company website</a>}
      </section>

      <section className="product-stat-grid" aria-label="Product statistics">
        <StatCard label="Total Products" value={stats.total_products} />
        <StatCard label="Active Products" value={stats.active_products} />
        <StatCard label="Draft Products" value={stats.draft_products} />
        <StatCard label="Out of Stock" value={stats.out_of_stock_products} />
        <StatCard label="Categories" value={stats.total_categories} />
      </section>

      <section className="product-catalog">
        <div className="product-catalog-toolbar">
          <div className="product-filter-row">
            <input aria-label="Search products" placeholder="Search products..." value={search} onChange={event => { setOffset(0); setSearch(event.target.value) }} />
            <select aria-label="Filter by category" value={category} onChange={event => { setOffset(0); setCategory(event.target.value) }}>
              <option value="">All categories</option>{categoryOptions.map(item => <option key={item}>{item}</option>)}
            </select>
            <select aria-label="Filter by product status" value={status} onChange={event => { setOffset(0); setStatus(event.target.value) }}>
              <option value="">All statuses</option><option>Active</option><option>Draft</option><option>Archived</option>
            </select>
            <select aria-label="Filter by stock status" value={stockStatus} onChange={event => { setOffset(0); setStockStatus(event.target.value) }}>
              <option value="">All stock</option><option>In Stock</option><option>Low Stock</option><option>Out of Stock</option><option>Made to Order</option><option>Preorder</option>
            </select>
            <select aria-label="Sort products" value={sort} onChange={event => { setOffset(0); setSort(event.target.value) }}>
              <option value="updated_desc">Recently updated</option><option value="created_desc">Newest</option><option value="created_asc">Oldest</option>
              <option value="name_asc">Name A–Z</option><option value="name_desc">Name Z–A</option><option value="price_asc">Price low–high</option><option value="price_desc">Price high–low</option>
            </select>
          </div>
          <div className="product-view-toggle" aria-label="Product display mode">
            <button className={view === 'grid' ? 'selected' : ''} onClick={() => setView('grid')}>Grid</button>
            <button className={view === 'list' ? 'selected' : ''} onClick={() => setView('list')}>List</button>
          </div>
        </div>

        {loading ? <div className="product-loading">Updating catalog...</div> : products.length === 0 ? (
          <div className="product-empty"><h2>{search || category || status || stockStatus ? 'No matching products' : 'Your catalog is empty'}</h2><p>{search || category || status || stockStatus ? 'Try adjusting your search or filters.' : 'Add your first product to start building your marketing catalog.'}</p>{!search && !category && !status && !stockStatus && <button className="primary" onClick={() => setEditing(null)}>Add your first product</button>}</div>
        ) : (
          <div className={`product-card-grid ${view === 'list' ? 'list-view' : ''}`}>
            {products.map(product => <ProductCard key={product.id} product={product} onView={() => setViewing(product)} onEdit={() => setEditing(product)} onDelete={() => void removeProduct(product)} onDuplicate={() => void duplicateProduct(product)} onAddToCampaign={() => onAddToCampaign(product)} />)}
          </div>
        )}
        <div className="product-pagination">
          <span>Showing {products.length ? offset + 1 : 0}–{offset + products.length} of {matchingCount}</span>
          <div><button disabled={offset === 0 || loading} onClick={() => setOffset(current => Math.max(0, current - pageSize))}>Previous</button><button disabled={products.length < pageSize || loading} onClick={() => setOffset(current => current + pageSize)}>Next</button></div>
        </div>
      </section>

      {editing !== undefined && <ProductEditor product={editing} company={company} categories={categoryOptions} onClose={() => setEditing(undefined)} onSaved={async () => { setEditing(undefined); setNotice('Product saved successfully'); setOffset(0); await refresh() }} />}
      {viewing && <ProductDetails product={viewing} onClose={() => setViewing(null)} onEdit={() => { setViewing(null); setEditing(viewing) }} onDelete={() => { setViewing(null); void removeProduct(viewing) }} />}
    </main>
  )
}

function StatCard({ label, value }: { label: string; value: number }) {
  return <article className="product-stat-card"><span>{label}</span><strong>{value}</strong></article>
}

function ProductCard({ product, onView, onEdit, onDelete, onDuplicate, onAddToCampaign }: {
  product: CompanyProduct
  onView: () => void
  onEdit: () => void
  onDelete: () => void
  onDuplicate: () => void
  onAddToCampaign: () => void
}) {
  return (
    <article className="product-card">
      <button className="product-card-image" onClick={onView} aria-label={`View ${product.product_name}`}>
        {product.main_image ? <img src={assetUrl(product.main_image)} alt={product.product_name} /> : <span>{product.product_name.slice(0, 1).toUpperCase()}</span>}
      </button>
      <div className="product-card-content">
        <div className="product-card-title"><h3>{product.product_name}</h3><span className={`product-status status-${text(product.product_status).toLowerCase()}`}>{product.product_status || 'Active'}</span></div>
        <p>{product.short_description || product.description || 'No description added.'}</p>
        <div className="product-card-meta"><span>{product.category || 'Uncategorized'}{product.brand_name ? ` · ${product.brand_name}` : ''}</span><span className={`stock-status stock-${text(product.stock_status).toLowerCase().replaceAll(' ', '-')}`}>{product.stock_status || product.availability_status || 'In Stock'}</span></div>
        <div className="product-card-price">{product.discounted_price != null ? <><del>{product.currency || ''} {product.price}</del><strong>{product.currency || ''} {product.discounted_price}</strong></> : <strong>{product.price != null ? `${product.currency || ''} ${product.price}` : 'Price on request'}</strong>}</div>
        <small>Updated {product.updated_at ? new Date(product.updated_at).toLocaleDateString() : 'recently'}</small>
        <div className="product-card-actions"><button onClick={onView}>View Details</button><button onClick={onEdit}>Edit</button><button onClick={onDuplicate}>Duplicate</button><button onClick={onAddToCampaign}>Add to Campaign</button><button className="danger-text" onClick={onDelete}>Delete</button></div>
      </div>
    </article>
  )
}

function ProductEditor({ product, company, categories, onClose, onSaved }: {
  product: CompanyProduct | null
  company: CompanyProfile
  categories: string[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [form, setForm] = useState<FormData>(() => createForm(product, company))
  const [section, setSection] = useState(formSections[0])
  const [pendingImages, setPendingImages] = useState<Record<ImageKind, File[]>>({ main: [], gallery: [], packaging: [], lifestyle: [], demonstration: [] })
  const [deletedImages, setDeletedImages] = useState<number[]>([])
  const [savedProduct, setSavedProduct] = useState<CompanyProduct | null>(product)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState(0)
  const [progressText, setProgressText] = useState('')
  const skincareCategory = ['skincare', 'beauty', 'cosmetics'].some(value => text(form.category).toLowerCase().includes(value))
  const existingImages = savedProduct?.images || product?.images || []

  function setField(key: string, value: unknown) {
    setForm(current => ({ ...current, [key]: value }))
  }
  function setGroup(group: string, key: string, value: unknown) {
    setForm(current => ({ ...current, [group]: { ...recordOf(current[group]), [key]: value } }))
  }
  function value(key: string) { return text(form[key]) }
  function groupValue(group: string, key: string) { return text(recordOf(form[group])[key]) }
  function groupList(group: string, key: string) { return stringArray(recordOf(form[group])[key]) }

  function handleProductName(name: string) {
    setForm(current => ({
      ...current,
      product_name: name,
      ...(current.slug_manually_edited ? {} : { slug: name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }),
    }))
  }

  function selectFiles(kind: ImageKind, fileList: FileList | null) {
    const files = Array.from(fileList || [])
    const validTypes = ['image/jpeg', 'image/png', 'image/webp']
    const invalid = files.find(file => !validTypes.includes(file.type) || file.size > 5 * 1024 * 1024)
    if (invalid) {
      setError(`${invalid.name}: choose JPG, PNG, or WEBP up to 5 MB.`)
      return
    }
    if (kind === 'main' && files.length > 1) {
      setError('Choose one main product image.')
      return
    }
    setError('')
    if (kind === 'main' && files.length) {
      const oldMainIds = existingImages.filter(image => image.image_type === 'main').map(image => image.id)
      setDeletedImages(current => [...new Set([...current, ...oldMainIds])])
    }
    setPendingImages(current => ({ ...current, [kind]: files }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!value('product_name').trim()) return setError('Product name is required.')
    if (!value('category').trim()) return setError('Product category is required.')
    if (form.price !== '' && form.price != null && Number(form.price) < 0) return setError('Regular price cannot be negative.')
    if (form.discounted_price !== '' && form.discounted_price != null && Number(form.discounted_price) < 0) return setError('Sale price cannot be negative.')
    if (form.discounted_price !== '' && form.discounted_price != null && form.price !== '' && Number(form.discounted_price) > Number(form.price)) return setError('Sale price cannot exceed regular price.')
    if (Number(form.stock_quantity) < 0) return setError('Stock quantity cannot be negative.')

    setSaving(true)
    setProgress(0)
    try {
      const payload: FormData = { ...form }
      for (const key of ['slug_manually_edited','id','company_id','images','main_image','created_at','updated_at']) delete payload[key]
      payload.product_name = value('product_name').trim()
      payload.slug = value('slug').trim() || null
      payload.sku = value('sku').trim() || null
      payload.category = value('category').trim()
      payload.brand_name = value('brand_name').trim() || company.brand_name || null
      payload.price = value('price') ? Number(value('price')) : null
      payload.discounted_price = value('discounted_price') ? Number(value('discounted_price')) : null
      payload.cost_price = value('cost_price') ? Number(value('cost_price')) : null
      payload.stock_quantity = Number(value('stock_quantity') || 0)
      payload.min_order_quantity = Number(value('min_order_quantity') || 1)
      payload.max_order_quantity = value('max_order_quantity') ? Number(value('max_order_quantity')) : null
      payload.purchase_url = value('purchase_url').trim() || null
      let saved = savedProduct
        ? await api.updateProduct(savedProduct.id, payload) as CompanyProduct
        : await api.createProduct(payload) as CompanyProduct
      setSavedProduct(saved)

      const uploadKinds = imageKinds.filter(item => pendingImages[item.id].length)
      const tasks = deletedImages.length + uploadKinds.length
      let completed = 0
      for (const imageId of deletedImages) {
        await api.deleteProductImage(saved.id, imageId)
        setDeletedImages(current => current.filter(id => id !== imageId))
        completed += 1
        setProgress(Math.round(completed / Math.max(tasks, 1) * 100))
        setProgressText('Removing selected images')
      }
      for (const kind of uploadKinds) {
        setProgressText(`Uploading ${kind.label.toLowerCase()}`)
        await api.uploadProductImages(saved.id, pendingImages[kind.id], kind.id)
        setPendingImages(current => ({ ...current, [kind.id]: [] }))
        completed += 1
        setProgress(Math.round(completed / Math.max(tasks, 1) * 100))
      }
      if (tasks) {
        saved = await api.getProduct(saved.id) as CompanyProduct
        setSavedProduct(saved)
      }
      await onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save product')
    } finally {
      setSaving(false)
      setProgressText('')
    }
  }

  return (
    <div className="product-modal-backdrop">
      <form className="product-editor" onSubmit={submit}>
        <header className="product-editor-header"><div><h2>{savedProduct ? 'Edit Product' : 'Add Product'}</h2><p>{company.company_name} · changes save to this company catalog</p></div><button type="button" className="icon-close" onClick={onClose} aria-label="Close">×</button></header>
        <nav className="product-form-tabs" aria-label="Product form sections">{formSections.map((item, index) => <button type="button" className={section === item ? 'active' : ''} key={item} onClick={() => setSection(item)}><span>{index + 1}</span>{item}</button>)}</nav>
        {error && <div className="product-alert error" role="alert">{error}</div>}
        {saving && <div className="product-upload-progress"><div><span style={{ width: `${progress}%` }} /></div><small>{progressText || 'Saving product'}{progress > 0 ? ` · ${progress}%` : ''}</small></div>}

        <div className="product-form-content">
          {section === 'Basic information' && <section className="product-form-section">
            <h3>Basic product information</h3><div className="product-form-grid">
              <label>Product name *<input required maxLength={150} value={value('product_name')} onChange={event => handleProductName(event.target.value)} /></label>
              <label>Product slug<input value={value('slug')} onChange={event => setForm(current => ({ ...current, slug: event.target.value, slug_manually_edited: true }))} /></label>
              <label>Product SKU<input maxLength={100} value={value('sku')} onChange={event => setField('sku', event.target.value)} /></label>
              <label>Brand<input value={value('brand_name')} onChange={event => setField('brand_name', event.target.value)} /></label>
              <label>Category *<OptionPicker options={[...new Set([...productCategories, ...categories])]} value={value('category')} onChange={selected => setField('category', selected)} placeholder="Choose or enter a category" allowCustom required ariaLabel="Product category" /></label>
              <label>Subcategory<input value={value('subcategory')} onChange={event => setField('subcategory', event.target.value)} /></label>
              <label>Product type<OptionPicker options={productTypesByCategory[value('category')] || ['Physical Product','Digital Product','Service','Subscription','Other']} value={value('product_type')} onChange={selected => setField('product_type', selected)} allowCustom placeholder="Choose or enter product type" ariaLabel="Product type" /></label>
              <label>Target market<OptionPicker options={targetMarkets} value={value('target_market')} onChange={selected => setField('target_market', selected)} allowCustom placeholder="Choose target market" ariaLabel="Target market" /></label>
              <label>Product positioning<OptionPicker options={productPositionings} value={value('product_positioning')} onChange={selected => setField('product_positioning', selected)} allowCustom placeholder="Choose positioning" ariaLabel="Product positioning" /></label>
              <label>Status<select value={value('product_status')} onChange={event => setField('product_status', event.target.value)}><option>Active</option><option>Draft</option><option>Archived</option></select></label>
              <label className="wide-field">Short description<textarea maxLength={500} rows={2} value={value('short_description')} onChange={event => setField('short_description', event.target.value)} /></label>
              <label className="wide-field">Full description<textarea maxLength={2000} rows={5} value={value('description')} onChange={event => setField('description', event.target.value)} /></label>
            </div>
          </section>}

          {section === 'Images & media' && <section className="product-form-section">
            <h3>Product images and media</h3><p className="product-muted">Images are uploaded to the backend and stored as product media references.</p>
            <div className="product-media-groups">{imageKinds.map(kind => {
              const saved = existingImages.filter(image => image.image_type === kind.id && !deletedImages.includes(image.id))
              const pending = pendingImages[kind.id]
              return <article className="product-media-group" key={kind.id}>
                <h4>{kind.label}{kind.id === 'main' ? ' *' : ''}</h4>
                <div className="product-media-preview">
                  {kind.id === 'main' && pending[0] && <FilePreview file={pending[0]} />}
                  {saved.map(image => <figure key={image.id}><img src={assetUrl(image.image_path)} alt={`${product?.product_name || 'Product'} ${kind.label}`} /><button type="button" onClick={() => setDeletedImages(current => [...current, image.id])}>Remove</button></figure>)}
                  {kind.id !== 'main' && pending.map((file, index) => <FilePreview file={file} key={`${file.name}-${index}`} />)}
                  {!saved.length && !pending.length && <span className="product-image-placeholder">Image preview</span>}
                </div>
                <label className="product-file-button">{kind.id === 'main' ? 'Choose main image' : `Add ${kind.label.toLowerCase()}`}<input type="file" multiple={kind.id !== 'main'} accept="image/jpeg,image/png,image/webp" onChange={event => selectFiles(kind.id, event.currentTarget.files)} /></label>
                <small>JPG, PNG, or WEBP · maximum 5 MB each</small>
              </article>
            })}</div>
          </section>}

          {section === 'Pricing & inventory' && <section className="product-form-section">
            <h3>Pricing and inventory</h3><div className="product-form-grid">
              <label>Regular price<input type="number" min="0" step="0.01" value={value('price')} onChange={event => setField('price', event.target.value)} /></label>
              <label>Sale price<input type="number" min="0" step="0.01" value={value('discounted_price')} onChange={event => setField('discounted_price', event.target.value)} /></label>
              <label>Currency<OptionPicker options={currencyCodes} value={value('currency')} onChange={selected => setField('currency', String(selected).toUpperCase())} allowCustom placeholder="Choose or enter currency" ariaLabel="Product currency" /></label>
              <label>Cost price (private)<input type="number" min="0" step="0.01" value={value('cost_price')} onChange={event => setField('cost_price', event.target.value)} /></label>
              <label>Stock quantity<input type="number" min="0" step="1" value={value('stock_quantity')} onChange={event => setField('stock_quantity', event.target.value)} /></label>
              <label>Stock status<select value={value('stock_status')} onChange={event => setField('stock_status', event.target.value)}>{['In Stock','Low Stock','Out of Stock','Made to Order','Preorder'].map(item => <option key={item}>{item}</option>)}</select></label>
              <label>Minimum order quantity<input type="number" min="1" step="1" value={value('min_order_quantity')} onChange={event => setField('min_order_quantity', event.target.value)} /></label>
              <label>Maximum order quantity<input type="number" min="1" step="1" value={value('max_order_quantity')} onChange={event => setField('max_order_quantity', event.target.value)} /></label>
              <label>Price type<select value={value('price_type')} onChange={event => setField('price_type', event.target.value)}>{['Fixed','Starting From','Price on Request','Free'].map(item => <option key={item}>{item}</option>)}</select></label>
              <label>Availability<select value={value('availability_status')} onChange={event => setField('availability_status', event.target.value)}>{['Available','Out of Stock','Pre-order','Discontinued'].map(item => <option key={item}>{item}</option>)}</select></label>
              <label className="wide-field">Website product link<input type="url" value={value('purchase_url')} onChange={event => setField('purchase_url', event.target.value)} placeholder="https://" /></label>
            </div>
            {value('price') !== '' && value('discounted_price') !== '' && Number(value('price')) > 0 && <p className="product-discount">Discount: {Math.round((1 - Number(value('discounted_price')) / Number(value('price'))) * 100)}%</p>}
          </section>}

          {section === 'Specifications' && <section className="product-form-section">
            <h3>Product specifications</h3><div className="product-form-grid">
              {[
                ['size','Size'],['weight','Weight'],['dimensions','Dimensions'],['material','Material or ingredients'],
                ['color','Color'],['texture','Texture'],['packaging_type','Packaging type'],
                ['manufacturing_information','Manufacturing information'],['expiry_date','Expiry date'],['shelf_life','Shelf life'],
              ].map(([key,label]) => <label key={key}>{label}<input value={groupValue('specifications', key)} onChange={event => setGroup('specifications', key, event.target.value)} /></label>)}
              <label>Country of origin<OptionPicker options={commonCountries} value={groupValue('specifications','country_of_origin')} onChange={selected => setGroup('specifications','country_of_origin',selected)} allowCustom placeholder="Choose or enter country" ariaLabel="Country of origin" /></label>
            </div>
            <h4>Custom specifications</h4>
            <KeyValueEditor value={recordOf(form.specifications).custom_fields} onChange={value => setGroup('specifications', 'custom_fields', value)} />
          </section>}

          {section === 'Marketing' && <section className="product-form-section">
            <h3>Marketing information</h3><div className="product-form-grid">
              <label>Primary product benefit<input value={groupValue('marketing_information','primary_benefit')} onChange={event => setGroup('marketing_information','primary_benefit',event.target.value)} /></label>
              <label>Unique selling proposition<textarea rows={2} value={groupValue('marketing_information','usp')} onChange={event => setGroup('marketing_information','usp',event.target.value)} /></label>
              <label>Target gender<OptionPicker options={genderOptions} value={groupValue('marketing_information','target_gender')} onChange={selected => setGroup('marketing_information','target_gender',selected)} allowCustom placeholder="Choose gender" ariaLabel="Target gender" /></label>
              <label>Product differentiation<textarea rows={2} value={groupValue('marketing_information','differentiation')} onChange={event => setGroup('marketing_information','differentiation',event.target.value)} /></label>
              <label className="wide-field">Main marketing message<textarea rows={3} value={groupValue('marketing_information','main_marketing_message')} onChange={event => setGroup('marketing_information','main_marketing_message',event.target.value)} /></label>
              <label>Recommended call to action<input value={groupValue('marketing_information','call_to_action')} onChange={event => setGroup('marketing_information','call_to_action',event.target.value)} /></label>
            </div>
            <StringListEditor label="Secondary benefits" value={groupList('marketing_information','secondary_benefits')} onChange={value => setGroup('marketing_information','secondary_benefits',value)} />
            <label className="product-form-choice">Marketing tone<OptionPicker options={creativeTones.filter(item => item !== 'Custom')} value={groupList('marketing_information','marketing_tone')} onChange={value => setGroup('marketing_information','marketing_tone',value)} multiple allowCustom placeholder="Select marketing tones" ariaLabel="Marketing tone" /></label>
            <StringListEditor label="Key features" value={stringArray(form.features)} onChange={value => setField('features',value)} />
            <StringListEditor label="Product benefits" value={stringArray(form.benefits)} onChange={value => setField('benefits',value)} />
            <StringListEditor label="Key selling points" value={stringArray(form.selling_points)} onChange={value => setField('selling_points',value)} />
            <label className="product-form-choice">Target audience type<OptionPicker options={audienceTypes} value={groupList('marketing_information','target_audience')} onChange={value => setGroup('marketing_information','target_audience',value)} multiple allowCustom placeholder="Select audience types" ariaLabel="Target audience type" /></label>
            <label className="product-form-choice">Target age groups<OptionPicker options={ageGroups} value={groupList('marketing_information','target_age_groups')} onChange={value => setGroup('marketing_information','target_age_groups',value)} multiple allowCustom placeholder="Select age groups" ariaLabel="Target age groups" /></label>
            <label className="product-form-choice">Customer interests<OptionPicker options={audienceInterests} value={groupList('marketing_information','customer_interests')} onChange={value => setGroup('marketing_information','customer_interests',value)} multiple allowCustom placeholder="Select interests" ariaLabel="Customer interests" /></label>
            <StringListEditor label="Customer pain points" value={groupList('marketing_information','customer_pain_points')} onChange={value => setGroup('marketing_information','customer_pain_points',value)} />
            <StringListEditor label="Problems solved" value={groupList('marketing_information','problems_solved')} onChange={value => setGroup('marketing_information','problems_solved',value)} />
            <StringListEditor label="Product keywords" value={groupList('marketing_information','keywords')} onChange={value => setGroup('marketing_information','keywords',value)} />
          </section>}

          {section === 'Skincare' && <section className="product-form-section">
            {!skincareCategory ? <div className="product-conditional-note">Skincare fields appear when the product category is Beauty, Cosmetics, or Skincare.</div> : <>
              <h3>Skincare and beauty details</h3><div className="product-form-grid">
                <label>Ingredient concentration<input value={groupValue('skincare_information','ingredient_concentration')} onChange={event => setGroup('skincare_information','ingredient_concentration',event.target.value)} /></label>
                <label>SPF rating<input value={groupValue('skincare_information','spf_rating')} onChange={event => setGroup('skincare_information','spf_rating',event.target.value)} /></label>
                <label>Product formulation<input value={groupValue('skincare_information','formulation')} onChange={event => setGroup('skincare_information','formulation',event.target.value)} /></label>
                <label>Fragrance information<input value={groupValue('skincare_information','fragrance_information')} onChange={event => setGroup('skincare_information','fragrance_information',event.target.value)} /></label>
                <label>Suitable usage time<input value={groupValue('skincare_information','suitable_usage_time')} onChange={event => setGroup('skincare_information','suitable_usage_time',event.target.value)} /></label>
                <label>Dermatologically tested<select value={String(Boolean(recordOf(form.skincare_information).dermatologically_tested))} onChange={event => setGroup('skincare_information','dermatologically_tested',event.target.value === 'true')}><option value="false">Not specified</option><option value="true">Yes</option></select></label>
                <label className="wide-field">Application instructions<textarea rows={3} value={groupValue('skincare_information','application_instructions')} onChange={event => setGroup('skincare_information','application_instructions',event.target.value)} /></label>
              </div>
              <label className="product-form-choice">Compatible skin types<OptionPicker options={['Normal','Oily','Dry','Combination','Sensitive','All Skin Types']} value={groupList('skincare_information','skin_type_compatibility')} onChange={value => setGroup('skincare_information','skin_type_compatibility',value)} multiple allowCustom placeholder="Select skin types" ariaLabel="Compatible skin types" /></label>
              <label className="product-form-choice">Skin concerns<OptionPicker options={['Acne','Dryness','Hyperpigmentation','Uneven Skin Tone','Fine Lines','Dullness','Excess Oil','Dehydration']} value={groupList('skincare_information','skin_concerns')} onChange={value => setGroup('skincare_information','skin_concerns',value)} multiple allowCustom placeholder="Select skin concerns" ariaLabel="Skin concerns" /></label>
              <StringListEditor label="Active ingredients" value={groupList('skincare_information','active_ingredients')} onChange={value => setGroup('skincare_information','active_ingredients',value)} />
              <StringListEditor label="Precautions" value={groupList('skincare_information','precautions')} onChange={value => setGroup('skincare_information','precautions',value)} />
              <StringListEditor label="Product claims" value={groupList('skincare_information','product_claims')} onChange={value => setGroup('skincare_information','product_claims',value)} />
              <StringListEditor label="Certifications" value={groupList('skincare_information','certifications')} onChange={value => setGroup('skincare_information','certifications',value)} />
            </>}
          </section>}

          {section === 'Usage' && <section className="product-form-section">
            <h3>Usage and care instructions</h3><div className="product-form-grid">
              <label>How to use<textarea rows={4} value={groupValue('usage_information','how_to_use')} onChange={event => setGroup('usage_information','how_to_use',event.target.value)} /></label>
              <label>Recommended frequency<OptionPicker options={['Daily','Once daily','Twice daily','Weekly','As needed','Use as directed']} value={groupValue('usage_information','recommended_frequency')} onChange={selected => setGroup('usage_information','recommended_frequency',selected)} allowCustom placeholder="Choose or enter frequency" ariaLabel="Recommended frequency" /></label>
              <label>Best time to use<OptionPicker options={['Morning','Evening','Morning & Evening','Any time','As needed']} value={groupValue('usage_information','best_time_to_use')} onChange={selected => setGroup('usage_information','best_time_to_use',selected)} allowCustom placeholder="Choose or enter time" ariaLabel="Best time to use" /></label>
              <label>Storage instructions<textarea rows={3} value={groupValue('usage_information','storage_instructions')} onChange={event => setGroup('usage_information','storage_instructions',event.target.value)} /></label>
              <label>Warnings and precautions<textarea rows={3} value={groupValue('usage_information','warnings_and_precautions')} onChange={event => setGroup('usage_information','warnings_and_precautions',event.target.value)} /></label>
              <label>Product care instructions<textarea rows={3} value={groupValue('usage_information','product_care_instructions')} onChange={event => setGroup('usage_information','product_care_instructions',event.target.value)} /></label>
            </div>
            <StringListEditor label="Ordered usage instructions" value={groupList('usage_information','instructions')} onChange={value => setGroup('usage_information','instructions',value)} />
          </section>}

          {section === 'SEO' && <section className="product-form-section">
            <h3>SEO and online information</h3><div className="product-form-grid">
              <label>SEO title<input maxLength={200} value={groupValue('seo_information','seo_title')} onChange={event => setGroup('seo_information','seo_title',event.target.value)} /></label>
              <label>Product URL<input type="url" value={groupValue('seo_information','product_url')} onChange={event => setGroup('seo_information','product_url',event.target.value)} /></label>
              <label className="wide-field">Meta description<textarea maxLength={500} rows={3} value={groupValue('seo_information','meta_description')} onChange={event => setGroup('seo_information','meta_description',event.target.value)} /></label>
              <label>Social sharing image URL<input type="url" value={groupValue('seo_information','social_sharing_image')} onChange={event => setGroup('seo_information','social_sharing_image',event.target.value)} /></label>
              <label>Website product link<input type="url" value={groupValue('seo_information','website_product_link')} onChange={event => setGroup('seo_information','website_product_link',event.target.value)} /></label>
            </div>
            <StringListEditor label="Search keywords" value={groupList('seo_information','search_keywords')} onChange={value => setGroup('seo_information','search_keywords',value)} />
          </section>}
        </div>

        <footer className="product-editor-footer"><button type="button" className="secondary" disabled={saving} onClick={onClose}>Cancel</button><div>{formSections.indexOf(section) > 0 && <button type="button" className="secondary" disabled={saving} onClick={() => setSection(formSections[formSections.indexOf(section) - 1])}>Previous</button>}{formSections.indexOf(section) < formSections.length - 1 && <button type="button" className="secondary" disabled={saving} onClick={() => setSection(formSections[formSections.indexOf(section) + 1])}>Next</button>}<button className="primary" disabled={saving}>{saving ? 'Saving...' : 'Save Product'}</button></div></footer>
      </form>
    </div>
  )
}

function FilePreview({ file }: { file: File }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const reader = new FileReader()
    reader.onload = () => setUrl(typeof reader.result === 'string' ? reader.result : '')
    reader.readAsDataURL(file)
    return () => reader.abort()
  }, [file])
  return <figure><img src={url} alt={file.name} /><figcaption>{file.name}</figcaption></figure>
}

function StringListEditor({ label, value, onChange, suggestions = [] }: {
  label: string
  value: string[]
  onChange: (value: string[]) => void
  suggestions?: string[]
}) {
  const [draft, setDraft] = useState('')
  function add(valueToAdd: string) {
    const item = valueToAdd.trim()
    if (item && !value.includes(item)) onChange([...value, item])
    setDraft('')
  }
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      add(draft)
    }
  }
  return <div className="product-tag-editor"><label>{label}<div className="product-tag-input"><input value={draft} list={suggestions.length ? `suggestions-${label.replace(/[^a-z0-9]/gi,'')}` : undefined} onChange={event => setDraft(event.target.value)} onKeyDown={onKeyDown} onBlur={() => draft.trim() && add(draft)} placeholder="Type an item and press Enter" /><button type="button" onClick={() => add(draft)}>Add</button></div></label>
    {suggestions.length > 0 && <datalist id={`suggestions-${label.replace(/[^a-z0-9]/gi,'')}`}>{suggestions.map(item => <option key={item} value={item} />)}</datalist>}
    <div className="product-tag-list">{value.map(item => <span key={item}>{item}<button type="button" onClick={() => onChange(value.filter(valueItem => valueItem !== item))} aria-label={`Remove ${item}`}>×</button></span>)}</div>
  </div>
}

function KeyValueEditor({ value, onChange }: { value: unknown; onChange: (value: Array<{ key: string; value: string }>) => void }) {
  const rows = Array.isArray(value) ? value as Array<{ key: string; value: string }> : []
  function update(index: number, field: 'key' | 'value', fieldValue: string) {
    onChange(rows.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: fieldValue } : row))
  }
  return <div className="product-key-value-editor">{rows.map((row, index) => <div key={index}><input aria-label="Specification name" placeholder="Name" value={row.key || ''} onChange={event => update(index,'key',event.target.value)} /><input aria-label="Specification value" placeholder="Value" value={row.value || ''} onChange={event => update(index,'value',event.target.value)} /><button type="button" onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}>Remove</button></div>)}<button type="button" className="secondary" onClick={() => onChange([...rows,{key:'',value:''}])}>Add specification</button></div>
}

function ProductDetails({ product, onClose, onEdit, onDelete }: {
  product: CompanyProduct
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const [tab, setTab] = useState('Overview')
  const tabs = ['Overview','Images and Media','Specifications','Pricing and Inventory','Marketing','Ingredients and Usage','SEO']
  const [fullProduct, setFullProduct] = useState(product)
  const [detailError, setDetailError] = useState('')
  useEffect(() => {
    let active = true
    api.getProduct(product.id)
      .then(result => { if (active) setFullProduct(result as CompanyProduct) })
      .catch(err => { if (active) setDetailError(err instanceof Error ? err.message : 'Could not load product details') })
    return () => { active = false }
  }, [product.id])
  const specifications = recordOf(fullProduct.specifications)
  const marketing = recordOf(fullProduct.marketing_information)
  const skincare = recordOf(fullProduct.skincare_information)
  const usage = recordOf(fullProduct.usage_information)
  const seo = recordOf(fullProduct.seo_information)
  return (
    <div className="product-modal-backdrop">
      <section className="product-detail-modal">
        <header className="product-editor-header"><div><h2>{fullProduct.product_name}</h2><p>{fullProduct.category || 'Uncategorized'} · {fullProduct.brand_name || 'Brand not set'} · SKU {fullProduct.sku || '—'}</p></div><button type="button" className="icon-close" onClick={onClose} aria-label="Close">×</button></header>
        <nav className="product-form-tabs detail-tabs">{tabs.map(item => <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>{item}</button>)}</nav>
        {detailError && <div className="product-alert error" role="alert">{detailError}</div>}
        <div className="product-detail-content">
          {tab === 'Overview' && <><div className="product-detail-hero">{fullProduct.main_image ? <img src={assetUrl(fullProduct.main_image)} alt={fullProduct.product_name} /> : <span>{fullProduct.product_name.slice(0,1)}</span>}<div><span className={`product-status status-${text(fullProduct.product_status).toLowerCase()}`}>{fullProduct.product_status || 'Active'}</span><p>{fullProduct.short_description || fullProduct.description || 'No description added.'}</p><strong>{fullProduct.discounted_price != null ? `${fullProduct.currency || ''} ${fullProduct.discounted_price}` : fullProduct.price != null ? `${fullProduct.currency || ''} ${fullProduct.price}` : 'Price on request'}</strong></div></div><DataTable data={{slug:fullProduct.slug,sku:fullProduct.sku,subcategory:fullProduct.subcategory,product_type:fullProduct.product_type,target_market:fullProduct.target_market,product_positioning:fullProduct.product_positioning,stock_status:fullProduct.stock_status,stock_quantity:fullProduct.stock_quantity,created_at:fullProduct.created_at,updated_at:fullProduct.updated_at}} /></>}
          {tab === 'Images and Media' && <div className="product-detail-images">{(fullProduct.images || []).map(image => <figure key={image.id}><img src={assetUrl(image.image_path)} alt={`${fullProduct.product_name} ${image.image_type}`} /><figcaption>{image.image_type}{image.is_primary ? ' · Main' : ''}</figcaption></figure>)}{!fullProduct.images?.length && <p>No product images have been uploaded.</p>}</div>}
          {tab === 'Specifications' && <DataTable data={specifications} />}
          {tab === 'Pricing and Inventory' && <DataTable data={{regular_price:fullProduct.price,sale_price:fullProduct.discounted_price,currency:fullProduct.currency,cost_price:fullProduct.cost_price,stock_quantity:fullProduct.stock_quantity,stock_status:fullProduct.stock_status,availability:fullProduct.availability_status,minimum_order:fullProduct.min_order_quantity,maximum_order:fullProduct.max_order_quantity,price_type:fullProduct.price_type}} />}
          {tab === 'Marketing' && <><DataTable data={marketing} /><DataTable data={{features:fullProduct.features,benefits:fullProduct.benefits,selling_points:fullProduct.selling_points}} /></>}
          {tab === 'Ingredients and Usage' && <><h3>Skincare and ingredients</h3><DataTable data={skincare} /><h3>Usage and care</h3><DataTable data={usage} /></>}
          {tab === 'SEO' && <DataTable data={seo} />}
        </div>
        <footer className="product-editor-footer"><button className="danger-text" onClick={onDelete}>Delete Product</button><div><button className="secondary" onClick={onClose}>Close</button><button className="primary" onClick={onEdit}>Edit Product</button></div></footer>
      </section>
    </div>
  )
}

function DataTable({ data }: { data: Record<string, unknown> }) {
  const entries = Object.entries(data).filter(([, value]) => value != null && value !== '' && !(Array.isArray(value) && value.length === 0) && !(typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0))
  if (!entries.length) return <p className="product-muted">No information has been added.</p>
  return <dl className="product-detail-data">{entries.map(([key,value]) => <div key={key}><dt>{key.replaceAll('_',' ')}</dt><dd>{Array.isArray(value) ? value.map(item => typeof item === 'object' ? JSON.stringify(item) : String(item)).join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd></div>)}</dl>
}
