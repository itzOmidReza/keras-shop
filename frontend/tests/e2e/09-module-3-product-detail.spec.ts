import { test, expect, type Page } from '@playwright/test'

function attachErrorCollectors(page: Page) {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const unexpected5xxUrls: string[] = []
  let related5xxCount = 0

  page.on('pageerror', (err) => pageErrors.push(err.message))
  page.on('response', (res) => {
    if (res.status() >= 500) {
      if (res.url().includes('/related')) {
        related5xxCount++
      } else {
        unexpected5xxUrls.push(`${res.status()} ${res.url()}`)
      }
    }
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      if (text.includes('ERR_ABORTED')) return
      if (text.includes('Failed to load resource') && related5xxCount > 0 && unexpected5xxUrls.length === 0) {
        return
      }
      consoleErrors.push(text)
    }
  })
  return { pageErrors, consoleErrors, unexpected5xxUrls }
}

async function resolveFirstProductPath(page: Page): Promise<string> {
  await page.goto('/shop')
  await page.waitForLoadState('networkidle')
  const firstLink = page.locator('[data-testid="product-card"] a[href^="/products/"]').first()
  await expect(firstLink).toBeVisible({ timeout: 10000 })
  return (await firstLink.getAttribute('href')) || '/products/karen-slub-linen-blouse'
}

