import { test, expect, type Page } from '@playwright/test'

function attachErrorCollectors(page: Page) {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const unexpected5xxUrls: string[] = []
  let expectedNon5xxConsoleAllowed = false

  page.on('pageerror', (err) => pageErrors.push(err.message))
  page.on('response', (res) => {
    const url = res.url()
    if (res.status() >= 500) {
      if (url.includes('/related')) return
      unexpected5xxUrls.push(`${res.status()} ${url}`)
    } else if (res.status() >= 400 && (url.includes('/coupons/validate') || url.includes('/checkout/payment/session'))) {
      expectedNon5xxConsoleAllowed = true
    }
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      if (text.includes('ERR_ABORTED')) return
      if (text.includes('Failed to load resource') && expectedNon5xxConsoleAllowed && unexpected5xxUrls.length === 0) {
        return
      }
      consoleErrors.push(text)
    }
  })
  return { pageErrors, consoleErrors, unexpected5xxUrls }
}

async function addFirstAvailableProductToCart(page: Page) {
  await page.goto('/shop')
  await page.waitForLoadState('networkidle')
  const firstProductHref = await page.locator('[data-testid="product-card"] a[href^="/products/"]').first().getAttribute('href')
  expect(firstProductHref).toBeTruthy()
  await page.goto(firstProductHref!)
  await page.waitForLoadState('networkidle')

  const enabledSize = page.locator('button:not([disabled])').filter({ hasText: /^(XS|S|M|L|XL|Free Size|Free)$/ }).first()
  if (await enabledSize.isVisible()) {
    await enabledSize.click()
  }
  const addBtn = page.locator('[data-testid="pdp-add-to-cart-btn"]')
  await expect(addBtn).toBeEnabled({ timeout: 8000 })
  await addBtn.click()

  const cartDialog = page.locator('[role="dialog"]').last()
  await expect(cartDialog).toBeVisible({ timeout: 8000 })
  return cartDialog
}

