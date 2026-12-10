export type AuthUser = {
  id: number
  full_name: string
  email: string
  company_name?: string | null
  job_title?: string | null
  phone_number?: string | null
  country?: string | null
  website?: string | null
  bio?: string | null
  profile_picture?: string | null
  is_active: boolean
  is_verified: boolean
  created_at: string
  updated_at: string
  last_login?: string | null
}

export type CompanyProfile = Record<string, unknown> & {
  id: number
  company_name: string
  company_logo?: string | null
  brand_name?: string | null
  primary_industry?: string | null
  website?: string | null
  [key: string]: unknown
}

export type CompanyProduct = Record<string, unknown> & {
  id: number
  company_id?: number
  product_name: string
  slug?: string | null
  sku?: string | null
  category?: string | null
  subcategory?: string | null
  product_type?: string | null
  target_market?: string | null
  product_positioning?: string | null
  short_description?: string | null
  description?: string | null
  brand_name?: string | null
  price?: number | null
  currency?: string | null
  discounted_price?: number | null
  cost_price?: number | null
  stock_quantity?: number
  stock_status?: string
  product_status?: string
  features?: string[]
  benefits?: string[]
  selling_points?: string[]
  availability_status?: string | null
  main_image?: string | null
  images?: Array<{ id: number; image_path: string; image_type: string; is_primary: boolean; display_order: number }>
  specifications?: Record<string, unknown>
  marketing_information?: Record<string, unknown>
  usage_information?: Record<string, unknown>
  skincare_information?: Record<string, unknown>
  seo_information?: Record<string, unknown>
  created_at?: string
  updated_at?: string
}

export type ProductStatistics = {
  total_products: number
  active_products: number
  draft_products: number
  out_of_stock_products: number
  total_categories: number
}

export type CampaignStatus =
  | 'draft' | 'ready' | 'queued' | 'generating' | 'completed'
  | 'partially_completed' | 'failed' | 'archived'

export type CampaignProductLink = {
  id: number
  product_id: number | null
  display_order: number
  is_featured: boolean
  product_role: string | null
  product_snapshot: Record<string, unknown>
}

export type Campaign = {
  id: number
  company_id: number | null
  created_by: number
  company_snapshot: Record<string, unknown>
  campaign_name: string
  campaign_slug: string
  description: string | null
  campaign_type: 'single_product' | 'multi_product'
  campaign_objective: string | null
  campaign_theme: string | null
  campaign_status: CampaignStatus
  start_date: string | null
  end_date: string | null
  target_audience: Record<string, unknown>
  advertising_platforms: string[]
  creative_settings: Record<string, unknown>
  strategy_settings: Record<string, unknown>
  budget: number | null
  currency: string
  daily_budget: number | null
  duration_days: number | null
  priority: string
  version_number: number
  generated_asset_count: number
  products: CampaignProductLink[]
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export type CampaignWritePayload = {
  company_id?: number
  campaign_name?: string
  description?: string | null
  campaign_type?: Campaign['campaign_type']
  campaign_objective?: string | null
  campaign_theme?: string | null
  campaign_status?: CampaignStatus
  product_ids?: number[]
  start_date?: string | null
  end_date?: string | null
  target_audience?: Record<string, unknown>
  advertising_platforms?: string[]
  creative_settings?: Record<string, unknown>
  strategy_settings?: Record<string, unknown>
  budget?: number | null
  currency?: string
  daily_budget?: number | null
  duration_days?: number | null
  priority?: 'low' | 'normal' | 'high' | 'urgent'
}

export type CampaignStatistics = {
  total_campaigns: number
  active_campaigns: number
  draft_campaigns: number
  completed_campaigns: number
  campaigns_in_generation: number
  failed_campaigns: number
  total_generated_assets: number
}

export type CampaignCompany = {
  id: number
  company_name: string
  brand_name: string | null
  company_logo: string | null
  primary_industry: string | null
  business_niche: string | null
}

export type CampaignAsset = {
  id: number
  campaign_id: number
  generation_job_id: number | null
  asset_type: string
  asset_name: string
  file_name: string
  mime_type: string | null
  file_size: number
  width: number | null
  height: number | null
  aspect_ratio: string | null
  platform: string | null
  prompt_used: string | null
  model_name: string | null
  generation_status: string
  version_number: number
  created_at: string
  download_url: string
}

export type CampaignJob = {
  id: number
  campaign_id: number
  generation_type: string
  provider: string | null
  model_name: string | null
  job_status: string
  progress_percentage: number
  request_payload: Record<string, unknown>
  response_metadata: Record<string, unknown>
  error_message: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
  generated_asset_count: number
}

export type CampaignHistoryEntry = {
  id: number
  campaign_id: number
  user_id: number
  action_type: string
  action_description: string
  previous_data: Record<string, unknown>
  updated_data: Record<string, unknown>
  version_number: number
  created_at: string
}

export type CampaignVersion = {
  id: number
  campaign_id: number
  version_number: number
  campaign_snapshot: Record<string, unknown>
  change_summary: string
  created_by: number
  created_at: string
}

export type CampaignDownload = {
  id: number
  campaign_id: number
  version_id: number | null
  download_name: string
  export_format: string
  file_size: number
  download_status: string
  created_by: number
  created_at: string
  file_url: string
}

const API_BASE = `http://${window.location.hostname}:8000`
export const assetUrl = (path: string) => path.startsWith('http') ? path : `${API_BASE}${path}`

async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
  })
  const body = await response.json().catch(() => ({ detail: 'Unexpected server response' }))
  if (!response.ok) {
    const detail = Array.isArray(body.detail)
      ? body.detail.map((item: { msg?: string }) => item.msg).join(', ')
      : body.detail
    throw new Error(detail || 'Request failed')
  }
  return body
}

