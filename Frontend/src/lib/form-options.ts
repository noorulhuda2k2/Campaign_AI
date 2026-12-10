export const themeOptions = [
  'Minimalist', 'Modern', 'Luxury', 'Professional', 'Elegant', 'Bold & Vibrant',
  'Creative', 'Premium', 'Nature Inspired', 'Futuristic', 'Seasonal', 'Festive',
  'Promotional', 'Other / Custom Theme',
]

export const ageGroups = ['13–17', '18–24', '25–34', '35–44', '45–54', '55+', 'All Ages']
export const commonCountries = [
  'United States', 'United Kingdom', 'Canada', 'Australia', 'Pakistan', 'India',
  'United Arab Emirates', 'Saudi Arabia', 'Germany', 'France', 'Japan',
  'Singapore', 'South Africa', 'Nigeria', 'Brazil', 'Mexico',
]
export const currencyCodes = ['USD', 'EUR', 'GBP', 'PKR', 'INR', 'CAD', 'AUD', 'AED', 'SAR', 'JPY']
export const genderOptions = ['Male', 'Female', 'All Genders', 'Other']
export const audienceInterests = [
  'Fashion', 'Technology', 'Beauty & Skincare', 'Fitness & Health', 'Education',
  'Lifestyle', 'Travel', 'Food', 'Business', 'Entertainment', 'Other',
]
export const audienceTypes = [
  'Students', 'Professionals', 'Entrepreneurs', 'Parents', 'General Consumers',
  'Business Owners', 'Other',
]
export const audienceMarkets = ['B2C', 'B2B', 'Both', 'Other']
export const audienceLocations = ['Country', 'Region / City', 'Global Audience', 'Custom Location']

export const visualStyles = [
  'Minimalist', 'Photorealistic', 'Cinematic', 'Luxury', 'Modern', 'Corporate',
  'Editorial', '3D Render', 'Illustration', 'Flat Design', 'Artistic', 'Vintage',
  'Product Photography', 'Lifestyle Photography', 'Custom',
]
export const colorPalettes = [
  'Warm', 'Cool', 'Pastel', 'Monochrome', 'Black & Gold', 'Blue & White',
  'Earthy', 'Vibrant', 'Brand Colors', 'Custom',
]
export const designLayouts = [
  'Product Focused', 'Product + Text', 'Split Layout', 'Full Image',
  'Promotional Banner', 'Lifestyle Composition', 'Minimal Layout', 'Custom',
]
export const aspectRatios = ['1:1 (Square)', '4:5 (Portrait)', '9:16 (Story/Reel)', '16:9 (Landscape)', '3:2', 'Custom']
export const typographyStyles = ['Modern Sans Serif', 'Classic Serif', 'Bold', 'Elegant', 'Minimal', 'Playful', 'Custom']
export const creativeTones = [
  'Professional', 'Friendly', 'Emotional', 'Persuasive', 'Inspirational',
  'Luxury', 'Playful', 'Urgent', 'Informative', 'Custom',
]

export const productCategories = [
  'Electronics', 'Clothing', 'Beauty & Skincare', 'Food & Beverages',
  'Health & Wellness', 'Home & Living', 'Sports & Fitness', 'Accessories',
  'Digital Products', 'Other',
]
export const productTypesByCategory: Record<string, string[]> = {
  Electronics: ['Smartphone', 'Computer', 'Audio Equipment', 'Home Appliance', 'Camera', 'Accessory', 'Other'],
  Clothing: ['Apparel', 'Footwear', 'Activewear', 'Outerwear', 'Accessory', 'Other'],
  'Beauty & Skincare': ['Skincare', 'Makeup', 'Haircare', 'Fragrance', 'Personal Care', 'Other'],
  'Food & Beverages': ['Food', 'Beverage', 'Snack', 'Ingredient', 'Supplement', 'Other'],
  'Health & Wellness': ['Supplement', 'Wellness Device', 'Personal Care', 'Service', 'Other'],
  'Home & Living': ['Furniture', 'Home Decor', 'Kitchenware', 'Appliance', 'Other'],
  'Sports & Fitness': ['Fitness Equipment', 'Sportswear', 'Sports Gear', 'Supplement', 'Other'],
  Accessories: ['Jewelry', 'Bag', 'Watch', 'Fashion Accessory', 'Other'],
  'Digital Products': ['Software', 'E-book', 'Online Course', 'Digital Download', 'Subscription', 'Other'],
  Other: ['Physical Product', 'Digital Product', 'Service', 'Subscription', 'Other'],
}
export const targetMarkets = ['B2C', 'B2B', 'Both', 'Other']
export const productPositionings = ['Budget', 'Affordable', 'Mid-range', 'Premium', 'Luxury']

export const campaignObjectives = [
  'Brand Awareness', 'Product Promotion', 'Lead Generation', 'Website Traffic',
  'Sales & Conversions', 'Engagement', 'Product Launch', 'Customer Retention',
]
export const campaignPlatforms = ['Instagram', 'Facebook', 'Both Instagram & Facebook']
export const campaignTypes = [
  'Organic', 'Paid Advertising', 'Product Launch', 'Seasonal Promotion',
  'Discount Campaign', 'Brand Awareness', 'Promotional Campaign',
]
export const marketingFrameworks = ['AIDA', 'PAS', 'FAB', 'Storytelling', 'Before-After-Bridge', 'Auto Select']
export const contentTypes = [
  'Product Poster', 'Promotional Banner', 'Product Advertisement',
  'Social Media Creative', 'Product Showcase', 'Lifestyle Advertisement',
]

export const customPosterPresetId = 'custom'
export const posterDimensionMin = 100
export const posterDimensionMax = 4000
export const posterDimensionPresets = [
  { id: 'instagram_square', label: 'Instagram Square – 1080 × 1080 px', width: 1080, height: 1080 },
  { id: 'instagram_portrait', label: 'Instagram Portrait – 1080 × 1350 px', width: 1080, height: 1350 },
  { id: 'instagram_story_reel', label: 'Instagram Story / Reel – 1080 × 1920 px', width: 1080, height: 1920 },
  { id: 'facebook_post', label: 'Facebook Post – 1200 × 630 px', width: 1200, height: 630 },
  { id: 'facebook_portrait', label: 'Facebook Portrait – 1080 × 1350 px', width: 1080, height: 1350 },
  { id: 'facebook_cover', label: 'Facebook Cover – 1640 × 624 px', width: 1640, height: 624 },
  { id: 'promotional_poster', label: 'Promotional Poster – 1080 × 1350 px', width: 1080, height: 1350 },
  { id: 'product_advertisement', label: 'Product Advertisement – 1200 × 1200 px', width: 1200, height: 1200 },
  { id: 'website_banner', label: 'Website Banner – 1920 × 600 px', width: 1920, height: 600 },
  { id: 'landscape_advertisement', label: 'Landscape Advertisement – 1920 × 1080 px', width: 1920, height: 1080 },
]