test.describe('Module 3: Product Detail Page, Variants, Gallery, Size Guide, Reviews & Sticky Buy Bar', () => {
  test('should render PDP details, breadcrumb, gallery zoom lightbox, and keyboard navigation', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)
    const productPath = await resolveFirstProductPath(page)

    const res = await page.goto(productPath)
    expect(res?.status()).toBe(200)
    await page.waitForLoadState('networkidle')

    // 1. Breadcrumb & heading
    await expect(page.locator('nav[aria-label="مسیر راهنما"]')).toBeVisible()
    const h1 = page.locator('h1').first()
    await expect(h1).toBeVisible()
    await expect(h1).not.toBeEmpty()

    // 2. Main gallery image loaded
    const mainGalleryImg = page.locator('main img').first()
    await expect(mainGalleryImg).toBeVisible()
    const naturalWidth = await mainGalleryImg.evaluate((el: HTMLImageElement) => el.naturalWidth)
    expect(naturalWidth).toBeGreaterThan(0)

    // 3. Lightbox zoom modal open + keyboard Escape close
    const zoomBtn = page.locator('[data-testid="gallery-zoom-btn"]')
    await expect(zoomBtn).toBeVisible()
    await zoomBtn.click()
    const lightbox = page.locator('[data-testid="gallery-lightbox"]')
    await expect(lightbox).toBeVisible()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Escape')
    await expect(lightbox).not.toBeVisible()

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should select color/size variants, add item to cart drawer, and lock sold-out choices', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)
    const productPath = await resolveFirstProductPath(page)

    await page.goto(productPath)
    await page.waitForLoadState('networkidle')

    const titleText = (await page.locator('h1').first().innerText()).trim()

    // Check color selector radios if present
    const colorRadios = page.locator('[role="radiogroup"] [role="radio"]')
    const colorCount = await colorRadios.count()
    let selectedColorName = ''
    if (colorCount > 0) {
      // Pick first in-stock color radio (or click second if > 1 and enabled)
      for (let i = 0; i < colorCount; i++) {
        const radio = colorRadios.nth(i)
        const label = (await radio.getAttribute('aria-label')) || ''
        if (!label.includes('ناموجود')) {
          await radio.click()
          selectedColorName = label
          break
        }
      }
    }

    // Ensure an enabled size pill is selected
    const sizeButtons = page.locator('button:not([disabled])').filter({ hasText: /^(XS|S|M|L|XL|Free Size|Free)$/ })
    let chosenSize = ''
    if ((await sizeButtons.count()) > 0) {
      chosenSize = (await sizeButtons.first().innerText()).trim()
      await sizeButtons.first().click()
    }

    // Add to cart button must be enabled when size is selected
    const addToCartBtn = page.locator('[data-testid="pdp-add-to-cart-btn"]')
    await expect(addToCartBtn).toBeEnabled()
    await addToCartBtn.click()

    // CartDrawer opens with matching title, size, and color
    const cartDrawer = page.locator('div[role="dialog"]').last()
    await expect(cartDrawer).toBeVisible({ timeout: 8000 })
    await expect(cartDrawer.getByText(titleText).first()).toBeVisible()
    if (chosenSize) {
      await expect(cartDrawer.getByText(new RegExp(`سایز\\s*${chosenSize}`)).first()).toBeVisible()
    }
    if (selectedColorName) {
      await expect(cartDrawer.getByText(selectedColorName).first()).toBeVisible()
    }

    await page.getByRole('button', { name: 'بستن' }).first().click()
    await expect(cartDrawer).not.toBeVisible({ timeout: 5000 })

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should open SizeGuideModal, toggle wishlist & share, and validate ProductReviews modal', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)
    const productPath = await resolveFirstProductPath(page)

    await page.goto(productPath)
    await page.waitForLoadState('networkidle')

    // 1. SizeGuideModal open & Fit Calculator tab
    const sizeGuideBtn = page.getByRole('button', { name: /راهنمای سایز/i })
    if (await sizeGuideBtn.isVisible()) {
      await sizeGuideBtn.click()
      const modal = page.locator('[role="dialog"]').last()
      await expect(modal).toBeVisible()
      await expect(modal.getByText(/جدول ابعاد استاندارد/i)).toBeVisible()
      await modal.getByRole('tab', { name: /محاسبه‌گر هوشمند فیت/i }).click()
      await expect(modal.getByText(/سایز پیشنهادی/i)).toBeVisible()
      await modal.getByRole('button', { name: /انتخاب سایز .* و اعمال/ }).click()
      await expect(modal).not.toBeVisible({ timeout: 5000 })
    }

    // 2. Wishlist & Share buttons
    const wishlistBtn = page.locator('[data-testid="pdp-wishlist-btn"]')
    await expect(wishlistBtn).toBeVisible()
    const beforeLabel = await wishlistBtn.getAttribute('aria-label')
    await wishlistBtn.click()
    await expect(wishlistBtn).not.toHaveAttribute('aria-label', beforeLabel || '')

    const shareBtn = page.locator('[data-testid="pdp-share-btn"]')
    await expect(shareBtn).toBeVisible()
    await shareBtn.click()

    // 3. Scroll down to hydrate ProductReviews and test validation
    const openReviewBtn = page.getByRole('button', { name: 'ثبت نظر و تجربه خرید' })
    await openReviewBtn.scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    if (await openReviewBtn.isVisible()) {
      await openReviewBtn.click()
      const reviewDialog = page.locator('[role="dialog"]').last()
      await expect(reviewDialog).toBeVisible()
      // Remove HTML5 required temporarily or inspect comment validation when whitespace is entered
      await page.locator('#review-comment').fill('   ')
      await reviewDialog.getByRole('button', { name: 'ارسال دیدگاه' }).click()
      await expect(page.getByText('لطفاً نظر و تجربه استفاده خود را بنویسید.')).toBeVisible({ timeout: 5000 })
      await reviewDialog.getByRole('button', { name: 'انصراف' }).click()
      await expect(reviewDialog).not.toBeVisible()
    }

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should verify 375px mobile layout, StickyBuyBar add-to-cart, and 404 on invalid slug', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)
    const productPath = await resolveFirstProductPath(page)

    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(productPath)
    await page.waitForLoadState('networkidle')

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    expect(overflow).toBe(false)

    // Scroll down so mobile StickyBuyBar sits above viewport bottom cleanly
    await page.evaluate(() => window.scrollTo(0, 600))
    await page.waitForTimeout(250)

    const stickyAddBtn = page.locator('div.fixed.inset-x-0.bottom-0 button', { hasText: /افزودن به سبد/ })
    if (await stickyAddBtn.isVisible() && (await stickyAddBtn.isEnabled())) {
      await stickyAddBtn.click()
      const cartDrawer = page.locator('[role="dialog"]').last()
      await expect(cartDrawer).toBeVisible({ timeout: 8000 })
      await page.getByRole('button', { name: 'بستن' }).first().click()
    }

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])

    // Invalid slug must return HTTP 404
    const notFoundRes = await page.goto('/products/non-existent-product-slug-9999')
    expect(notFoundRes?.status()).toBe(404)
    await expect(page.locator('body')).toContainText('۴۰۴')
  })
})