export const api = {
  me: () => request('/api/v1/auth/me'),
  login: (email: string, password: string, remember_me: boolean) =>
    request('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password, remember_me }) }),
  signup: (data: {
    full_name: string
    email: string
    password: string
    confirm_password: string
    company_name?: string
    accept_terms: boolean
  }) => request('/api/v1/auth/signup', { method: 'POST', body: JSON.stringify(data) }),
  logout: () => request('/api/v1/auth/logout', { method: 'POST' }),
  profile: () => request('/api/v1/profile/me'),
  updateProfile: (data: Record<string, string | null>) =>
    request('/api/v1/profile/me', { method: 'PUT', body: JSON.stringify(data) }),
  changeEmail: (email: string) =>
    request('/api/v1/profile/me/email', { method: 'PATCH', body: JSON.stringify({ email }) }),
  changePassword: (current_password: string, new_password: string, confirm_password: string) =>
    request('/api/v1/settings/change-password', { method: 'POST', body: JSON.stringify({ current_password, new_password, confirm_password }) }),
  deleteAccount: (password: string) =>
    request('/api/v1/settings/account', { method: 'DELETE', body: JSON.stringify({ password }) }),
  uploadAvatar: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request('/api/v1/profile/me/avatar', { method: 'POST', body: form })
  },
  removeAvatar: () => request('/api/v1/profile/me/avatar', { method: 'DELETE' }),
  forgotPassword: (email: string) =>
    request('/api/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  getCompany: () => request('/api/v1/company/me'),
  createCompany: (data: Record<string, unknown>) =>
    request('/api/v1/company/', { method: 'POST', body: JSON.stringify(data) }),
  updateCompany: (data: Record<string, unknown>) =>
    request('/api/v1/company/me', { method: 'PUT', body: JSON.stringify(data) }),
  deleteCompany: () => request('/api/v1/company/me', { method: 'DELETE' }),
  companyCompletion: () => request('/api/v1/company/me/completion'),
  uploadCompanyLogo: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request('/api/v1/company/me/logo', { method: 'POST', body: form })
  },
  removeCompanyLogo: () => request('/api/v1/company/me/logo', { method: 'DELETE' }),
  listProducts: (params: Record<string, string | number | undefined> = {}): Promise<CompanyProduct[]> => {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') query.set(key, String(value))
    })
    const suffix = query.toString()
    return request(`/api/v1/company/me/products${suffix ? `?${suffix}` : ''}`)
  },
  searchProducts: (query: string, params: Record<string, string | number | undefined> = {}) =>
    api.listProducts({ ...params, q: query }),
  getProduct: (id: number) => request(`/api/v1/company/me/products/${id}`),
  getProductCampaignContext: (id: number) => request(`/api/v1/company/me/products/${id}/campaign-context`),
  productCategories: () => request('/api/v1/company/me/products/categories'),
  productStatistics: () => request('/api/v1/company/me/products/stats'),
  productCount: (params: Record<string, string | number | undefined> = {}) => {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') query.set(key, String(value))
    })
    const suffix = query.toString()
    return request(`/api/v1/company/me/products/count${suffix ? `?${suffix}` : ''}`)
  },
  createProduct: (data: Record<string, unknown>) =>
    request('/api/v1/company/me/products', { method: 'POST', body: JSON.stringify(data) }),
  updateProduct: (id: number, data: Record<string, unknown>) =>
    request(`/api/v1/company/me/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  patchProduct: (id: number, data: Record<string, unknown>) =>
    request(`/api/v1/company/me/products/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  duplicateProduct: (id: number) =>
    request(`/api/v1/company/me/products/${id}/duplicate`, { method: 'POST' }),
  deleteProduct: (id: number) =>
    request(`/api/v1/company/me/products/${id}`, { method: 'DELETE' }),
  uploadProductImages: (id: number, files: File[], imageType: string = 'gallery') => {
    const form = new FormData()
    files.forEach(file => form.append('files', file))
    return request(`/api/v1/company/me/products/${id}/images?image_type=${encodeURIComponent(imageType)}`, { method: 'POST', body: form })
  },
  deleteProductImage: (productId: number, imageId: number) =>
    request(`/api/v1/company/me/products/${productId}/images/${imageId}`, { method: 'DELETE' }),
  listBrandAssets: () => request('/api/v1/company/me/brand-assets'),
  uploadBrandAsset: (assetName: string, assetType: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request(`/api/v1/company/me/brand-assets?asset_name=${encodeURIComponent(assetName)}&asset_type=${encodeURIComponent(assetType)}`, { method: 'POST', body: form })
  },
  deleteBrandAsset: (id: number) => request(`/api/v1/company/me/brand-assets/${id}`, { method: 'DELETE' }),
  listCampaignCompanies: (): Promise<CampaignCompany[]> => request('/api/v1/campaigns/companies'),
  listCampaigns: (params: Record<string, string | number | boolean | undefined> = {}) => {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') query.set(key, String(value))
    })
    const suffix = query.toString()
    return request(`/api/v1/campaigns${suffix ? `?${suffix}` : ''}`) as Promise<{ items: Campaign[]; total: number }>
  },
  campaignStatistics: (): Promise<CampaignStatistics> => request('/api/v1/campaigns/stats'),
  getCampaign: (id: number): Promise<Campaign> => request(`/api/v1/campaigns/${id}`),
  createCampaign: (data: CampaignWritePayload): Promise<Campaign> =>
    request('/api/v1/campaigns', { method: 'POST', body: JSON.stringify(data) }),
  updateCampaign: (id: number, data: CampaignWritePayload): Promise<Campaign> =>
    request(`/api/v1/campaigns/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteCampaign: (id: number) => request(`/api/v1/campaigns/${id}`, { method: 'DELETE' }),
  archiveCampaign: (id: number) => request(`/api/v1/campaigns/${id}/archive`, { method: 'POST' }),
  duplicateCampaign: (id: number) => request(`/api/v1/campaigns/${id}/duplicate`, { method: 'POST' }),
  getCampaignProducts: (id: number): Promise<CampaignProductLink[]> => request(`/api/v1/campaigns/${id}/products`),
  addCampaignProducts: (id: number, products: Array<{ product_id: number; display_order: number; is_featured: boolean; product_role?: string }>) =>
    request(`/api/v1/campaigns/${id}/products`, { method: 'POST', body: JSON.stringify({ products }) }),
  removeCampaignProduct: (campaignId: number, productId: number) =>
    request(`/api/v1/campaigns/${campaignId}/products/${productId}`, { method: 'DELETE' }),
  getCampaignHistory: (id: number): Promise<CampaignHistoryEntry[]> => request(`/api/v1/campaigns/${id}/history`),
  getCampaignVersions: (id: number): Promise<CampaignVersion[]> => request(`/api/v1/campaigns/${id}/versions`),
  restoreCampaignVersion: (campaignId: number, version: number) =>
    request(`/api/v1/campaigns/${campaignId}/versions/${version}/restore`, { method: 'POST' }),
  generateCampaign: (id: number): Promise<CampaignJob> =>
    request(`/api/v1/campaigns/${id}/generate`, { method: 'POST' }),
  getCampaignJobs: (id: number): Promise<CampaignJob[]> => request(`/api/v1/campaigns/${id}/generation-jobs`),
  getGenerationJob: (id: number): Promise<CampaignJob> => request(`/api/v1/generation-jobs/${id}`),
  cancelGenerationJob: (id: number) =>
    request(`/api/v1/generation-jobs/${id}/cancel`, { method: 'POST' }),
  getCampaignAssets: (id: number): Promise<CampaignAsset[]> => request(`/api/v1/campaigns/${id}/assets`),
  deleteCampaignAsset: (id: number) => request(`/api/v1/campaign-assets/${id}`, { method: 'DELETE' }),
  regenerateCampaignAsset: (id: number) =>
    request(`/api/v1/campaign-assets/${id}/regenerate`, { method: 'POST' }),
  getCampaignDownloads: (id: number): Promise<CampaignDownload[]> => request(`/api/v1/campaigns/${id}/downloads`),
  exportCampaign: (id: number): Promise<CampaignDownload> =>
    request(`/api/v1/campaigns/${id}/export`, { method: 'POST' }),
}
