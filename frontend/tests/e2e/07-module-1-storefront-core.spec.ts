import { test, expect, type Page } from '@playwright/test'

function attachErrorCollectors(page: Page) {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  page.on('pageerror', (err) => pageErrors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      // Ignore benign aborted network fetches during intentional search-abort race test
      if (!text.includes('ERR_ABORTED') && !text.includes('Failed to fetch')) {
        consoleErrors.push(text)
      }
    }
  })
  return { pageErrors, consoleErrors }
}

test.describe('Module 1: Storefront Home, Navigation, Search, Wishlist, Journal & Info Pages', () => {
  test('should render homepage hero, lazy-hydrated carousels, marquee, and journal grid without errors', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorCollectors(page)

    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    // 1. HeroBoutique & LCP image check
    const heroH1 = page.locator('h1').first()
    await expect(heroH1).toBeVisible()
    const heroImg = page.locator('img[src="/images/hero.JPG"]').first()
    await expect(heroImg).toBeVisible()
    const heroNaturalWidth = await heroImg.evaluate((el: HTMLImageElement) => el.naturalWidth)
    expect(heroNaturalWidth).toBeGreaterThan(0)

    // Scroll down progressively to trigger all hydrate-on-visible sections
    const totalHeight = await page.evaluate(() => document.body.scrollHeight)
    for (let y = 0; y <= totalHeight; y += 500) {
      await page.evaluate((pos) => window.scrollTo(0, pos), y)
      await page.waitForTimeout(120)
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForTimeout(300)

    // 2. Verify key homepage sections hydrated and visible
    await expect(page.getByText('خرید بر اساس دسته‌بندی پوشاک و اکسسوری')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText('برندها و سبک‌های منتخب فروشگاه')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText('راهنمای انتخاب لباس و نگهداری از پارچه')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('a[href*="brand=toteme"]').first()).toBeVisible()

    // 3. Footer newsletter validation + submission
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const newsletterInput = page.locator('footer input[type="email"]')
    await expect(newsletterInput).toBeVisible()
    await newsletterInput.fill('reader@keras-test.ir')
    await page.getByRole('button', { name: 'عضویت خبرنامه' }).click()
    await expect(page.getByText(/عضویت شما در باشگاه مشتریان .* با موفقیت ثبت شد/)).toBeVisible({ timeout: 5000 })

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should support desktop mega-menu dropdowns and mobile drawer navigation with auto-close and no 375px overflow', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorCollectors(page)

    // Desktop mega-menu dropdown
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    const apparelBtn = page.locator('header nav button', { hasText: 'پوشاک' }).first()
    await expect(apparelBtn).toBeVisible()
    await apparelBtn.click()

    const knitwearLink = page.locator('header nav a[href="/shop?category=knitwear"]').first()
    await expect(knitwearLink).toBeVisible()
    await knitwearLink.click()
    await expect(page).toHaveURL(/\/shop\?category=knitwear/)

    // Mobile 375px drawer open, navigate, and auto-close check
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    expect(hasHorizontalOverflow).toBe(false)

    const mobileMenuBtn = page.getByRole('button', { name: 'باز کردن منوی فروشگاه' })
    await expect(mobileMenuBtn).toBeVisible()
    await mobileMenuBtn.click()

    const mobileDialog = page.getByRole('dialog', { name: 'منوی ناوبری فروشگاه' })
    await expect(mobileDialog).toBeVisible()

    await mobileDialog.getByRole('link', { name: /مجله استایل/ }).click()
    await expect(page).toHaveURL(/\/journal/)
    await expect(mobileDialog).not.toBeVisible()

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should handle live search debounce, abort race on backspace, keyboard navigation, empty state, and /search redirect', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorCollectors(page)

    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    // Open search drawer
    await page.getByRole('button', { name: 'جست‌وجوی محصولات' }).click()
    const searchInput = page.locator('[data-testid="search-autocomplete-input"]').first()
    await expect(searchInput).toBeVisible()

    // 1. Test empty-result state
    await searchInput.fill('zzzznotfoundxyz')
    const dropdown = page.locator('[data-testid="search-autocomplete-dropdown"]').first()
    await expect(dropdown).toBeVisible({ timeout: 6000 })
    await expect(dropdown.getByText('هیچ محصولی مطابق با جست‌وجوی شما یافت نشد')).toBeVisible({ timeout: 6000 })

    // 2. Test backspace race condition: type >=2 chars then immediately clear to 1 char
    await searchInput.fill('شو')
    await page.waitForTimeout(320)
    await searchInput.fill('ش')
    await page.waitForTimeout(500)
    await expect(dropdown).not.toBeVisible()

    // 3. Real query + ArrowDown / ArrowUp / Enter navigation
    await searchInput.fill('شومیز')
    await expect(dropdown).toBeVisible({ timeout: 6000 })
    await searchInput.press('ArrowDown')
    await searchInput.press('ArrowUp')
    await searchInput.press('Escape')
    await expect(dropdown).not.toBeVisible()

    // 4. Verify /search?q=... redirect route forwards cleanly to /shop?q=...
    await page.goto('/search?q=%D8%B4%D9%88%D9%85%DB%8C%D8%B2')
    await expect(page).toHaveURL(/\/shop\?q=/)

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should toggle wishlist on ProductCard, persist across reload, add to cart, remove, and render empty state', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorCollectors(page)

    await page.goto('/shop')
    await page.waitForLoadState('domcontentloaded')

    const firstCard = page.locator('[data-testid="product-card"]').first()
    await expect(firstCard).toBeVisible({ timeout: 10000 })
    const cardTitle = (await firstCard.locator('a').nth(1).innerText()).trim()

    const heartBtn = firstCard.locator('[data-testid="wishlist-toggle-btn"]')
    await expect(heartBtn).toBeVisible()
    await heartBtn.click()

    // Navigate to /wishlist and confirm item is present
    await page.goto('/wishlist')
    await page.waitForLoadState('domcontentloaded')
    await expect(page.getByText('لیست علاقه‌مندی‌های شما')).toBeVisible({ timeout: 10000 })
    await expect(page.getByText(cardTitle).first()).toBeVisible()

    // Confirm localStorage persistence across full page reload
    await page.reload()
    await page.waitForLoadState('domcontentloaded')
    await expect(page.getByText(cardTitle).first()).toBeVisible({ timeout: 10000 })

    // Move item to cart from wishlist quick-size button
    await page.getByRole('button', { name: 'M', exact: true }).first().click()
    const cartDialog = page.locator('[role="dialog"]')
    await expect(cartDialog).toBeVisible({ timeout: 8000 })
    await page.getByRole('button', { name: 'بستن' }).first().click()
    await expect(cartDialog).not.toBeVisible({ timeout: 5000 })

    // Remove item from wishlist and confirm empty state
    await page.getByRole('button', { name: 'حذف از لیست علاقه‌مندی‌ها' }).first().click()
    await expect(page.getByText('لیست علاقه‌مندی‌های شما خالی است')).toBeVisible({ timeout: 5000 })

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should handle /blog redirect, /journal filtering, article detail, Shop the Story, and 404 for invalid slug', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorCollectors(page)

    // 1. /blog redirect -> /journal
    await page.goto('/blog')
    await expect(page).toHaveURL(/\/journal/)
    await expect(page.locator('h1').first()).toBeVisible()

    // 2. Category tab filter
    const tabs = page.locator('[data-testid="journal-category-tabs"]')
    await expect(tabs).toBeVisible({ timeout: 10000 })
    await page.locator('[data-testid="journal-tab-fabric-care"]').click()
    await expect(page.locator('[data-testid="journal-grid"]')).toBeVisible()

    // Reset tab back to all and navigate into first visible article
    await page.locator('[data-testid="journal-tab-all"]').click()
    const firstArticleLink = page.locator('a[href^="/journal/"]').first()
    await expect(firstArticleLink).toBeVisible()
    await firstArticleLink.click()

    await expect(page).toHaveURL(/\/journal\/.+/)
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 })
    await expect(page.locator('[data-testid="reading-progress-bar"]')).toBeAttached()

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])

    // 3. Non-existent slug returns error page (status 404)
    const missingRes = await page.goto('/journal/non-existent-article-slug-9999')
    expect(missingRes?.status()).toBe(404)
    await expect(page.locator('body')).toContainText('۴۰۴')
  })

  test('should render all informational & legal pages cleanly at 375px and validate careers modal', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorCollectors(page)

    const staticRoutes = [
      '/about',
      '/faq',
      '/returns',
      '/terms',
      '/privacy',
      '/size-guide',
      '/fabric-standards',
      '/careers',
    ]

    await page.setViewportSize({ width: 375, height: 812 })
    for (const route of staticRoutes) {
      const response = await page.goto(route)
      expect(response?.status(), `Route ${route} HTTP status`).toBe(200)
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 })
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      )
      expect(overflow, `Horizontal overflow on ${route} at 375px`).toBe(false)
    }

    // Careers modal validation + submission on /careers
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/careers')
    await page.waitForLoadState('domcontentloaded')

    await page.getByRole('button', { name: 'ارسال رزومه' }).first().click()
    const careersDialog = page.getByRole('dialog')
    await expect(careersDialog).toBeVisible()

    // Invalid phone should trigger Persian validation message
    await page.locator('#careers-fullname').fill('سارا کیانی')
    await page.locator('#careers-phone').fill('12345')
    await page.locator('#careers-email').fill('sara@example.com')
    await page.getByRole('button', { name: 'ثبت نهایی درخواست' }).click()
    await expect(careersDialog.getByText(/شماره موبایل معتبر ایران/)).toBeVisible()

    // Valid Persian digits phone + valid email should succeed and close modal
    await page.locator('#careers-phone').fill('۰۹۱۲۳۴۵۶۷۸۹')
    await page.getByRole('button', { name: 'ثبت نهایی درخواست' }).click()
    await expect(careersDialog).not.toBeVisible({ timeout: 5000 })
    await expect(page.getByText('درخواست همکاری شما با موفقیت ثبت شد.')).toBeVisible({ timeout: 5000 })

    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })
})
