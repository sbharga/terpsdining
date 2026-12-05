import { useMemo, useSyncExternalStore } from 'react'
import type { Session } from '@supabase/auth-js'
import { QueryClient, keepPreviousData, queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authStorageKey, db, hasAuthState, loadAuth } from '../lib/supabase'
import type { Meal } from '../lib/hours'
import type { Database } from '../lib/database.types'
import { groupByInitial, type DirectoryGroup, type DirectoryItem } from '../lib/directory'
import { todayET } from '../lib/dates'
import { halls } from '../lib/halls'
export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 5 * 60_000 } } })
export type ItemHistoryRow = { date: string; meal: Meal; station: string; recipe_id: string | null; hall: { slug: string; name: string } | null }
type ItemRow = Database['public']['Tables']['items']['Row']
export type ItemWithAliases = ItemRow & { aliases: ItemRow[] }
export const SEARCH_PAGE_SIZE = 60

export const hoursQuery = (from: string, to: string) => queryOptions({
  queryKey: ['hours', from, to] as const,
  staleTime: 15 * 60_000,
  refetchInterval: 15 * 60_000,
  queryFn: async () => {
    const { data, error } = await db.from('hours').select('*').gte('date', from).lte('date', to)
    if (error) throw error
    return data
  },
})
// Per hall, the first hours row on or after `from` that is not Closed (open or TBD): when each hall comes back.
export const nextServiceQuery = (from: string) => queryOptions({
  queryKey: ['nextService', from] as const,
  staleTime: 15 * 60_000,
  queryFn: async () => {
    const results = await Promise.all(halls.map(hall => db.from('hours').select('*').eq('hall_id', hall.id).gte('date', from).neq('status', 'closed').order('date').order('meal').limit(1)))
    for (const { error } of results) if (error) throw error
    return results.flatMap(({ data }) => data ?? [])
  },
})
// The most recent date before `before` with any offering at the hall, or null.
export const lastMenuDateQuery = (hallId: number, before: string) => queryOptions({
  queryKey: ['lastMenuDate', hallId, before] as const,
  staleTime: 30 * 60_000,
  queryFn: async () => {
    const { data, error } = await db.from('offerings').select('date').eq('hall_id', hallId).lt('date', before).order('date', { ascending: false }).limit(1)
    if (error) throw error
    return data[0]?.date ?? null
  },
})
export const hallMenuQuery = (hallId: number, date: string) => queryOptions({
  queryKey: ['hallMenu', hallId, date] as const,
  staleTime: 30 * 60_000,
  queryFn: async () => {
    const { data, error } = await db.from('offerings').select('meal,station,portion,item:items!offerings_item_id_fkey(id,name,image_path,allergens,dietary,rating_avg,rating_count,rating_sum)').eq('hall_id', hallId).eq('date', date)
    if (error) throw error
    return data
  },
})
export const popularQuery = (date: string) => queryOptions({
  queryKey: ['popular', date] as const,
  queryFn: async () => {
    const { data, error } = await db.rpc('popular_items', { p_date: date, p_limit: 12 })
    if (error) throw error
    return data
  },
})
export const itemQuery = (id: string) => queryOptions({
  queryKey: ['item', id] as const,
  queryFn: async (): Promise<ItemWithAliases | null> => {
    const quoted = `"${id.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
    const { data, error } = await db.from('items').select('*').or(`id.eq.${quoted},canonical_id.eq.${quoted}`).order('id')
    if (error) throw error
    const item = data.find(row => row.id === id)
    return item ? { ...item, aliases: data.filter(row => row.canonical_id === id) } : null
  },
})
export const historyQuery = (id: string) => queryOptions({
  queryKey: ['history', id] as const,
  staleTime: 6 * 60 * 60_000,
  queryFn: async (): Promise<ItemHistoryRow[]> => {
    const { data, error } = await db.from('offerings').select('date,meal,station,recipe_id,hall:halls(slug,name)').eq('item_id', id).lte('date', todayET()).order('date', { ascending: false }).limit(300)
    if (error) throw error
    return data
  },
})
export const directoryQuery = () => queryOptions({
  queryKey: ['directory'] as const,
  staleTime: 6 * 60 * 60_000,
  queryFn: async (): Promise<DirectoryGroup[]> => {
    const all: DirectoryItem[] = []
    const pageSize = 1000
    for (let start = 0; ; start += pageSize) {
      const { data, error } = await db.from('items').select('id,name').is('canonical_id', null).order('id').range(start, start + pageSize - 1)
      if (error) throw error
      all.push(...data)
      if (data.length < pageSize) return groupByInitial(all)
    }
  },
})
export function useHours(from: string, to: string, enabled = true) { return useQuery({ ...hoursQuery(from, to), enabled }) }
export function useHallMenu(hallId: number, date: string) { return useQuery(hallMenuQuery(hallId, date)) }
export function usePopular(date: string) { return useQuery(popularQuery(date)) }
export function useNextService(from: string, enabled: boolean) { return useQuery({ ...nextServiceQuery(from), enabled }) }
export function useLastMenuDate(hallId: number, before: string, enabled: boolean) { return useQuery({ ...lastMenuDateQuery(hallId, before), enabled }) }
export function useDirectory(enabled: boolean) { return useQuery({ ...directoryQuery(), enabled }) }
export function useSearch(q: string, page: number, date: string, filters: { diet: string[]; avoid: string[] }) {
  return useQuery({ queryKey: ['search', q, page, date, filters.diet, filters.avoid], enabled: q.trim().length >= 2, placeholderData: keepPreviousData, queryFn: async () => {
    const { data, error } = await db.rpc('search_items', { p_query: q, p_date: date, p_limit: SEARCH_PAGE_SIZE, p_offset: (page - 1) * SEARCH_PAGE_SIZE, p_diet: filters.diet, p_avoid: filters.avoid })
    if (error) throw error
    return data
  } })
}
export function useItem(id: string) { return useQuery(itemQuery(id)) }
export function useItemHistory(id: string) { return useQuery(historyQuery(id)) }
export function prefetchItem(client: QueryClient, id: string) {
  void client.prefetchQuery(itemQuery(id))
  void client.prefetchQuery(historyQuery(id))
}

type SessionState = { session: Session | null; error: Error | null; loading: boolean }
const serverSessionState: SessionState = { session: null, error: null, loading: true }
let sessionState = serverSessionState
let sessionStarted = false
const sessionListeners = new Set<() => void>()
function setSessionState(next: SessionState) {
  sessionState = next
  sessionListeners.forEach(listener => listener())
}
let authStarted = false
function startAuth() {
  if (authStarted) return
  authStarted = true
  loadAuth().then(auth => {
    auth.onAuthStateChange((_event, session) => setSessionState({ session, error: null, loading: false }))
    return auth.getSession().then(({ data, error }) => {
      if (error) setSessionState({ session: null, error, loading: false })
      else if (sessionState.loading) setSessionState({ session: data.session, error: null, loading: false })
    })
  }).catch(error => setSessionState({ session: null, error, loading: false }))
}
function subscribeSession(listener: () => void) {
  sessionListeners.add(listener)
  if (!sessionStarted) {
    sessionStarted = true
    if (hasAuthState()) startAuth()
    else {
      setSessionState({ session: null, error: null, loading: false })
      window.addEventListener('storage', event => { if (event.key === authStorageKey && event.newValue !== null) startAuth() })
    }
  }
  return () => { sessionListeners.delete(listener) }
}
function getSessionSnapshot() { return sessionState }
function getServerSessionSnapshot() { return serverSessionState }
export function useSession() { return useSyncExternalStore(subscribeSession, getSessionSnapshot, getServerSessionSnapshot) }
export function useMyRating(itemId: string, userId?: string) {
  return useQuery({ queryKey: ['ratingByItem', userId], enabled: !!userId, queryFn: async () => {
    const { data, error } = await db.from('reviews').select('item_id,rating').eq('user_id', userId!)
    if (error) throw error
    return Object.fromEntries(data.map(row => [row.item_id, row.rating])) as Record<string, number>
  }, select: ratings => ratings[itemId] ?? null })
}
export function useRateItem(itemId: string, userId?: string) {
  const client = useQueryClient()
  return useMutation({ mutationFn: async (rating: number | null) => {
    if (!userId) throw new Error('Sign in to rate')
    const { error } = rating === null
      ? await db.from('reviews').delete().eq('item_id', itemId).eq('user_id', userId)
      : await db.from('reviews').upsert({ item_id: itemId, rating }, { onConflict: 'user_id,item_id' })
    if (error) throw error
  }, onSuccess: async (_, rating) => {
    client.setQueryData<Record<string, number>>(['ratingByItem', userId], ratings => {
      if (!ratings) return ratings
      const next = { ...ratings }
      if (rating === null) delete next[itemId]
      else next[itemId] = rating
      return next
    })
    await Promise.all([['item', itemId], ['myRatings'], ['favorites'], ['favoriteItems'], ['popular'], ['hallMenu'], ['search']].map(queryKey => client.invalidateQueries({ queryKey })))
  } })
}
export function useFavorites(userId?: string) {
  return useQuery({ queryKey: ['favorites', userId], enabled: !!userId, queryFn: async () => {
    const { data, error } = await db.from('favorites').select('item_id,created_at,item:items(id,name,image_path,allergens,dietary,rating_avg,rating_count)').eq('user_id', userId!).order('created_at', { ascending: false })
    if (error) throw error
    return data
  } })
}
export function useFavoriteIds(userId?: string): Set<string> {
  const { data } = useFavorites(userId)
  return useMemo(() => new Set((data ?? []).map(row => row.item_id)), [data])
}
export function useFavoriteItems(date: string, userId?: string) {
  return useQuery({ queryKey: ['favoriteItems', date, userId], enabled: !!userId, queryFn: async () => {
    const { data, error } = await db.rpc('favorite_items', { p_date: date })
    if (error) throw error
    return data
  } })
}
export function useToggleFavorite(itemId: string, userId?: string) {
  const client = useQueryClient()
  return useMutation({ mutationFn: async (favorite: boolean) => {
    if (!userId) throw new Error('Sign in to favorite')
    const { error } = favorite
      ? await db.from('favorites').upsert({ item_id: itemId }, { onConflict: 'user_id,item_id', ignoreDuplicates: true })
      : await db.from('favorites').delete().eq('item_id', itemId).eq('user_id', userId)
    if (error) throw error
  }, onSuccess: async () => {
    await Promise.all([['favorites'], ['favoriteItems']].map(queryKey => client.invalidateQueries({ queryKey })))
  } })
}
export function useMyRatings(userId?: string) {
  return useQuery({ queryKey: ['myRatings', userId], enabled: !!userId, queryFn: async () => {
    const { data, error } = await db.from('reviews').select('rating,updated_at,item:items(id,name,image_path,allergens,dietary,rating_avg,rating_count)').eq('user_id', userId!).order('updated_at', { ascending: false })
    if (error) throw error
    return data
  } })
}
export function useDeleteAccount() {
  const client = useQueryClient()
  return useMutation({ mutationFn: async () => {
    const { error } = await db.rpc('delete_account')
    if (error) throw error
    await (await loadAuth()).signOut({ scope: 'local' })
  }, onSuccess: async () => { await client.invalidateQueries() } })
}
