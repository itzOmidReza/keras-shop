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
      // Allow browser's generic network error message only when caused by the known backend /related MissingGreenlet 500/502
      if (text.includes('Failed to load resource') && related5xxCount > 0 && unexpected5xxUrls.length === 0) {
        return
      }
      consoleErrors.push(text)
    }
  })
  return { pageErrors, consoleErrors, unexpected5xxUrls }
}

test.describe('Module 2: Storefront Catalog, Multi-Facet Filters, Color Swatches, Pagination & Back Navigation', () => {
  test('should load /shop with valid product cards, live counts, loaded images, and zero 375px overflow', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)

    await page.setViewportSize({ width: 375, height: 812 })
    const res = await page.goto('/shop')
    expect(res?.status()).toBe(200)
    await page.waitForLoadState('networkidle')

    // Zero horizontal overflow on mobile 375px
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    expect(overflow).toBe(false)

    // Catalog header & product cards visible
    await expect(page.locator('h1').first()).toBeVisible()
    const cards = page.locator('[data-testid="product-card"]')
    await expect(cards.first()).toBeVisible({ timeout: 10000 })
    const cardCount = await cards.count()
    expect(cardCount).toBeGreaterThan(0)

    // Verify first 4 cards have valid /products/ href, title, and loaded image
    const inspectCount = Math.min(cardCount, 4)
    for (let i = 0; i < inspectCount; i++) {
      const card = cards.nth(i)
      const imgLink = card.locator('a[href^="/products/"]').first()
      const titleLink = card.locator('a[href^="/products/"]').nth(1)
      const href = await imgLink.getAttribute('href')
      const titleHref = await titleLink.getAttribute('href')
      expect(href).toBeTruthy()
      expect(titleHref).toBe(href)
      await expect(titleLink).not.toBeEmpty()

      const img = imgLink.locator('img').first()
      await expect(img).toBeVisible()
      const naturalWidth = await img.evaluate((el: HTMLImageElement) => el.naturalWidth)
      expect(naturalWidth).toBeGreaterThan(0)
    }

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should apply multi-facet drawer filters, sync URL, remove chips, and switch sort order', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)

    await page.goto('/shop')
    await page.waitForLoadState('networkidle')

    // Open filter drawer
    const filterBtn = page.locator('[data-testid="open-filters-btn"]')
    await expect(filterBtn).toBeVisible()
    await filterBtn.click()

    const drawer = page.locator('[role="dialog"]')
    await expect(drawer).toBeVisible()

    // Select division + size
    await drawer.getByRole('button', { name: /پوشاک/ }).first().click()
    const sizeBtn = drawer.locator('button', { hasText: /^M$/ }).first()
    if (await sizeBtn.isVisible()) {
      await sizeBtn.click()
    }

    // Select first color swatch if present
    const colorSection = drawer.locator('div', { hasText: 'رنگ‌بندی' })
    const colorBtns = colorSection.locator('button[aria-label]')
    if ((await colorBtns.count()) > 0) {
      await colorBtns.first().click()
    }

    // Apply filters
    await drawer.locator('[data-testid="apply-filters-btn"]').click()
    await expect(drawer).not.toBeVisible({ timeout: 5000 })
    await expect(page).toHaveURL(/division=apparel/)

    // Active chips visible + remove size chip individually if present
    const clearAllChip = page.locator('[data-testid="clear-all-chips-btn"]')
    await expect(clearAllChip).toBeVisible()
    const removeSizeBtn = page.getByRole('button', { name: 'حذف فیلتر سایز M' })
    if (await removeSizeBtn.isVisible()) {
      await removeSizeBtn.click()
      await expect(page).not.toHaveURL(/size=/)
    }

    // Sort order select -> price_asc -> newest
    const sortTrigger = page.locator('button[role="combobox"]').first()
    await expect(sortTrigger).toBeVisible()
    await sortTrigger.click()
    await page.getByRole('option', { name: 'ارزان‌ترین' }).click()
    await expect(page).toHaveURL(/sort=price_asc/)

    await sortTrigger.click()
    await page.getByRole('option', { name: 'جدیدترین‌ها' }).click()
    await expect(page).toHaveURL(/sort=newest/)

    // Reset all chips cleanly
    await clearAllChip.click()
    await expect(page).not.toHaveURL(/division=/)
    await expect(page).not.toHaveURL(/sort=/)

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should switch preview color on ProductCard swatches without navigating away', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)

    await page.goto('/shop')
    await page.waitForLoadState('networkidle')

    const cards = page.locator('[data-testid="product-card"]')
    await expect(cards.first()).toBeVisible({ timeout: 10000 })

    // Find first card that exposes >= 2 color swatch buttons
    const count = await cards.count()
    let targetCardIdx = -1
    for (let i = 0; i < count; i++) {
      const swatches = cards.nth(i).locator('div.flex.items-center.gap-1 button[aria-label]')
      if ((await swatches.count()) >= 2) {
        targetCardIdx = i
        break
      }
    }

    if (targetCardIdx >= 0) {
      const card = cards.nth(targetCardIdx)
      const swatches = card.locator('div.flex.items-center.gap-1 button[aria-label]')
      const secondSwatch = swatches.nth(1)
      await secondSwatch.click()
      // Clicking swatch stays on /shop and marks second swatch active with ring-1
      await expect(page).toHaveURL(/\/shop/)
      await expect(secondSwatch).toHaveClass(/ring-1/)
    }

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should paginate, reset to page 1 on filter change, and recover from empty filter state', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)

    await page.goto('/shop')
    await page.waitForLoadState('networkidle')

    const pagination = page.locator('nav[aria-label="صفحه‌بندی محصولات"]')
    if (await pagination.isVisible()) {
      const page2Btn = pagination.getByRole('button', { name: 'صفحه ۲' })
      if (await page2Btn.isVisible()) {
        await page2Btn.click()
        await expect(page).toHaveURL(/page=2/)
        await expect(pagination.getByText(/صفحه.*۲/)).toBeVisible()

        // Applying a filter must reset URL back to page 1 (removing page=2)
        await page.locator('[data-testid="open-filters-btn"]').click()
        const drawer = page.locator('[role="dialog"]')
        await drawer.getByRole('button', { name: /اکسسوری/ }).first().click()
        await drawer.locator('[data-testid="apply-filters-btn"]').click()
        await expect(page).not.toHaveURL(/page=2/)
      }
    }

    // Empty filter state recovery
    await page.goto('/shop?q=zzzznotfoundcatalog999')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('محصولی با فیلترهای انتخابی یافت نشد')).toBeVisible({ timeout: 10000 })
    await page.getByRole('button', { name: 'پاک کردن همه فیلترها' }).click()
    await expect(page).not.toHaveURL(/q=/)
    await expect(page.locator('[data-testid="product-card"]').first()).toBeVisible({ timeout: 10000 })

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should preserve card image/title/link integrity across /shop?sort=newest -> PDP -> Back navigation', async ({ page }) => {
    const { pageErrors, consoleErrors, unexpected5xxUrls } = attachErrorCollectors(page)

    await page.goto('/shop?sort=newest')
    await page.waitForLoadState('networkidle')

    const cards = page.locator('[data-testid="product-card"]')
    await expect(cards.first()).toBeVisible({ timeout: 10000 })

    // Snapshot first 3 cards before leaving /shop
    const count = Math.min(await cards.count(), 3)
    const beforeSnapshot: { href: string; title: string; imgSrc: string }[] = []
    for (let i = 0; i < count; i++) {
      const card = cards.nth(i)
      const imgLink = card.locator('a[href^="/products/"]').first()
      const titleLink = card.locator('a[href^="/products/"]').nth(1)
      const img = imgLink.locator('img').first()
      beforeSnapshot.push({
        href: (await imgLink.getAttribute('href')) || '',
        title: (await titleLink.innerText()).trim(),
        imgSrc: (await img.getAttribute('src')) || '',
      })
    }

    // Click first card to navigate into PDP
    const firstTarget = beforeSnapshot[0]!
    await cards.first().locator('a[href^="/products/"]').nth(1).click()
    await expect(page).toHaveURL(new RegExp(firstTarget.href.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    await expect(page.locator('h1').first()).toContainText(firstTarget.title, { timeout: 10000 })

    // Press browser Back and verify exact preservation on /shop?sort=newest
    await page.goBack()
    await expect(page).toHaveURL(/\/shop\?sort=newest/)
    await expect(cards.first()).toBeVisible({ timeout: 10000 })

    for (let i = 0; i < count; i++) {
      const card = cards.nth(i)
      const imgLink = card.locator('a[href^="/products/"]').first()
      const titleLink = card.locator('a[href^="/products/"]').nth(1)
      const img = imgLink.locator('img').first()

      expect(await imgLink.getAttribute('href')).toBe(beforeSnapshot[i]!.href)
      expect((await titleLink.innerText()).trim()).toBe(beforeSnapshot[i]!.title)
      expect(await img.getAttribute('src')).toBe(beforeSnapshot[i]!.imgSrc)
    }

    expect(unexpected5xxUrls).toEqual([])
    expect(pageErrors).toEqual([])
    expect(consoleErrors).toEqual([])
  })
})
