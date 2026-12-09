import { test, expect, type Page } from '@playwright/test'

function attachErrorCollectors(page: Page) {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const unexpected5xxUrls: string[] = []
  let expected4xxAllowed = false

  page.on('pageerror', (err) => pageErrors.push(err.message))
  page.on('response', (res) => {
    const url = res.url()
    if (res.status() >= 500) {
      unexpected5xxUrls.push(`${res.status()} ${url}`)
    } else if (
      res.status() >= 400 &&
      (url.includes('/internal-ops-nexus') || url.includes('/auth/otp/verify'))
    ) {
      expected4xxAllowed = true
    }
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      if (text.includes('ERR_ABORTED')) return
      if (text.includes('Failed to load resource') && expected4xxAllowed && unexpected5xxUrls.length === 0) {
        return
      }
      consoleErrors.push(text)
    }
  })
  return { pageErrors, consoleErrors, unexpected5xxUrls }
}

async function loginAsSuperAdmin(page: Page, redirectUrl = '/internal-ops-nexus', staggerMs = 0) {
  if (staggerMs > 0) {
    await page.waitForTimeout(staggerMs)
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    await page.goto(`/login?redirect=${encodeURIComponent(redirectUrl)}`, { waitUntil: 'domcontentloaded' })

    // Skip if already redirected cleanly into target route
    if (new URL(page.url()).pathname.startsWith(redirectUrl)) return

    const phoneInput = page.locator('#login-phone-input')
    await expect(phoneInput).toBeVisible({ timeout: 10000 })
    await phoneInput.fill('09129990000')
    await page.getByRole('button', { name: 'دریافت کد تایید' }).click()

    const otpInput = page.locator('input[autocomplete="one-time-code"], [data-slot="input-otp"] input, input[inputmode="numeric"]').last()
    await expect(otpInput).toBeVisible({ timeout: 10000 })
    await otpInput.focus()
    const verifyResPromise = page.waitForResponse(
      (r) => r.url().includes('/api/auth/otp/verify') && r.request().method() === 'POST',
      { timeout: 6000 },
    ).catch(() => null)
    await page.keyboard.type('12345', { delay: 35 })

    const verifyRes = await verifyResPromise
    if (!verifyRes) {
      const verifyBtn = page.getByRole('button', { name: 'تایید و ورود به حساب' })
      if (await verifyBtn.isVisible().catch(() => false) && await verifyBtn.isEnabled().catch(() => false)) {
        await verifyBtn.click({ timeout: 2000 }).catch(() => {})
      }
    }

    try {
      await page.waitForURL((url) => url.pathname.startsWith(redirectUrl), { timeout: 6000 })
      return
    } catch {
      if (new URL(page.url()).pathname.startsWith(redirectUrl)) return
      // Retry on parallel project OTP collision for shared dev super_admin phone
      await page.waitForTimeout(300 + attempt * 500 + Math.floor(Math.random() * 400))
    }
  }
  await page.waitForURL((url) => url.pathname.startsWith(redirectUrl), { timeout: 12000 })
}

async function generateNoisyPngBytes(page: Page): Promise<number[]> {
  return await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 1200
    const ctx = canvas.getContext('2d')!
    const grad = ctx.createLinearGradient(0, 0, 1600, 1200)
    grad.addColorStop(0, '#c2a68c')
    grad.addColorStop(0.5, '#4d5d53')
    grad.addColorStop(1, '#1c1917')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1600, 1200)

    let seed = 1337
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = `hsla(${Math.floor(nextRand() * 360)}, 65%, ${Math.floor(25 + nextRand() * 55)}%, 0.45)`
      ctx.beginPath()
      ctx.arc(nextRand() * 1600, nextRand() * 1200, 20 + nextRand() * 120, 0, Math.PI * 2)
      ctx.fill()
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    const buf = await blob!.arrayBuffer()
    return Array.from(new Uint8Array(buf))
  })
}

