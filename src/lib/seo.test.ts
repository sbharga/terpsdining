import { describe, expect, it } from 'vitest'
import { halls } from './halls'
import type { Hours } from './hours'
import { closedHallDescription, getPageSeo, itemDescription, renderSeoHead, SITE_URL } from './seo'

describe('page SEO metadata', () => {
  it('uses the production origin and excludes query strings from route canonicals', () => {
    expect(getPageSeo('/halls/diner?meal=lunch&date=2026-10-03').canonical).toBe(`${SITE_URL}/halls/diner`)
    expect(getPageSeo('/').canonical).toBe(`${SITE_URL}/`)
  })


  it('marks item pages noindex but keeps their canonical', () => {
    const seo = getPageSeo('/items/17', 'Biscuit')
    expect(seo.robots).toBe('noindex,follow')
    expect(seo.canonical).toBe(`${SITE_URL}/items/17`)
  })

  it('marks missing routes, account, and the item shell noindex without a canonical', () => {
    expect(getPageSeo('/account').robots).toBe('noindex,follow')
    expect(getPageSeo('/missing-route').robots).toBe('noindex,follow')
    expect(getPageSeo('/item-shell').robots).toBe('noindex,follow')
    expect(getPageSeo('/item-shell').canonical).toBe('')
    expect(getPageSeo('/missing-route').canonical).toBe('')
    expect(getPageSeo('/__prerender_not_found__', 'Not found').canonical).toBe('')
    expect(getPageSeo('/halls/x', 'Not found').canonical).toBe('')
    expect(renderSeoHead(getPageSeo('/item-shell'))).not.toContain('og:url')
    expect(renderSeoHead(getPageSeo('/items/17', 'Biscuit'))).toContain(`<meta property="og:url" content="${SITE_URL}/items/17">`)
  })

  it('indexes the search directory page', () => {
    expect(getPageSeo('/search').robots).toBe('index,follow')
    expect(getPageSeo('/search?q=chicken').canonical).toBe(`${SITE_URL}/search`)
  })

  it('builds item descriptions from nutrition, diet, and allergens', () => {
    expect(itemDescription({ name: 'Berbere Spiced Chicken', nutrition: { calories: 133, serving_size: '4 oz', nutrients: [{ name: 'Protein', amount: '21.3g' }] }, dietary: ['halal'], allergens: [] }))
      .toBe('Berbere Spiced Chicken at UMD dining halls: 133 calories, 21.3g protein per 4 oz serving. Halal. Nutrition facts, ingredients, allergens, and serving history.')
    expect(itemDescription({ name: 'X', nutrition: null, dietary: [], allergens: ['dairy', 'gluten'] }))
      .toBe('X at UMD dining halls. Contains dairy, gluten. Nutrition facts, ingredients, allergens, and serving history.')
    expect(getPageSeo('/items/1', 'X', 'custom').description).toBe('custom')
  })

  it('leads hall titles with the menu and includes the nickname', () => {
    expect(getPageSeo('/halls/yahentamitsi', 'Yahentamitsi').title).toBe('UMD Yahentamitsi (the Y) Dining Hall Menu & Hours Today · TerpsDining')
    expect(getPageSeo('/halls/251-north', '251 North').title).toBe('UMD 251 North Dining Hall Menu & Hours Today · TerpsDining')
  })

  it('emits WebSite data only on the home page and breadcrumbs on content pages', () => {
    expect(JSON.parse(getPageSeo('/').jsonLd)['@type']).toBe('WebSite')
    const item = JSON.parse(getPageSeo('/items/17', 'Biscuit').jsonLd)
    expect(item['@type']).toBe('BreadcrumbList')
    expect(item.itemListElement.map((entry: { item: string }) => entry.item)).toEqual([`${SITE_URL}/`, `${SITE_URL}/search`, `${SITE_URL}/items/17`])
    expect(JSON.parse(getPageSeo('/halls/south-campus', 'South Campus').jsonLd).itemListElement[1].name).toBe('South Campus Dining Hall')
    expect(getPageSeo('/account').jsonLd).toBe('')
    expect(getPageSeo('/item-shell').jsonLd).toBe('')
    expect(getPageSeo('/halls/x', 'Not found').jsonLd).toBe('')
  })

  it('escapes dynamic metadata before emitting raw HTML', () => {
    const html = renderSeoHead(getPageSeo('/items/17', '<b>Food & "More"</b>'))
    expect(html).toContain('&lt;b&gt;Food &amp; &quot;More&quot;&lt;/b&gt;')
    expect(html).not.toContain('<b>Food')
  })

  it('describes a closed hall without changing its title', () => {
    const tbd: Hours = { hall_id: 19, date: '2027-01-23', meal: 'Breakfast', label: '', status: 'tbd', opens: null, closes: null }
    const description = closedHallDescription(halls[2], tbd)
    expect(description).toBe("Yahentamitsi Dining Hall (the Y) at UMD is closed today. Closed through Fri, Jan 22. Hours from Sat, Jan 23 onward haven't been posted yet. See its weekly hours, past menus, nutrition facts, allergens, and student ratings.")
    expect(getPageSeo('/halls/yahentamitsi', 'Yahentamitsi', description).title).toBe('UMD Yahentamitsi (the Y) Dining Hall Menu & Hours Today · TerpsDining')
  })
})