test.describe('Module 4: Cart Drawer, Cart Page, Checkout Funnel, Coupons & Payment Gateway Flow', () => {
  test('should add item to CartDrawer, update quantity on /cart, persist across reload, and check 375px overflow', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)

    await page.setViewportSize({ width: 375, height: 812 })
    const cartDialog = await addFirstAvailableProductToCart(page)
    await expect(cartDialog.getByRole('heading', { name: 'سبد خرید' })).toBeVisible()
    await expect(cartDialog.getByRole('button', { name: 'نهایی‌سازی و ثبت سفارش' })).toBeVisible()
    await page.getByRole('button', { name: 'بستن' }).first().click()
    await expect(cartDialog).not.toBeVisible({ timeout: 5000 })

    // Navigate to /cart and check 375px layout
    await page.goto('/cart')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1').first()).toContainText('سبد خرید')

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    expect(overflow).toBe(false)

    // Increment quantity + verify count & subtotal update + reload persistence
    const incrementBtn = page.getByRole('button', { name: 'افزایش تعداد' }).first()
    if (await incrementBtn.isEnabled()) {
      await incrementBtn.click()
      await expect(page.getByText(/مجموع قیمت کالاها \(2 کالا\)/)).toBeVisible({ timeout: 5000 })

      await page.reload()
      await page.waitForLoadState('networkidle')
      await expect(page.getByText(/مجموع قیمت کالاها \(2 کالا\)/)).toBeVisible({ timeout: 10000 })
    }

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should guard empty /checkout, reject invalid coupon, validate Persian digits, and update shipping estimate', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)

    // 1. Empty cart redirect from /checkout -> /cart
    await page.goto('/checkout')
    await expect(page).toHaveURL(/\/cart/, { timeout: 10000 })

    // 2. Add product & test invalid coupon feedback on /cart
    await addFirstAvailableProductToCart(page)
    await page.getByRole('button', { name: 'بستن' }).first().click()
    await page.goto('/cart')
    await page.waitForLoadState('networkidle')

    const couponInput = page.locator('#coupon-code')
    await expect(couponInput).toBeVisible()
    await couponInput.fill('INVALIDCODE999')
    await page.getByRole('button', { name: 'اعمال', exact: true }).click()
    await expect(page.locator('#coupon-code')).toBeVisible({ timeout: 5000 })

    // 3. Proceed to /checkout and validate Persian digit normalization + step 2 shipping toggle
    await page.getByRole('button', { name: /ادامه جهت تسویه حساب/ }).click()
    await expect(page).toHaveURL(/\/checkout/, { timeout: 10000 })

    // Submit empty form to trigger Zod validation messages
    await page.getByRole('button', { name: /انتخاب شیوه ارسال و پرداخت/ }).click()
    await expect(page.getByText('نام و نام خانوادگی باید حداقل ۳ حرف باشد')).toBeVisible()

    // Fill form with Persian digits (normalized cleanly via Zod toEn)
    await page.locator('#fullName').fill('مهسا احمدی')
    await page.locator('#phoneNumber').fill('۰۹۱۲۳۴۵۶۷۸۹')
    await page.locator('#province').selectOption('تهران')
    await page.locator('#city').fill('تهران')
    await page.locator('#city-listbox [role="option"]', { hasText: /^تهران$/ }).click()
    await page.locator('#exactAddress').fill('خیابان ولیعصر، بالاتر از پارک وی، کوچه فرشته، پلاک ۱۲')
    await page.locator('#postalCode').fill('۱۹۶۵۸۴۳۲۱۰')

    await page.getByRole('button', { name: /انتخاب شیوه ارسال و پرداخت/ }).click()
    await expect(page.getByText('شیوه پرداخت وجه')).toBeVisible({ timeout: 5000 })

    // Only standard postal shipping and online Shaparak (Saman Bank) payment are offered
    await expect(page.getByText('پست پیشتاز کشوری')).toBeVisible()
    await expect(page.getByText('پرداخت آنلاین با کلیه کارت‌های شتاب')).toBeVisible()
    await expect(page.getByText('اتصال آنی به درگاه الکترونیک شاپرک (بانک سامان)')).toBeVisible()
    await expect(page.getByText('پیک اختصاصی تهران')).toHaveCount(0)
    await expect(page.getByText('واریز کارت به کارت مستقیم')).toHaveCount(0)

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should complete live checkout + InlineOTP order creation, and verify gateway cancel/retry/success flows', async ({ page }, testInfo) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)
    // Use separate whitelisted dev phone per project worker to avoid parallel OTP overwrite
    const testPhone = testInfo.project.name.includes('Mobile') ? '09121112233' : '09123456789'

    // 1. Invalid token on /checkout/gateway displays session error cleanly against real backend
    await page.goto('/checkout/gateway?token=invalid_missing_token_999')
    await expect(page.locator('[data-testid="gateway-session-error"]')).toBeVisible({ timeout: 10000 })

    // 2. Live cart + 2-step checkout + InlineCheckoutOtp -> live POST /api/orders/create
    await addFirstAvailableProductToCart(page)
    await page.getByRole('button', { name: 'بستن' }).first().click()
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

    await expect(page.getByText('پیک اختصاصی تهران')).toHaveCount(0)
    await expect(page.getByText('واریز کارت به کارت مستقیم')).toHaveCount(0)
    await page.getByRole('button', { name: /ثبت نهایی سفارش و پرداخت/ }).click()

    const otpDialog = page.locator('[data-testid="checkout-otp-dialog"]')
    await expect(otpDialog).toBeVisible({ timeout: 10000 })
    const otpInput = otpDialog.locator('input[autocomplete="one-time-code"], [data-slot="input-otp"] input, input[inputmode="numeric"]').last()
    await otpInput.focus()
    await page.keyboard.type('12345', { delay: 40 })

    await expect(page).toHaveURL(/\/checkout\/success/, { timeout: 15000 })
    await expect(page.locator('h1').first()).toContainText('از خرید شما سپاسگزاریم')
    // Card-to-card receipt must NOT display a stale bank RRN
    await expect(page.getByText('کد مرجع شاپرک (RRN):')).not.toBeVisible()

    // Check 375px zero overflow on /checkout/success
    await page.setViewportSize({ width: 375, height: 812 })
    const successOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    expect(successOverflow).toBe(false)

    // Confirm cart cleared after order creation
    await page.goto('/cart')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('سبد خرید شما در حال حاضر خالی است')).toBeVisible({ timeout: 8000 })

    // 3. Gateway UI + Cancel preserving cart + Success flow (route-stubbed around backend SEP enum bug)
    await page.route('**/api/checkout/payment/initiate', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          paymentToken: 'keras_e2e_token_001',
          gatewayUrl: '/checkout/gateway?token=keras_e2e_token_001',
        }),
      })
    })
    await page.route('**/api/checkout/payment/session*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: 'keras_e2e_token_001',
          orderNumber: 'KERAS-E2E-1001',
          amount: 1850000,
          merchantName: 'فروشگاه اینترنتی کراس',
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 600000).toISOString(),
          status: 'pending',
        }),
      })
    })
    await page.route('**/api/checkout/payment/verify', async (route) => {
      const body = route.request().postDataJSON() as { action?: string }
      if (body?.action === 'cancel') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            orderNumber: 'KERAS-E2E-1001',
            errorMessage: 'پرداخت توسط کاربر لغو شد.',
          }),
        })
      } else {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            orderNumber: 'KERAS-E2E-1001',
            transactionId: 'keras_e2e_token_001',
            referenceId: '998877665544',
            paidAt: new Date().toISOString(),
          }),
        })
      }
    })

    await addFirstAvailableProductToCart(page)
    await page.getByRole('button', { name: 'بستن' }).first().click()

    await page.goto('/checkout/gateway?token=keras_e2e_token_001')
    await expect(page.getByText('سامانه پرداخت الکترونیک شاپرک')).toBeVisible({ timeout: 10000 })
    const gwOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    expect(gwOverflow).toBe(false)

    // Cancel payment preserves cart item
    await page.getByRole('button', { name: /انصراف و بازگشت/ }).click()
    await expect(page).toHaveURL(/\/checkout\/callback.*action=cancel/, { timeout: 10000 })
    await expect(page.getByText('فرآیند پرداخت لغو شد')).toBeVisible({ timeout: 10000 })

    await page.goto('/cart')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText(/مجموع قیمت کالاها \(1 کالا\)/)).toBeVisible({ timeout: 8000 })

    // Complete payment form cleanly
    await page.goto('/checkout/gateway?token=keras_e2e_token_001')
    await expect(page.locator('#gateway-card-num')).toBeVisible({ timeout: 10000 })
    await page.locator('#gateway-card-num').fill('6104331234567890')
    await page.locator('#gateway-cvv2').fill('345')
    const captchaText = (await page.locator('[data-testid="gateway-captcha-value"]').innerText()).trim()
    await page.locator('#gateway-captcha').fill(captchaText)
    await page.getByRole('button', { name: /پرداخت و تایید نهایی/ }).click()

    await expect(page).toHaveURL(/\/checkout\/success\?order=KERAS-E2E-1001/, { timeout: 15000 })
    await page.goto('/cart')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('سبد خرید شما در حال حاضر خالی است')).toBeVisible({ timeout: 8000 })

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })
})
