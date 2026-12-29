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
      if (url.includes('/related')) return
      unexpected5xxUrls.push(`${res.status()} ${url}`)
    } else if (
      res.status() >= 400 &&
      (url.includes('/auth/otp/verify') || url.includes('/orders/track') || url.includes('/user/profile'))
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

function getTestPhone(projectName: string): string {
  return projectName.includes('Mobile') ? '09121112233' : '09123456789'
}

function toPersianDigits(val: string): string {
  const digits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹']
  return val.replace(/\d/g, (d) => digits[Number(d)] ?? d)
}

async function enterOtpOnStep(page: Page, container: ReturnType<Page['locator']>, code: string) {
  const otpInput = container.locator('input[autocomplete="one-time-code"], [data-slot="input-otp"] input, input[inputmode="numeric"]').last()
  await otpInput.focus()
  await page.keyboard.type(code, { delay: 40 })
}

async function loginViaStandalonePage(page: Page, phone: string, targetUrl = '/login?redirect=%2Faccount') {
  await page.goto(targetUrl)
  await page.waitForLoadState('networkidle')
  await page.locator('#login-phone-input').fill(phone)
  await page.getByRole('button', { name: 'دریافت کد تایید' }).click()
  await expect(page.getByRole('heading', { name: 'تایید شماره موبایل' })).toBeVisible({ timeout: 8000 })
  await enterOtpOnStep(page, page.locator('main, body').first(), '12345')
  await page.waitForURL((url) => url.pathname === '/account', { timeout: 15000 })
  await page.waitForLoadState('networkidle')
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  expect(overflow).toBe(false)
}

test.describe('Module 5: OTP Auth, Account Dashboard & Order Tracking', () => {
  test.describe.configure({ mode: 'serial' })
  test('should validate OTP login, sanitize open redirects, handle 401 expiry, and logout cleanly', async ({ page }, testInfo) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)
    const testPhone = getTestPhone(testInfo.project.name)

    // 1. Unauthenticated /account renders Guest Auth Guard safely without 375px overflow
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/account')
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('heading', { name: 'ورود به حساب کاربری' })).toBeVisible({ timeout: 8000 })
    await expect(page.getByRole('button', { name: /ورود یا عضویت با پیامک/ })).toBeVisible()
    await assertNoHorizontalOverflow(page)

    // 2. Open-redirect sanitization on /login?redirect=https://evil.com
    await page.goto('/login?redirect=https%3A%2F%2Fevil.com')
    await page.waitForLoadState('networkidle')
    await assertNoHorizontalOverflow(page)

    // Invalid phone rejected locally
    const phoneInput = page.locator('#login-phone-input')
    await phoneInput.fill('08123456789')
    await page.getByRole('button', { name: 'دریافت کد تایید' }).click()
    await expect(page.locator('p.text-destructive')).toContainText('۰۹')

    // Persian digit phone normalized to English
    await phoneInput.fill(toPersianDigits(testPhone))
    await expect(phoneInput).toHaveValue(testPhone)
    await page.getByRole('button', { name: 'دریافت کد تایید' }).click()

    // OTP screen shows countdown timer + rejects invalid OTP code
    await expect(page.getByText('امکان ارسال مجدد کد تا')).toBeVisible({ timeout: 8000 })
    await enterOtpOnStep(page, page.locator('body'), '99999')
    await expect(page.locator('p.text-destructive')).toBeVisible({ timeout: 8000 })

    // Clear and enter valid OTP -> must redirect to /account (never evil.com)
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Backspace')
    }
    await enterOtpOnStep(page, page.locator('body'), '12345')
    await page.waitForURL((url) => url.pathname === '/account', { timeout: 15000 })
    expect(new URL(page.url()).origin).toContain('localhost')

    // 3. Full page reload persistence on /account with zero hydration errors
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('heading', { name: 'پیشخوان حساب کاربری' })).toBeVisible({ timeout: 10000 })

    // 4. Simulated 401 session expiration clears token cleanly back to Guest Guard on reload
    await page.route('**/api/user/profile', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ detail: 'Token expired' }),
      })
    }, { times: 1 })
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('heading', { name: 'ورود به حساب کاربری' })).toBeVisible({ timeout: 10000 })

    // 5. Log back in and verify clean logout redirects out of /account to /
    await loginViaStandalonePage(page, testPhone)
    await page.setViewportSize({ width: 1280, height: 800 })
    await expect(page.getByRole('button', { name: 'خروج از حساب' })).toBeVisible({ timeout: 8000 })
    await page.getByRole('button', { name: 'خروج از حساب' }).click()
    await page.waitForURL((url) => url.pathname === '/', { timeout: 10000 })
    await expect(page.locator('header').getByRole('button', { name: 'ورود به حساب کاربری' })).toBeVisible({ timeout: 8000 })

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should manage /account tabs, persist profile updates, add/default/delete addresses, and navigate orders cleanly', async ({ page }, testInfo) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)
    const testPhone = getTestPhone(testInfo.project.name)
    const isMobile = testInfo.project.name.includes('Mobile')

    await loginViaStandalonePage(page, testPhone)
    if (isMobile) {
      await page.setViewportSize({ width: 375, height: 812 })
    }
    await assertNoHorizontalOverflow(page)

    // 1. Profile tab: edit fullName + email -> persist across reload
    const profileTabBtn = page.getByTestId(isMobile ? 'mobile-tab-profile' : 'tab-profile')
    await profileTabBtn.click()
    await expect(page.getByRole('heading', { name: 'اطلاعات کاربری' })).toBeVisible({ timeout: 8000 })
    await assertNoHorizontalOverflow(page)

    const updatedName = isMobile ? 'سارا تست موبایل' : 'نگار تست دسکتاپ'
    const updatedEmail = isMobile ? 'sara.mobile@example.com' : 'negar.desktop@example.com'

    await page.locator('#profile-name').fill(updatedName)
    await page.locator('#profile-email').fill(updatedEmail)
    const profileSavePromise = page.waitForResponse((r) => r.url().includes('/api/user/profile') && r.request().method() === 'PUT')
    await page.getByRole('button', { name: 'ذخیره تغییرات' }).click()
    const profileRes = await profileSavePromise
    expect(profileRes.status()).toBe(200)

    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(page.locator('#profile-name')).toHaveValue(updatedName, { timeout: 10000 })
    await expect(page.locator('#profile-email')).toHaveValue(updatedEmail)

    // 2. Addresses tab: add address with Persian digits, set default, verify persistence, and clean up
    const addressesTabBtn = page.getByTestId(isMobile ? 'mobile-tab-addresses' : 'tab-addresses')
    await addressesTabBtn.click()
    await expect(page.getByRole('heading', { name: 'نشانی‌های ثبت‌شده' })).toBeVisible({ timeout: 8000 })
    await assertNoHorizontalOverflow(page)

    const uniqueTitle = `منزل تست ${Date.now().toString().slice(-4)}`
    await page.getByRole('button', { name: 'افزودن نشانی جدید' }).click()
    const addrDialog = page.locator('[role="dialog"]').last()
    await expect(addrDialog).toBeVisible({ timeout: 5000 })

    await addrDialog.locator('#addr-title').fill(uniqueTitle)
    await addrDialog.locator('#addr-fullname').fill(updatedName)
    await addrDialog.locator('#addr-phone').fill(toPersianDigits(testPhone))
    await expect(addrDialog.locator('#addr-phone')).toHaveValue(testPhone)
    await addrDialog.locator('#addr-postal').fill('۱۹۶۵۸۴۳۲۱۱')
    await expect(addrDialog.locator('#addr-postal')).toHaveValue('1965843211')
    await addrDialog.locator('#addr-province').selectOption('تهران')
    await addrDialog.locator('#addr-city').fill('تهران')
    await addrDialog.locator('#addr-city-listbox [role="option"]', { hasText: /^تهران$/ }).click()
    await addrDialog.locator('#addr-exact').fill('تهران، خیابان ولیعصر، کوچه نیلوفر، پلاک ۲۴')

    const createAddrPromise = page.waitForResponse((r) => r.url().includes('/api/user/addresses') && r.request().method() === 'POST')
    await addrDialog.getByRole('button', { name: 'ثبت نشانی' }).click()
    const createAddrRes = await createAddrPromise
    expect([200, 201]).toContain(createAddrRes.status())
    await expect(addrDialog).not.toBeVisible({ timeout: 8000 })
    await expect(page.getByText(uniqueTitle)).toBeVisible({ timeout: 8000 })

    // If not already default, click Set Default; then clean up by deleting the test address
    const cardLocator = page.locator('div.rounded-3xl').filter({ hasText: uniqueTitle }).first()
    const setDefaultBtn = cardLocator.getByRole('button', { name: 'انتخاب به عنوان پیش‌فرض' })
    if (await setDefaultBtn.isVisible()) {
      const defPromise = page.waitForResponse((r) => r.url().includes('/default') && r.request().method() === 'PUT')
      await setDefaultBtn.click()
      expect((await defPromise).status()).toBe(200)
      await expect(cardLocator.getByText('پیش‌فرض', { exact: true })).toBeVisible({ timeout: 5000 })
    }

    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(uniqueTitle)).toBeVisible({ timeout: 10000 })

    page.once('dialog', (dialog) => dialog.accept())
    const deletePromise = page.waitForResponse((r) => r.url().includes('/api/user/addresses/') && r.request().method() === 'DELETE')
    await cardLocator.getByRole('button', { name: 'حذف نشانی' }).click()
    expect((await deletePromise).status()).toBe(200)
    await expect(page.getByText(uniqueTitle)).not.toBeVisible({ timeout: 8000 })

    // 3. Orders tab & Wishlist link
    const ordersTabBtn = page.getByTestId(isMobile ? 'mobile-tab-orders' : 'tab-orders')
    await ordersTabBtn.click()
    await page.waitForLoadState('networkidle')
    await assertNoHorizontalOverflow(page)

    const wishlistLink = page.getByTestId(isMobile ? 'mobile-tab-wishlist' : 'tab-wishlist')
    await wishlistLink.click()
    await page.waitForURL((url) => url.pathname === '/wishlist', { timeout: 10000 })

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should validate /tracking not-found errors, lookup by ?code= and phone number, and verify 375px layout', async ({ page }, testInfo) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)
    const testPhone = getTestPhone(testInfo.project.name)
    const isMobile = testInfo.project.name.includes('Mobile')

    // Ensure at least one real order exists for testPhone so tracking runs against live backend DB
    await loginViaStandalonePage(page, testPhone)
    const ordersList = await page.evaluate(async () => {
      const token = window.localStorage.getItem('keras_auth_token')
      if (!token) return []
      const res = await fetch('/api/user/orders', { headers: { Authorization: `Bearer ${token}` } })
      return res.ok ? await res.json() : []
    })

    let orderNumber = Array.isArray(ordersList) && ordersList[0]?.orderNumber ? String(ordersList[0].orderNumber) : ''
    if (!orderNumber) {
      // Fallback: place 1 live card_to_card order if clean DB has no order for this phone
      await page.goto('/shop')
      await page.waitForLoadState('networkidle')
      const href = await page.locator('[data-testid="product-card"] a[href^="/products/"]').first().getAttribute('href')
      await page.goto(href!)
      await page.waitForLoadState('networkidle')
      const enabledSize = page.locator('button:not([disabled])').filter({ hasText: /^(XS|S|M|L|XL|Free Size|Free)$/ }).first()
      if (await enabledSize.isVisible()) await enabledSize.click()
      await page.locator('[data-testid="pdp-add-to-cart-btn"]').click()
      await expect(page.locator('[role="dialog"]').last()).toBeVisible({ timeout: 8000 })
      await page.goto('/checkout')
      await page.waitForLoadState('networkidle')
      await page.locator('#fullName').fill('سارا رضایی')
      await page.locator('#phoneNumber').fill(testPhone)
      await page.locator('#province').selectOption('تهران')
      await page.locator('#city').fill('تهران')
      await page.locator('#city-listbox [role="option"]', { hasText: /^تهران$/ }).click()
      await page.locator('#exactAddress').fill('تهران، خیابان شریعتی، کوچه بهار، پلاک ۱۵')
      await page.locator('#postalCode').fill('1965843211')
      await page.getByRole('button', { name: /انتخاب شیوه ارسال و پرداخت/ }).click()
      await page.getByText('واریز کارت به کارت مستقیم').click()
      await page.getByRole('button', { name: /ثبت نهایی سفارش و پرداخت/ }).click()
      await page.waitForURL(/\/checkout\/success/, { timeout: 15000 })
      const trackingLink = await page.locator('a[href^="/tracking?order="]').first().getAttribute('href')
      orderNumber = new URL(trackingLink!, 'http://localhost').searchParams.get('order') || ''
    }
    expect(orderNumber).toBeTruthy()

    if (isMobile) {
      await page.setViewportSize({ width: 375, height: 812 })
    }

    // 1. /tracking initial state + empty query + not-found error state
    await page.goto('/tracking')
    await page.waitForLoadState('networkidle')
    await expect(page.getByRole('heading', { name: 'سفارش خود را جستجو کنید' })).toBeVisible({ timeout: 8000 })
    await assertNoHorizontalOverflow(page)

    const searchInput = page.locator('input[placeholder*="KERAS-"]')
    await page.getByRole('button', { name: 'رهگیری', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'نتیجه‌ای یافت نشد' })).toBeVisible({ timeout: 5000 })

    await searchInput.fill('KERAS-NONEXISTENT-99999')
    await page.getByRole('button', { name: 'رهگیری', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'نتیجه‌ای یافت نشد' })).toBeVisible({ timeout: 8000 })

    // 2. Deep-link lookup with ?code=...
    await page.goto(`/tracking?code=${encodeURIComponent(orderNumber)}`)
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(orderNumber).first()).toBeVisible({ timeout: 10000 })
    await expect(page.getByText('کد رهگیری پستی')).toBeVisible()
    await expect(page.getByText('اقلام موجود در این مرسوله')).toBeVisible()
    await assertNoHorizontalOverflow(page)

    // 3. Clear search and search by phone number with Persian digits
    await page.getByRole('button', { name: 'پاک کردن جستجو' }).click()
    await expect(page.getByRole('heading', { name: 'سفارش خود را جستجو کنید' })).toBeVisible({ timeout: 5000 })

    await searchInput.fill(toPersianDigits(testPhone))
    await page.getByRole('button', { name: 'رهگیری', exact: true }).click()
    await expect(page.getByText('کد رهگیری پستی')).toBeVisible({ timeout: 10000 })
    await expect(page).toHaveURL(new RegExp(`order=${testPhone}`))

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })
})