test.describe('Module 6: Admin Operations Studio (/internal-ops-nexus/**)', () => {
  test.describe.configure({ mode: 'serial' })

  test('should enforce stealth 404 guard, load Command Palette, and render all ops routes cleanly', async ({ page }, testInfo) => {
    const isMobile = testInfo.project.name.includes('Mobile')

    // 1. Unauthenticated /internal-ops-nexus returns 404 stealth screen (before clean collectors since fatal 404 emits NUXT_E1005 app:error)
    const res = await page.goto('/internal-ops-nexus')
    expect([404, 200]).toContain(res?.status())
    await expect(page.locator('body')).toContainText(/404|یافت نشد/i)
    await expect(page.locator('[data-testid="nexus-analytics-view"]')).not.toBeVisible()

    // Attach strict zero-error collectors for all authenticated ops workflows
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)

    // 2. Super admin login & Command Palette (Ctrl+K)
    await loginAsSuperAdmin(page, '/internal-ops-nexus', isMobile ? 600 : 0)
    await expect(page.locator('[data-testid="nexus-analytics-view"]')).toBeVisible({ timeout: 15000 })

    if (!isMobile) {
      await page.keyboard.press('Control+k')
      await expect(page.getByPlaceholder(/دستور یا کلمه مورد نظر/)).toBeVisible({ timeout: 5000 })
      await page.keyboard.press('Escape')
      await expect(page.getByPlaceholder(/دستور یا کلمه مورد نظر/)).not.toBeVisible({ timeout: 5000 })
    }

    // 3. Visit every ops sub-route and verify heading, fixed breadcrumbs, and zero 5xx/console errors
    const subRoutes = [
      { path: '/internal-ops-nexus/products', testId: 'nexus-products-view' },
      { path: '/internal-ops-nexus/products/new', testId: 'save-product-btn' },
      { path: '/internal-ops-nexus/orders', testId: 'nexus-fulfillment-view' },
      { path: '/internal-ops-nexus/inventory', testId: 'nexus-inventory-view' },
      { path: '/internal-ops-nexus/discounts', testId: 'nexus-vouchers-view' },
      { path: '/internal-ops-nexus/lookbooks', heading: /ست‌ها و استایل/ },
      { path: '/internal-ops-nexus/articles', heading: /مجله و مقالات|مقالات/ },
      { path: '/internal-ops-nexus/reviews', testId: 'nexus-reviews-page', breadcrumb: 'نظرات و دیدگاه‌ها' },
      { path: '/internal-ops-nexus/taxonomy', testId: 'ops-taxonomy-workspace', breadcrumb: 'ویژگی‌ها و دسته‌بندی' },
      { path: '/internal-ops-nexus/settings', testId: 'ops-settings-workspace', breadcrumb: 'تنظیمات فروشگاه' },
    ]

    for (const r of subRoutes) {
      await page.goto(r.path, { waitUntil: 'domcontentloaded' })
      if (r.testId) {
        await expect(page.locator(`[data-testid="${r.testId}"]`)).toBeVisible({ timeout: 15000 })
      } else if (r.heading) {
        await expect(page.locator('h1').first()).toContainText(r.heading, { timeout: 15000 })
      }
      if (r.breadcrumb) {
        await expect(page.locator('header').first()).toContainText(r.breadcrumb)
      }
    }

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should create product with cost/selling/discount prices & WebP upload, persist on /edit reload, and delete cleanly', async ({ page }, testInfo) => {
    test.setTimeout(90000)
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)
    const isMobile = testInfo.project.name.includes('Mobile')
    const suffix = `${isMobile ? 'm' : 'd'}-${Date.now().toString().slice(-5)}`
    const testTitle = `کت کتان استودیو ${suffix}`
    const testSlug = `studio-coat-${suffix}`

    await loginAsSuperAdmin(page, '/internal-ops-nexus/products/new', isMobile ? 450 : 0)
    await expect(page.locator('#product-cost-price')).toBeVisible({ timeout: 15000 })

    // 1. Base details + slug
    const titleInput = page.locator('input[placeholder*="کت پشمی"]')
    const slugInput = page.locator('input[placeholder*="cashmere-coat-limited"]')
    await titleInput.fill(testTitle)
    await titleInput.blur()
    await slugInput.fill(testSlug)
    await expect(slugInput).toHaveValue(testSlug)
    const categorySelect = page.locator('section:has-text("اطلاعات پایه") select').first()
    await categorySelect.selectOption({ index: 1 })

    // 2. Pricing via TomanCurrencyInput (Cost, Selling, Discount)
    await page.locator('#product-cost-price').fill('1450000')
    await expect(page.locator('#product-cost-price')).toHaveValue('1,450,000')
    await page.locator('#product-selling-price').fill('2400000')
    await expect(page.locator('#product-selling-price')).toHaveValue('2,400,000')
    await page.locator('#product-discount-price').fill('1950000')
    await expect(page.locator('#product-discount-price')).toHaveValue('1,950,000')

    // 3. Variants Matrix (2 colors x 2 sizes + stock)
    const colorBtns = page.locator('section:has-text("۴. تنوع رنگ و سایز") button:has(span.rounded-full.border)')
    await colorBtns.nth(0).click()
    await colorBtns.nth(1).click()
    await page.locator('section:has-text("۴. تنوع رنگ و سایز") button', { hasText: /^M$/ }).click()
    await page.locator('section:has-text("۴. تنوع رنگ و سایز") button', { hasText: /^L$/ }).click()

    const stockInputs = page.locator('section:has-text("۴. تنوع رنگ و سایز") table tbody input[type="number"]')
    await expect(stockInputs.first()).toBeVisible({ timeout: 5000 })
    await stockInputs.first().fill('7')
    await stockInputs.nth(1).fill('5')

    // 4. Client-side WebP compression upload & color linking
    const pngBytes = await generateNoisyPngBytes(page)
    const uploadPromise = page.waitForResponse((r) => r.url().includes('/api/admin/products/upload') && r.request().method() === 'POST')
    await page.locator('input[type="file"]').setInputFiles({
      name: `studio-photo-${suffix}.png`,
      mimeType: 'image/png',
      buffer: Buffer.from(pngBytes),
    })
    const uploadRes = await uploadPromise
    expect(uploadRes.status()).toBe(200)
    const uploadJson = await uploadRes.json()
    expect(String(uploadJson.url)).toMatch(/\.webp$/i)

    // Verify preview image actually renders in browser (naturalWidth > 0 and Content-Type: image/webp)
    const previewImg = page.locator('img[alt="پیش‌نمایش گالری لباس"]').first()
    await expect(previewImg).toBeVisible({ timeout: 8000 })
    await expect
      .poll(async () => previewImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), {
        timeout: 10000,
      })
      .toBe(true)
    const uploadedSrc = await previewImg.getAttribute('src')
    const imgHttpRes = await page.request.get(uploadedSrc!)
    expect(imgHttpRes.status()).toBe(200)
    expect(imgHttpRes.headers()['content-type'] || '').toContain('image/webp')

    const imgColorSelect = page.locator('select[aria-label="رنگ مرتبط با تصویر"]').first()
    await expect(imgColorSelect).toBeVisible({ timeout: 5000 })
    await imgColorSelect.selectOption({ index: 1 })
    const taggedColor = await imgColorSelect.inputValue()
    expect(taggedColor).toBeTruthy()

    // 5. Save product & verify redirect
    const createPromise = page.waitForResponse((r) => r.url().endsWith('/api/products') && r.request().method() === 'POST')
    await page.locator('[data-testid="save-product-btn"]').click()
    const createRes = await createPromise
    expect([200, 201]).toContain(createRes.status())
    await page.waitForURL('**/internal-ops-nexus/products', { timeout: 15000 })

    // 6. Open /edit -> full reload -> confirm full round-trip hydration of costPrice, sellingPrice, discountPrice, stock, and image color
    const searchInput = page.locator('input[placeholder*="جستجوی نام محصول"], input[placeholder*="جست"]').first()
    await expect(searchInput).toBeVisible({ timeout: 10000 })
    await searchInput.fill(testSlug)
    const productRow = page.locator('[data-testid="nexus-products-view"] tbody tr').filter({ hasText: testSlug }).first()
    await expect(productRow).toBeVisible({ timeout: 10000 })

    const editHref = await productRow.locator('a[href$="/edit"]').getAttribute('href')
    expect(editHref).toBeTruthy()
    await page.goto(editHref!, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('#product-cost-price')).toBeVisible({ timeout: 15000 })
    await page.reload({ waitUntil: 'domcontentloaded' })

    await expect(page.locator('#product-cost-price')).toHaveValue('1,450,000', { timeout: 15000 })
    await expect(page.locator('#product-selling-price')).toHaveValue('2,400,000')
    await expect(page.locator('#product-discount-price')).toHaveValue('1,950,000')
    await expect(page.locator('select[aria-label="رنگ مرتبط با تصویر"]').first()).toHaveValue(taggedColor)
    await expect(page.locator('section:has-text("۴. تنوع رنگ و سایز") table tbody input[type="number"]').first()).toHaveValue('7')

    // 7. Clean up test product via AdminProductsTable delete modal
    await page.goto('/internal-ops-nexus/products', { waitUntil: 'domcontentloaded' })
    const cleanupSearch = page.locator('input[placeholder*="جستجوی نام محصول"], input[placeholder*="جست"]').first()
    await expect(cleanupSearch).toBeVisible({ timeout: 10000 })
    await cleanupSearch.fill(testSlug)
    const cleanupRow = page.locator('[data-testid="nexus-products-view"] tbody tr').filter({ hasText: testSlug }).first()
    await expect(cleanupRow).toBeVisible({ timeout: 10000 })
    await cleanupRow.locator('button[title="حذف کالا"]').click()

    const delModal = page.locator('[role="dialog"]').last()
    await expect(delModal).toBeVisible({ timeout: 5000 })
    const delPromise = page.waitForResponse((r) => r.request().method() === 'DELETE' && (r.url().includes('/api/admin/products/') || r.url().includes('/api/products/')))
    await delModal.getByRole('button', { name: 'تایید حذف' }).click()
    const delRes = await delPromise
    expect([200, 204]).toContain(delRes.status())
    await expect(cleanupRow).not.toBeVisible({ timeout: 8000 })

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should verify orders tracking drawer, discounts validation, inventory filters, and settings Switch persistence', async ({ page }, testInfo) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)
    const isMobile = testInfo.project.name.includes('Mobile')
    const couponCode = `MOD6E2E${isMobile ? 'M' : 'D'}${Date.now().toString().slice(-4)}`

    await loginAsSuperAdmin(page, '/internal-ops-nexus/orders', isMobile ? 550 : 0)
    await expect(page.locator('[data-testid="nexus-fulfillment-view"]')).toBeVisible({ timeout: 15000 })

    // 1. Orders detail drawer + Persian digit tracking code normalization
    const detailBtn = page.locator('button[title="مشاهده جزئیات سفارش"]').first()
    if (await detailBtn.isVisible()) {
      await detailBtn.click()
      const trackingInput = page.locator('input[placeholder*="626019"]')
      await expect(trackingInput).toBeVisible({ timeout: 8000 })
      await trackingInput.fill('۶۲۶۰۱۹۹۹۸۸۷۷۶۶۵۵۴۴۳۳۲۲۱۱')
      const trackPromise = page.waitForResponse((r) => r.url().includes('/tracking') && r.request().method() === 'PATCH')
      await page.getByRole('button', { name: 'ثبت کد' }).click()
      expect((await trackPromise).status()).toBe(200)
      await expect(trackingInput).toHaveValue('626019998877665544332211')
      await page.getByRole('button', { name: 'بستن' }).last().click()
    }

    // 2. Inventory filters
    await page.goto('/internal-ops-nexus/inventory', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('[data-testid="nexus-inventory-view"]')).toBeVisible({ timeout: 15000 })
    await page.getByRole('button', { name: /کم‌موجودی/ }).click()
    await page.getByRole('button', { name: /همه تنوع‌ها/ }).click()

    // 3. Discounts modal validation (>100% rejected), create, toggle, delete
    await page.goto('/internal-ops-nexus/discounts', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('[data-testid="nexus-vouchers-view"]')).toBeVisible({ timeout: 15000 })
    await page.getByRole('button', { name: 'ایجاد کد تخفیف جدید' }).click()
    const couponDialog = page.locator('[role="dialog"]').last()
    await expect(couponDialog).toBeVisible({ timeout: 5000 })

    await couponDialog.locator('input[placeholder*="FALL1405"]').fill(couponCode)
    await couponDialog.locator('input[placeholder*="۲۰"]').fill('150')
    await couponDialog.getByRole('button', { name: 'ثبت کوپن' }).click()
    // Modal stays open because > 100% is rejected
    await expect(couponDialog).toBeVisible()

    await couponDialog.locator('input[placeholder*="۲۰"]').fill('15')
    const createCouponPromise = page.waitForResponse((r) => r.url().includes('/api/coupons') && r.request().method() === 'POST')
    await couponDialog.getByRole('button', { name: 'ثبت کوپن' }).click()
    expect([200, 201]).toContain((await createCouponPromise).status())
    await expect(couponDialog).not.toBeVisible({ timeout: 8000 })

    const couponRow = page.locator('[data-testid="nexus-vouchers-view"] tbody tr').filter({ hasText: couponCode }).first()
    await expect(couponRow).toBeVisible({ timeout: 8000 })

    const togglePromise = page.waitForResponse((r) => r.url().includes('/toggle') && r.request().method() === 'PATCH')
    await couponRow.locator('button[title*="غیرفعال"], button[title*="فعال"]').click()
    expect((await togglePromise).status()).toBe(200)

    const delCouponPromise = page.waitForResponse((r) => r.url().includes('/api/coupons/') && r.request().method() === 'DELETE')
    await couponRow.locator('button[title="حذف کد تخفیف"]').click()
    expect([200, 204]).toContain((await delCouponPromise).status())
    await expect(couponRow).not.toBeVisible({ timeout: 8000 })

    // 4. Settings Reka Switch RTL + persistence across reload (run write test on Desktop only to avoid parallel toggle race)
    await page.goto('/internal-ops-nexus/settings', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('[data-testid="ops-settings-workspace"]')).toBeVisible({ timeout: 15000 })

    if (!isMobile) {
      const holidaySwitch = page.locator('[data-slot="switch"]').nth(1)
      await expect(holidaySwitch).toBeVisible({ timeout: 8000 })
      const initialState = await holidaySwitch.getAttribute('data-state')
      await holidaySwitch.click()
      const toggledState = await holidaySwitch.getAttribute('data-state')
      expect(toggledState).not.toBe(initialState)

      // Save & confirm persistence across reload
      const savePromise = page.waitForResponse((r) => r.url().includes('/api/settings') && r.request().method() === 'PUT')
      await page.locator('[data-testid="ops-settings-save-btn"]').click()
      expect((await savePromise).status()).toBe(200)

      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(page.locator('[data-slot="switch"]').nth(1)).toHaveAttribute('data-state', toggledState!, { timeout: 10000 })

      // Restore original holidayModeEnabled state cleanly
      await page.locator('[data-slot="switch"]').nth(1).click()
      const restorePromise = page.waitForResponse((r) => r.url().includes('/api/settings') && r.request().method() === 'PUT')
      await page.locator('[data-testid="ops-settings-save-btn"]').click()
      expect((await restorePromise).status()).toBe(200)
    }

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })
})
