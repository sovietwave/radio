import { loadPublicFeedIndex } from './feedData'
import type { PublicFeedLink, PublicFeedPost, PublicFeedTrack } from './feedTypes'
import {
     feedPlayerGetState,
     feedPlayerHasTrackSource,
     feedPlayerPlayTrack,
     feedPlayerRenderProgress,
     feedPlayerSeek,
     feedPlayerSelectTrack,
     feedPlayerToggle,
     type FeedPlayerAdjacentTrackDirection,
     type FeedPlayerState,
} from './feedPlayer'
import { getFeedDetailPalette, type FeedDetailPalette } from './feedPalette'
import { navigateTo, type AppRoute, type FeedSearchScope } from './router'

const MAX_PAGE_SIZE = 12
const MAX_VISIBLE_TAGS = 3
const SITE_TITLE = 'Советская Волна #sovietwave'
const defaultFeedSearchScope: FeedSearchScope = 'q'
const emptyFeedSearchState: FeedSearchState = {
     scope: defaultFeedSearchScope,
     query: '',
}
const feedSearchOptions: { scope: FeedSearchScope; label: string }[] = [
     { scope: 'q', label: 'Везде' },
     { scope: 'artist', label: 'Артисты' },
     { scope: 'music', label: 'Песни' },
     { scope: 'tag', label: 'Стили' },
     { scope: 'city', label: 'Города' },
]
const feedSearchMatchScopes: Exclude<FeedSearchScope, 'q'>[] = [
     'artist',
     'music',
     'tag',
     'city',
]
const ICON_LINK_FILE_BY_TYPE: Partial<Record<PublicFeedLink['type'], string>> = {
     bandcamp: 'bandcamp',
     soundcloud: 'soundcloud',
     spotify: 'spotify',
     telegram: 'telegram',
     vk: 'vk',
     youtube: 'youtube',
     'yandex-music': 'yandex',
}
const activeListTrackClass = 'feed-post-track-active'
const activeDetailTrackClass = 'feed-detail-track-active'
const playingListTrackClass = 'feed-post-track-playing'
const playingDetailTrackClass = 'feed-detail-track-playing'
const coverLightboxPadding = 24
const coverLightboxTransitionMs = 360
const feedPostElementIdPrefix = 'feed-post-'
const openPostRequestEventName = 'feed-player:open-post-request'
const adjacentTrackRequestEventName = 'feed-player:adjacent-track-request'
const feedDetailPaletteClass = 'feed-view-detail-palette'
const feedDetailPaletteProperties = [
     '--feed-detail-bg-top-left',
     '--feed-detail-bg-top-right',
     '--feed-detail-bg-bottom-left',
     '--feed-detail-bg-bottom-right',
     '--feed-detail-bg-top-left-rgb',
     '--feed-detail-bg-top-right-rgb',
     '--feed-detail-bg-bottom-left-rgb',
     '--feed-detail-bg-bottom-right-rgb',
] as const

let renderToken = 0
let currentFeedRoute: AppRoute = { kind: 'radio' }
let lastFeedSearchState: FeedSearchState = { ...emptyFeedSearchState }
let activeCoverLightboxClose: (() => void) | null = null
let pendingFeedListScroll: { slug: string; behavior: ScrollBehavior } | null = null

interface FeedSearchState {
     scope: FeedSearchScope
     query: string
}

interface FeedListRenderOptions {
     getPageHref?: (page: number) => string
     hideSinglePagePagination?: boolean
     pageNotFoundSummary?: (totalPages: number) => string
     pageNotFoundActionHref?: string
     pageNotFoundActionText?: string
}

interface RenderViewOptions {
     isDetail?: boolean
}

interface CoverLightboxRect {
     left: number
     top: number
     width: number
     height: number
}

const clearFeedDetailPalette = (root: HTMLElement) => {
     root.classList.remove(feedDetailPaletteClass)
     feedDetailPaletteProperties.forEach((property) => {
          root.style.removeProperty(property)
     })
}

const applyFeedDetailPalette = (
     root: HTMLElement,
     palette: FeedDetailPalette
) => {
     root.style.setProperty('--feed-detail-bg-top-left', palette.topLeft)
     root.style.setProperty('--feed-detail-bg-top-right', palette.topRight)
     root.style.setProperty('--feed-detail-bg-bottom-left', palette.bottomLeft)
     root.style.setProperty('--feed-detail-bg-bottom-right', palette.bottomRight)
     root.style.setProperty('--feed-detail-bg-top-left-rgb', palette.topLeftRgb)
     root.style.setProperty('--feed-detail-bg-top-right-rgb', palette.topRightRgb)
     root.style.setProperty(
          '--feed-detail-bg-bottom-left-rgb',
          palette.bottomLeftRgb
     )
     root.style.setProperty(
          '--feed-detail-bg-bottom-right-rgb',
          palette.bottomRightRgb
     )
     root.classList.add(feedDetailPaletteClass)
}

const createElement = <K extends keyof HTMLElementTagNameMap>(
     tagName: K,
     className?: string,
     textContent?: string
): HTMLElementTagNameMap[K] => {
     const element = document.createElement(tagName)

     if (className) element.className = className
     if (textContent !== undefined) element.textContent = textContent

     return element
}

const createLink = (href: string, textContent: string): HTMLAnchorElement => {
     const link = createElement('a', 'feed-action', textContent)
     link.href = href

     return link
}

const getFeedSearchOption = (scope: FeedSearchScope) =>
     feedSearchOptions.find((option) => option.scope === scope) ??
     { scope: defaultFeedSearchScope, label: 'Везде' }

const stripWrappingSearchQuotes = (value: string): string => {
     const trimmed = value.trim()
     const first = trimmed[0]
     const last = trimmed[trimmed.length - 1]

     if (
          trimmed.length >= 2 &&
          ((first === '"' && last === '"') || (first === "'" && last === "'"))
     ) {
          return trimmed.slice(1, -1).trim()
     }

     return trimmed
}

const getCleanSearchQuery = (value: string): string =>
     stripWrappingSearchQuotes(value)

const createFeedSearchHref = (
     search: FeedSearchState,
     page = 1
): string => {
     const query = getCleanSearchQuery(search.query)

     if (!query) return '/feed'

     const params = new URLSearchParams()

     params.set(search.scope, query)
     if (page > 1) params.set('page', `${page}`)

     return `/feed/search?${params.toString()}`
}

const shouldHandleSearchLinkClick = (event: MouseEvent): boolean =>
     !event.defaultPrevented &&
     event.button === 0 &&
     !event.metaKey &&
     !event.ctrlKey &&
     !event.shiftKey &&
     !event.altKey

const createFeedSearchLink = (
     scope: FeedSearchScope,
     query: string,
     className: string,
     textContent?: string
): HTMLAnchorElement | null => {
     const value = normalizeText(query)
     if (!value) return null

     const link = createElement(
          'a',
          `${className} feed-metadata-link`,
          textContent ?? value
     )
     const href = createFeedSearchHref({ scope, query: value })

     link.href = href
     link.addEventListener('click', (event) => {
          if (!shouldHandleSearchLinkClick(event)) return

          event.preventDefault()
          event.stopPropagation()
          navigateTo(href)
     })

     return link
}

const createSearchScopeControl = (
     initialScope: FeedSearchScope,
     onScopeChange: (scope: FeedSearchScope) => void
) => {
     const control = createElement('div', 'feed-search-scope')
     const button = createElement('button', 'feed-search-scope-button')
     const menu = createElement('div', 'feed-search-scope-menu')
     let selectedScope = initialScope

     const setSelectedScope = (scope: FeedSearchScope) => {
          const shouldNotify = selectedScope !== scope

          selectedScope = scope
          button.textContent = getFeedSearchOption(scope).label
          setOpen(false)
          renderMenu()
          if (shouldNotify) onScopeChange(scope)
     }

     const renderMenu = () => {
          const items = feedSearchOptions
               .filter((option) => option.scope !== selectedScope)
               .map((option) => {
                    const item = createElement(
                         'button',
                         'feed-search-scope-option',
                         option.label
                    )

                    item.type = 'button'
                    item.setAttribute('role', 'option')
                    item.addEventListener('pointerdown', (event) => {
                         event.preventDefault()
                         setSelectedScope(option.scope)
                    })
                    item.addEventListener('click', (event) => {
                         event.preventDefault()
                         setSelectedScope(option.scope)
                    })

                    return item
               })

          menu.replaceChildren(...items)
     }

     const setOpen = (isOpen: boolean) => {
          control.classList.toggle('feed-search-scope-open', isOpen)
          button.setAttribute('aria-expanded', isOpen ? 'true' : 'false')
     }

     button.type = 'button'
     button.textContent = getFeedSearchOption(selectedScope).label
     button.setAttribute('aria-haspopup', 'listbox')
     button.setAttribute('aria-expanded', 'false')
     button.setAttribute('aria-label', 'Область поиска')
     button.addEventListener('click', () => {
          setOpen(!control.classList.contains('feed-search-scope-open'))
     })

     menu.setAttribute('role', 'listbox')
     renderMenu()
     control.append(button, menu)

     return {
          element: control,
          getScope: () => selectedScope,
          close: () => setOpen(false),
     }
}

const createFeedSearchForm = (): HTMLFormElement => {
     const form = createElement('form', 'feed-search') as HTMLFormElement
     const field = createElement('div', 'feed-search-field')
     const input = createElement('input', 'feed-search-input') as HTMLInputElement
     const submitButton = createElement('button', 'feed-search-submit')
     const submitIcon = createElement('img', 'feed-search-submit-icon')

     input.type = 'text'
     input.autocomplete = 'off'
     input.spellcheck = false
     input.placeholder = 'Найти'
     input.value = lastFeedSearchState.query
     input.setAttribute('aria-label', 'Поиск по ленте')

     const scopeControl = createSearchScopeControl(
          lastFeedSearchState.scope,
          (scope) => {
               const query = getCleanSearchQuery(input.value)

               if (!query) return

               navigateTo(createFeedSearchHref({ scope, query }))
          }
     )

     submitButton.type = 'submit'
     submitButton.title = 'Найти'
     submitButton.setAttribute('aria-label', 'Найти')
     submitIcon.src = '/assets/sprites/icons/search.svg'
     submitIcon.alt = ''
     submitIcon.setAttribute('aria-hidden', 'true')
     submitButton.append(submitIcon)

     const updateActiveState = () => {
          const hasFocus = form.contains(document.activeElement)
          const hasQuery = input.value.trim().length > 0

          form.classList.toggle('feed-search-active', hasFocus || hasQuery)
          input.placeholder = hasFocus || hasQuery ? '' : 'Найти'
     }

     form.addEventListener('submit', (event) => {
          event.preventDefault()

          const query = getCleanSearchQuery(input.value)

          if (!query) {
               navigateTo('/feed')
               return
          }

          navigateTo(
               createFeedSearchHref({
                    scope: scopeControl.getScope(),
                    query,
               })
          )
     })
     form.addEventListener('focusin', updateActiveState)
     form.addEventListener('focusout', () => {
          window.setTimeout(() => {
               if (!form.contains(document.activeElement)) {
                    scopeControl.close()
               }
               updateActiveState()
          }, 0)
     })
     input.addEventListener('input', updateActiveState)

     field.append(input, scopeControl.element, submitButton)
     form.append(field)
     updateActiveState()

     return form
}

const shouldShowTopFeedSearch = (route: AppRoute): boolean =>
     route.kind === 'feedList' ||
     route.kind === 'feedSearch' ||
     route.kind === 'feedPost'

const renderTopFeedSearch = (route: AppRoute) => {
     const root = document.getElementById('top-feed-search')
     if (!root) return

     root.replaceChildren()

     if (!shouldShowTopFeedSearch(route)) {
          root.hidden = true
          return
     }

     root.hidden = false
     root.append(createFeedSearchForm())
}

const renderView = (children: Node[], options: RenderViewOptions = {}) => {
     const root = document.getElementById('feed-view')
     if (!root) return

     root.classList.toggle('feed-view-detail', Boolean(options.isDetail))
     clearFeedDetailPalette(root)
     root.replaceChildren(...children)
}

const renderShell = (
     title: string,
     summary: string,
     actions: HTMLAnchorElement[]
) => {
     const routeView = createElement('article', 'feed-route feed-state')
     const heading = createElement('h1', 'feed-title feed-text-heading', title)
     const summaryElement = createElement(
          'p',
          'feed-summary feed-text-subheading',
          summary
     )
     const actionsElement = createElement('nav', 'feed-actions')

     actionsElement.setAttribute('aria-label', 'Навигация раздела')
     actionsElement.replaceChildren(...actions)
     routeView.replaceChildren(heading, summaryElement, actionsElement)
     renderView([routeView])
}

const normalizeText = (value: string): string => value.trim()

const getDisplayArtist = (post: PublicFeedPost): string =>
     normalizeText(post.artist) || normalizeText(post.title) || 'Советская Волна'

const getDisplayTitle = (post: PublicFeedPost): string => {
     const artist = normalizeText(post.artist).toLowerCase()
     const title = normalizeText(post.title)

     if (artist && title.toLowerCase().startsWith(`${artist} - `)) {
          return title.slice(artist.length + 3).trim()
     }

     return title || post.tracks[0]?.title || 'Без названия'
}

const getPostDocumentTitle = (post: PublicFeedPost): string => {
     const artist = normalizeText(post.artist)
     const title = getDisplayTitle(post)

     return artist ? `${getDisplayArtist(post)} - ${title}` : title
}

const getTrackTitle = (post: PublicFeedPost, track: PublicFeedTrack): string =>
     normalizeText(track.title) || getDisplayTitle(post)

const getTrackArtist = (post: PublicFeedPost, track: PublicFeedTrack): string =>
     normalizeText(track.artist) || getDisplayArtist(post)

const normalizeSearchText = (value: string): string =>
     normalizeText(value).toLowerCase().replace(/ё/g, 'е')

const getPostArtistSearchValues = (post: PublicFeedPost): string[] => [
     post.artist,
     ...post.tracks.map((track) => track.artist),
]

const getPostMusicSearchValues = (post: PublicFeedPost): string[] => [
     getDisplayTitle(post),
     ...post.tracks.map((track) => track.title),
]

const getPostTagSearchValues = (post: PublicFeedPost): string[] =>
     post.tags.flatMap((tag) => [tag, `#${tag}`])

const getPostSearchValues = (
     post: PublicFeedPost,
     scope: Exclude<FeedSearchScope, 'q'>
): string[] => {
     switch (scope) {
          case 'artist':
               return getPostArtistSearchValues(post)
          case 'music':
               return getPostMusicSearchValues(post)
          case 'tag':
               return getPostTagSearchValues(post)
          case 'city':
               return [post.city]
     }
}

const postMatchesSearchScope = (
     post: PublicFeedPost,
     scope: Exclude<FeedSearchScope, 'q'>,
     normalizedQuery: string
): boolean =>
     getPostSearchValues(post, scope).some((value) =>
          normalizeSearchText(value).includes(normalizedQuery)
     )

export const postMatchesSearch = (
     post: PublicFeedPost,
     search: FeedSearchState
): boolean => {
     const normalizedQuery = normalizeSearchText(search.query)

     if (!normalizedQuery) return true

     const scopes =
          search.scope === 'q' ? feedSearchMatchScopes : [search.scope]

     return scopes.some((scope) =>
          postMatchesSearchScope(post, scope, normalizedQuery)
     )
}

const getTrackKey = (post: PublicFeedPost, track: PublicFeedTrack): string =>
     `${post.slug}:${track.id}`

const getActiveTrackKey = (state: FeedPlayerState): string | null =>
     state.post && state.track ? getTrackKey(state.post, state.track) : null

const hasSelectedFeedTrack = (state: FeedPlayerState): boolean =>
     Boolean(state.post && state.track)

const selectInitialFeedPlayerTrack = (posts: PublicFeedPost[]): boolean => {
     if (hasSelectedFeedTrack(feedPlayerGetState())) return false

     const post = posts.find((item) => item.tracks.length > 0)
     const track = post?.tracks[0]

     if (!post || !track) return false

     return feedPlayerSelectTrack(post, track.id)
}

const getNormalizedPageSize = (pageSize: number): number =>
     Math.min(Math.max(pageSize, 1), MAX_PAGE_SIZE)

const getPageHref = (page: number): string =>
     page <= 1 ? '/feed' : `/feed/page/${page}`

const getPostElementId = (slug: string): string => `${feedPostElementIdPrefix}${slug}`

const getFeedListPostHref = (slug: string, page: number): string =>
     `${getPageHref(page)}#${getPostElementId(slug)}`

const setFeedRootLinkHref = (href = '/feed') => {
     document
          .querySelectorAll<HTMLAnchorElement>('[data-feed-root-link]')
          .forEach((link) => {
               link.setAttribute('href', href)
          })
}

const getFeedPostPage = (
     posts: PublicFeedPost[],
     slug: string,
     pageSize: number
): number | null => {
     const postIndex = posts.findIndex((post) => post.slug === slug)

     if (postIndex < 0) return null

     return Math.floor(postIndex / getNormalizedPageSize(pageSize)) + 1
}

const getFeedPostSlugFromHash = (): string | null => {
     const hash = window.location.hash.slice(1)
     if (!hash.startsWith(feedPostElementIdPrefix)) return null

     return hash.slice(feedPostElementIdPrefix.length)
}

const scrollFeedPostIntoView = (
     slug: string,
     behavior: ScrollBehavior = 'auto'
): boolean => {
     const element = document.getElementById(getPostElementId(slug))
     if (!element) return false

     const scroll = () => {
          element.scrollIntoView({
               behavior,
               block: 'center',
               inline: 'nearest',
          })
     }

     window.requestAnimationFrame(scroll)
     window.setTimeout(scroll, 250)

     return true
}

const navigateToFeedListPost = async (
     slug: string,
     behavior: ScrollBehavior = 'auto'
) => {
     try {
          const index = await loadPublicFeedIndex()
          const page = getFeedPostPage(index.posts, slug, index.pageSize)

          if (page === null) {
               navigateTo('/feed')
               return
          }

          pendingFeedListScroll = { slug, behavior }
          navigateTo(getFeedListPostHref(slug, page))
     } catch {
          navigateTo('/feed')
     }
}

const openFeedPostInCurrentContext = async (
     slug: string,
     feedListScrollBehavior: ScrollBehavior = 'auto'
) => {
     if (currentFeedRoute.kind === 'feedPost') {
          if (currentFeedRoute.slug !== slug) navigateTo(`/feed/${slug}`)
          return
     }

     if (currentFeedRoute.kind === 'feedList') {
          await navigateToFeedListPost(slug, feedListScrollBehavior)
          return
     }

     navigateTo(`/feed/${slug}`)
}

const scrollFeedListTargetIntoView = (
     page: number,
     posts: PublicFeedPost[],
     pageSize: number
) => {
     const pendingScroll = pendingFeedListScroll
     const slug = pendingScroll?.slug ?? getFeedPostSlugFromHash()
     if (!slug) return

     if (pendingScroll) {
          const targetPage = getFeedPostPage(posts, slug, pageSize)

          if (targetPage !== null && targetPage !== page) {
               navigateTo(getFeedListPostHref(slug, targetPage), {
                    replace: true,
               })
               return
          }
     }

     if (scrollFeedPostIntoView(slug, pendingScroll?.behavior ?? 'auto')) {
          if (pendingFeedListScroll?.slug === slug) pendingFeedListScroll = null
     }
}

const createInlineSeek = (title: string) => {
     const element = createElement('div', 'feed-track-seek')
     const progress = createElement('input', 'feed-track-seek-progress')
     const time = createElement('span', 'feed-track-seek-time')

     progress.type = 'range'
     progress.min = '0'
     progress.step = '0.1'
     progress.setAttribute('aria-label', `Перемотка: ${title}`)
     progress.addEventListener('input', () => feedPlayerSeek(progress.valueAsNumber))
     element.addEventListener('click', (event) => event.stopPropagation())
     element.append(progress, time)

     return { element, progress, time }
}

let inlineSeek: ReturnType<typeof createInlineSeek> | null = null

export const updateActiveTrackElements = (state: FeedPlayerState) => {
     const activeTrackKey = getActiveTrackKey(state)
     const showSeek = state.status === 'loading' || state.status === 'playing' ||
          (state.status === 'paused' && feedPlayerHasTrackSource())
     let seekRow: HTMLElement | null = null

     for (const button of document.querySelectorAll<HTMLButtonElement>('[data-feed-track-key]')) {
          const isActive = button.dataset.feedTrackKey === activeTrackKey
          const isPlaying = isActive && state.status === 'playing'
          const isDetailTrack = button.classList.contains('feed-detail-track')

          button.classList.toggle(
               isDetailTrack ? activeDetailTrackClass : activeListTrackClass,
               isActive
          )
          button.classList.toggle(
               isDetailTrack ? playingDetailTrackClass : playingListTrackClass,
               isPlaying
          )
          button.setAttribute('aria-pressed', isActive ? 'true' : 'false')
          if (isActive && showSeek) seekRow = button.parentElement
     }

     if ((inlineSeek?.element.parentElement ?? null) !== seekRow) {
          inlineSeek?.element.remove()
          inlineSeek = null

          if (seekRow && state.post && state.track) {
               inlineSeek = createInlineSeek(getTrackTitle(state.post, state.track))
               seekRow.append(inlineSeek.element)
          }
     }

     if (inlineSeek) feedPlayerRenderProgress(state, inlineSeek.progress, inlineSeek.time)
}

window.addEventListener('feed-player:state-change', (event) => {
     updateActiveTrackElements((event as CustomEvent<FeedPlayerState>).detail)
})

const openFeedPlayerPost = async (slug: string) => {
     await openFeedPostInCurrentContext(slug)
}

window.addEventListener(openPostRequestEventName, (event) => {
     const slug = normalizeText(
          (event as CustomEvent<{ slug?: string }>).detail?.slug ?? ''
     )

     if (slug) void openFeedPlayerPost(slug)
})

const isAdjacentTrackDirection = (
     value: unknown
): value is FeedPlayerAdjacentTrackDirection =>
     value === 'previous' || value === 'next'

const findAdjacentPlayablePost = (
     posts: PublicFeedPost[],
     slug: string,
     direction: FeedPlayerAdjacentTrackDirection
): PublicFeedPost | null => {
     const currentIndex = posts.findIndex((post) => post.slug === slug)
     if (currentIndex < 0 || posts.length === 0) return null

     const step = direction === 'next' ? 1 : -1

     for (let offset = 1; offset <= posts.length; offset++) {
          const index = (currentIndex + step * offset + posts.length) % posts.length
          const post = posts[index]

          if (post.tracks.length > 0) return post
     }

     return null
}

const handleAdjacentTrackRequest = async (event: Event) => {
     const detail = (event as CustomEvent<{
          slug?: string
          direction?: unknown
     }>).detail
     const slug = normalizeText(detail?.slug ?? '')
     const direction = detail?.direction

     if (!slug || !isAdjacentTrackDirection(direction)) return

     try {
          const index = await loadPublicFeedIndex()
          const post = findAdjacentPlayablePost(index.posts, slug, direction)
          const track = post?.tracks[0]

          if (!post || !track) return

          feedPlayerPlayTrack(post, track.id)
          await openFeedPostInCurrentContext(post.slug, 'smooth')
     } catch {
          return
     }
}

window.addEventListener(adjacentTrackRequestEventName, (event) => {
     void handleAdjacentTrackRequest(event)
})

const createCoverPlaceholder = (): HTMLElement =>
     createElement('div', 'feed-cover-placeholder')

const toCoverLightboxRect = (rect: DOMRect): CoverLightboxRect => ({
     left: rect.left,
     top: rect.top,
     width: rect.width,
     height: rect.height,
})

const getCoverLightboxTargetRect = (
     image: HTMLImageElement,
     fallbackRect: CoverLightboxRect
): CoverLightboxRect => {
     const naturalWidth =
          image.naturalWidth > 0 ? image.naturalWidth : fallbackRect.width
     const naturalHeight =
          image.naturalHeight > 0 ? image.naturalHeight : fallbackRect.height
     const maxWidth = Math.max(1, window.innerWidth - coverLightboxPadding * 2)
     const maxHeight = Math.max(1, window.innerHeight - coverLightboxPadding * 2)
     const scale = Math.min(1, maxWidth / naturalWidth, maxHeight / naturalHeight)
     const width = naturalWidth * scale
     const height = naturalHeight * scale

     return {
          left: (window.innerWidth - width) / 2,
          top: (window.innerHeight - height) / 2,
          width,
          height,
     }
}

const setCoverLightboxImageRect = (
     image: HTMLImageElement,
     rect: CoverLightboxRect
) => {
     image.style.left = `${rect.left}px`
     image.style.top = `${rect.top}px`
     image.style.width = `${rect.width}px`
     image.style.height = `${rect.height}px`
}

const openCoverLightbox = (cover: HTMLElement) => {
     const sourceImage = cover.querySelector<HTMLImageElement>('.feed-cover-image')
     if (!sourceImage || !sourceImage.src) return

     if (activeCoverLightboxClose) activeCoverLightboxClose()

     const startRect = toCoverLightboxRect(cover.getBoundingClientRect())
     const targetRect = getCoverLightboxTargetRect(sourceImage, startRect)
     const overlay = createElement('div', 'feed-cover-lightbox')
     const backdrop = createElement('div', 'feed-cover-lightbox-backdrop')
     const lightboxImage = sourceImage.cloneNode(false) as HTMLImageElement
     let isClosing = false
     let closeTimer = 0
     let shouldBlurCover = false

     lightboxImage.className = 'feed-cover-lightbox-image'
     lightboxImage.removeAttribute('loading')
     setCoverLightboxImageRect(lightboxImage, startRect)

     const cleanup = () => {
          window.clearTimeout(closeTimer)
          window.removeEventListener('keydown', handleKeyDown)
          overlay.remove()
          cover.classList.remove('feed-detail-cover-lightbox-source')
          cover.setAttribute('aria-expanded', 'false')
          if (shouldBlurCover) cover.blur()
          if (activeCoverLightboxClose === close) activeCoverLightboxClose = null
     }

     const close = (blurCover = false) => {
          if (isClosing) return
          isClosing = true
          shouldBlurCover = blurCover
          if (blurCover) cover.blur()

          const returnRect = toCoverLightboxRect(cover.getBoundingClientRect())

          overlay.classList.remove('feed-cover-lightbox-open')
          setCoverLightboxImageRect(lightboxImage, returnRect)
          closeTimer = window.setTimeout(cleanup, coverLightboxTransitionMs)
     }

     function handleKeyDown(event: KeyboardEvent) {
          if (event.key === 'Escape') close(true)
     }

     overlay.addEventListener('click', () => close())
     window.addEventListener('keydown', handleKeyDown)

     overlay.append(backdrop, lightboxImage)
     document.body.append(overlay)
     cover.classList.add('feed-detail-cover-lightbox-source')
     cover.setAttribute('aria-expanded', 'true')
     activeCoverLightboxClose = close

     window.requestAnimationFrame(() => {
          overlay.classList.add('feed-cover-lightbox-open')
          setCoverLightboxImageRect(lightboxImage, targetRect)
     })
}

const bindDetailCoverLightbox = (cover: HTMLElement, canOpen?: () => boolean) => {
     if (!cover.querySelector('.feed-cover-image')) return

     const activate = () => {
          if (!canOpen || canOpen()) openCoverLightbox(cover)
     }

     cover.setAttribute('role', 'button')
     cover.setAttribute('tabindex', '0')
     cover.setAttribute('aria-label', 'Открыть обложку')
     cover.setAttribute('aria-expanded', 'false')
     cover.addEventListener('click', activate)
     cover.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return

          event.preventDefault()
          activate()
     })
}

const applyCoverImageRatio = (
     cover: HTMLElement,
     image: HTMLImageElement
) => {
     const { naturalWidth, naturalHeight } = image

     if (naturalWidth > 0 && naturalHeight > 0) {
          cover.style.setProperty(
               '--feed-cover-ratio',
               `${naturalWidth} / ${naturalHeight}`
          )
          cover.style.setProperty(
               '--feed-cover-ratio-value',
               `${naturalWidth / naturalHeight}`
          )
     }

     cover.classList.add('feed-cover-loaded')
}

const applyCoverAssetRatio = (
     cover: HTMLElement,
     post: PublicFeedPost
) => {
     const width = post.image?.width
     const height = post.image?.height

     if (
          typeof width !== 'number' ||
          typeof height !== 'number' ||
          !Number.isFinite(width) ||
          !Number.isFinite(height) ||
          width <= 0 ||
          height <= 0
     ) {
          return
     }

     cover.style.setProperty('--feed-cover-ratio', `${width} / ${height}`)
     cover.style.setProperty('--feed-cover-ratio-value', `${width / height}`)
}

const isCurrentFeedPostRender = (post: PublicFeedPost, token: number): boolean =>
     token === renderToken &&
     currentFeedRoute.kind === 'feedPost' &&
     currentFeedRoute.slug === post.slug

const applyPostDetailPalette = (
     post: PublicFeedPost,
     image: HTMLImageElement,
     token: number
) => {
     if (!post.image || !isCurrentFeedPostRender(post, token)) return

     const root = document.getElementById('feed-view')
     if (!root || !root.classList.contains('feed-view-detail')) return

     const palette = getFeedDetailPalette(post.image.url, image)
     if (!palette || !isCurrentFeedPostRender(post, token)) return

     applyFeedDetailPalette(root, palette)
}

const bindPostDetailPalette = (
     post: PublicFeedPost,
     detailView: HTMLElement,
     token: number
) => {
     if (!post.image) return

     const image = detailView.querySelector<HTMLImageElement>(
          '.feed-detail-cover .feed-cover-image'
     )
     if (!image) return

     const applyPalette = () => {
          applyPostDetailPalette(post, image, token)
     }

     if (image.complete) {
          applyPalette()
          return
     }

     image.addEventListener('load', applyPalette, { once: true })
}

const createCover = (post: PublicFeedPost): HTMLElement => {
     const cover = createElement('div', 'feed-cover')

     cover.append(createCoverPlaceholder())

     if (post.image) {
          const image = createElement('img', 'feed-cover-image')

          applyCoverAssetRatio(cover, post)
          image.alt = `${getDisplayArtist(post)} - ${getDisplayTitle(post)}`
          image.loading = 'lazy'
          image.addEventListener('load', () => {
               applyCoverImageRatio(cover, image)
          })
          image.addEventListener('error', () => {
               cover.classList.add('feed-cover-missing')
               image.remove()
          })
          image.src = post.image.url

          if (image.complete) applyCoverImageRatio(cover, image)

          cover.append(image)
     } else {
          cover.classList.add('feed-cover-missing')
     }

     return cover
}

const createTrackList = (post: PublicFeedPost): HTMLElement => {
     const list = createElement('ul', 'feed-post-tracks')

     if (post.tracks.length === 0) {
          const item = createElement('li', 'feed-post-track feed-text-subheading')
          item.textContent = getDisplayTitle(post)
          list.append(item)

          return list
     }

     list.classList.add('feed-seek-tracks')
     post.tracks.forEach((track) => {
          const item = createElement('li', 'feed-post-track feed-text-subheading')
          const button = createElement(
               'button',
               'feed-post-track-button',
               getTrackTitle(post, track)
          )

          button.type = 'button'
          button.dataset.feedTrackKey = getTrackKey(post, track)
          button.setAttribute('aria-pressed', 'false')
          button.addEventListener('click', (event) => {
               event.preventDefault()
               event.stopPropagation()
               handleFeedCardPlay(post, track)
          })

          item.append(button)
          list.append(item)
     })

     return list
}

const createMeta = (post: PublicFeedPost): HTMLElement => {
     const meta = createElement('div', 'feed-post-footer')
     const city = normalizeText(post.city)

     if (city) {
          const cityLink = createFeedSearchLink(
               'city',
               city,
               'feed-post-location feed-text-note',
               city
          )

          if (cityLink) meta.append(cityLink)
     }

     return meta
}

const createTags = (
     post: PublicFeedPost,
     limit: number | null = MAX_VISIBLE_TAGS
): HTMLElement[] => {
     const tags: HTMLElement[] = []
     const sourceTags = limit === null ? post.tags : post.tags.slice(0, limit)

     sourceTags.forEach((tag) => {
          const value = normalizeText(tag)
          if (!value) return

          const tagLink = createFeedSearchLink('tag', value, 'feed-post-tag', `#${value}`)

          if (tagLink) tags.push(tagLink)
     })

     return tags
}

export const handleFeedCardPlay = (
     post: PublicFeedPost,
     track: PublicFeedTrack
) => {
     if (getActiveTrackKey(feedPlayerGetState()) === getTrackKey(post, track)) {
          feedPlayerToggle()
          return
     }

     const detail = { post, track }

     window.dispatchEvent(new CustomEvent('feed:play-track-request', { detail }))
}

const createDetailMetaItem = (className: string, text: string): HTMLElement | null => {
     const value = normalizeText(text)
     if (!value) return null

     return createFeedSearchLink('city', value, className, value)
}

const getExternalLinkLabel = (link: PublicFeedLink): string =>
     normalizeText(link.label) || link.type

const parseExternalUrl = (rawUrl: string): URL | null => {
     try {
          return new URL(rawUrl)
     } catch {
          return null
     }
}

const getNormalizedHostName = (url: URL): string =>
     url.hostname.toLowerCase().replace(/^www\./, '')

const isSovietwaveVkPostUrl = (rawUrl: string): boolean => {
     const url = parseExternalUrl(rawUrl)
     if (!url) return false

     const host = getNormalizedHostName(url)

     return (
          (host === 'vk.com' || host === 'vk.ru') &&
          /^\/wall-71116189_\d+\/?$/i.test(url.pathname)
     )
}

const isSovietwaveTelegramPostUrl = (rawUrl: string): boolean => {
     const url = parseExternalUrl(rawUrl)
     if (!url) return false

     const host = getNormalizedHostName(url)

     return (
          (host === 't.me' || host === 'telegram.me') &&
          /^\/sovietwave\/\d+\/?$/i.test(url.pathname)
     )
}

const isArtistExternalLink = (link: PublicFeedLink): boolean => {
     const url = normalizeText(link.url)

     return (
          link.type !== 'source' &&
          !isSovietwaveVkPostUrl(url) &&
          !isSovietwaveTelegramPostUrl(url)
     )
}

const createExternalLink = (link: PublicFeedLink): HTMLAnchorElement | null => {
     const url = normalizeText(link.url)
     if (!url) return null

     const anchor = createElement('a', 'feed-detail-link')
     const label = getExternalLinkLabel(link)
     const iconName = ICON_LINK_FILE_BY_TYPE[link.type]

     anchor.href = url
     anchor.target = '_blank'
     anchor.rel = 'noopener noreferrer'
     anchor.title = label
     anchor.setAttribute('aria-label', label)

     if (iconName) {
          const icon = createElement('img', 'feed-detail-link-icon')

          icon.src = `/assets/sprites/icons/${iconName}.svg`
          icon.alt = ''
          icon.loading = 'lazy'
          anchor.append(icon)
     } else {
          anchor.classList.add('feed-detail-link-text')
          anchor.textContent = label
     }

     return anchor
}

const createExternalLinks = (post: PublicFeedPost): HTMLElement | null => {
     const links = createElement('nav', 'feed-detail-links')
     const anchors = post.links
          .filter(isArtistExternalLink)
          .map(createExternalLink)
          .filter((link): link is HTMLAnchorElement => link !== null)

     if (anchors.length === 0) return null

     links.setAttribute('aria-label', 'Внешние ссылки')
     links.replaceChildren(...anchors)

     return links
}

const createDetailFooter = (post: PublicFeedPost): HTMLElement | null => {
     const footer = createElement('footer', 'feed-detail-footer')
     const meta = createElement('div', 'feed-detail-meta feed-text-note')
     const city = createDetailMetaItem('feed-detail-meta-item', post.city)
     const tags = createElement('div', 'feed-detail-tags feed-text-note')
     const links = createExternalLinks(post)

     if (city) meta.append(city)

     createTags(post, null).forEach((tag) => {
          tag.classList.add('feed-detail-tag')
          tags.append(tag)
     })

     if (meta.childNodes.length > 0) footer.append(meta)
     if (tags.childNodes.length > 0) footer.append(tags)
     if (links) footer.append(links)

     return footer.childNodes.length > 0 ? footer : null
}

const createDetailTrackList = (post: PublicFeedPost): HTMLElement => {
     const section = createElement('section', 'feed-detail-tracks-section')

     section.setAttribute('aria-label', 'Треки поста')

     if (post.tracks.length === 0) {
          section.append(
               createElement(
                    'p',
                    'feed-detail-empty-tracks feed-text-subheading',
                    'Треков нет'
               )
          )
          return section
     }

     const list = createElement('ol', 'feed-detail-tracks feed-seek-tracks')

     post.tracks.forEach((track) => {
          const item = createElement('li', 'feed-detail-track-item')
          const button = createElement(
               'button',
               'feed-detail-track feed-text-subheading'
          )
          const title = createElement('span', 'feed-detail-track-title', getTrackTitle(post, track))
          const artist = getTrackArtist(post, track)

          button.type = 'button'
          button.dataset.feedTrackKey = getTrackKey(post, track)
          button.setAttribute('aria-pressed', 'false')
          button.append(title)

          if (
               post.tracks.length > 1 &&
               artist.toLowerCase() !== getDisplayArtist(post).toLowerCase()
          ) {
               button.append(createElement('span', 'feed-detail-track-artist', artist))
          }

          button.addEventListener('click', () => {
               handleFeedCardPlay(post, track)
          })

          item.append(button)
          list.append(item)
     })

     section.append(list)

     return section
}

const createPostNavigationLink = (
     post: PublicFeedPost | null,
     className: string,
     textContent: string,
     ariaLabel: string
): HTMLElement => {
     const linkClassName = `feed-detail-navigation-link feed-text-note ${className}`

     if (!post) {
          const item = createElement(
               'span',
               `${linkClassName} feed-detail-navigation-link-disabled`,
               textContent
          )

          item.setAttribute('aria-disabled', 'true')
          item.setAttribute('aria-label', ariaLabel)

          return item
     }

     const item = createElement('a', linkClassName, textContent)

     item.href = `/feed/${post.slug}`
     item.setAttribute('aria-label', ariaLabel)

     return item
}

const createPostNavigation = (
     previousPost: PublicFeedPost | null,
     nextPost: PublicFeedPost | null
): HTMLElement => {
     const navigation = createElement('nav', 'feed-detail-navigation')

     navigation.setAttribute('aria-label', 'Навигация между постами')
     navigation.append(
          createPostNavigationLink(
               previousPost,
               'feed-detail-navigation-previous',
               '←',
               'Предыдущий пост'
          ),
          createPostNavigationLink(
               nextPost,
               'feed-detail-navigation-next',
               '→',
               'Следующий пост'
          )
     )

     return navigation
}

export const createPostDetail = (
     post: PublicFeedPost,
     options: {
          neighbors?: { previous: PublicFeedPost | null; next: PublicFeedPost | null }
          canOpenCover?: () => boolean
     } = {}
): HTMLElement => {
     const layout = createElement('section', 'feed-detail-view')
     const article = createElement('article', 'feed-detail')
     const cover = createCover(post)
     const content = createElement('div', 'feed-detail-content')
     const main = createElement('div', 'feed-detail-main')
     const artistName = getDisplayArtist(post)
     const artist = createElement(
          'h1',
          'feed-detail-artist feed-text-heading'
     )
     const artistLink = createFeedSearchLink(
          'artist',
          artistName,
          'feed-artist-link',
          artistName
     )
     const footer = createDetailFooter(post)

     cover.classList.add('feed-detail-cover')
     bindDetailCoverLightbox(cover, options.canOpenCover)

     artist.append(artistLink ?? artistName)
     main.append(artist, createDetailTrackList(post))
     content.append(main)
     if (footer) content.append(footer)

     article.append(cover, content)
     layout.append(article)
     if (options.neighbors) {
          layout.append(createPostNavigation(options.neighbors.previous, options.neighbors.next))
     }

     return layout
}

const createPostCard = (post: PublicFeedPost): HTMLElement => {
     const article = createElement('article', 'feed-post')
     const link = createElement('a', 'feed-post-open')
     const content = createElement('div', 'feed-post-content')
     const main = createElement('div', 'feed-post-main')
     const artistName = getDisplayArtist(post)
     const artist = createElement(
          'h2',
          'feed-post-artist feed-text-heading'
     )
     const artistLink = createFeedSearchLink(
          'artist',
          artistName,
          'feed-artist-link',
          artistName
     )
     const meta = createMeta(post)

     article.id = getPostElementId(post.slug)
     article.dataset.feedPostSlug = post.slug
     link.href = `/feed/${post.slug}`
     link.setAttribute('aria-label', `${getDisplayArtist(post)} - ${getDisplayTitle(post)}`)

     artist.append(artistLink ?? artistName)
     main.append(artist, createTrackList(post))
     content.append(main)
     const tags = createTags(post)
     if (tags.length > 0) {
          const tagsLine = createElement('div', 'feed-post-tags feed-text-note')

          tagsLine.replaceChildren(...tags)
          meta.append(tagsLine)
     }
     if (meta.childNodes.length > 0) content.append(meta)

     article.append(createCover(post), content, link)

     return article
}

const createPagination = (
     page: number,
     totalPages: number,
     createPageHref: (page: number) => string = getPageHref
): HTMLElement => {
     const pagination = createElement('nav', 'feed-pagination')
     pagination.setAttribute('aria-label', 'Страницы ленты')

     const previous =
          page > 1
               ? createLink(createPageHref(page - 1), '←')
               : createElement('span', 'feed-action feed-action-disabled', '←')
     previous.setAttribute('aria-label', 'Предыдущая страница')

     const pageList = createElement('div', 'feed-page-list')
     const next =
          page < totalPages
               ? createLink(createPageHref(page + 1), '→')
               : createElement('span', 'feed-action feed-action-disabled', '→')
     next.setAttribute('aria-label', 'Следующая страница')

     for (let index = 1; index <= totalPages; index++) {
          const item =
               index === page
                    ? createElement('span', 'feed-page-link feed-page-link-current', `${index}`)
                    : createLink(createPageHref(index), `${index}`)

          if (index === page) item.setAttribute('aria-current', 'page')
          item.classList.add('feed-page-link')
          pageList.append(item)
     }

     pagination.append(previous, pageList, next)

     return pagination
}

const renderFeedList = (
     page: number,
     posts: PublicFeedPost[],
     pageSize: number,
     options: FeedListRenderOptions = {}
) => {
     if (posts.length === 0) {
          renderShell('Пока нет опубликованных постов', 'Лента пуста', [
               createLink('/radio', 'Радио'),
          ])
          return
     }

     const normalizedPageSize = getNormalizedPageSize(pageSize)
     const totalPages = Math.max(1, Math.ceil(posts.length / normalizedPageSize))

     if (page > totalPages) {
          document.title = `Страница не найдена | ${SITE_TITLE}`
          renderShell(
               'Страница не найдена',
               options.pageNotFoundSummary?.(totalPages) ??
                    `В ленте всего ${totalPages}`,
               [
                    createLink(
                         options.pageNotFoundActionHref ?? '/feed',
                         options.pageNotFoundActionText ?? 'К ленте'
                    ),
               ]
          )
          return
     }

     const createPageHref = options.getPageHref ?? getPageHref
     const start = (page - 1) * normalizedPageSize
     const pagePosts = posts.slice(start, start + normalizedPageSize)
     const layout = createElement('section', 'feed-list-view')
     const list = createElement('div', 'feed-list')

     pagePosts.forEach((post) => {
          list.append(createPostCard(post))
     })

     layout.append(list)
     if (!options.hideSinglePagePagination || totalPages > 1) {
          layout.append(createPagination(page, totalPages, createPageHref))
     }
     renderView([layout])
     selectInitialFeedPlayerTrack(pagePosts)
     updateActiveTrackElements(feedPlayerGetState())
     scrollFeedListTargetIntoView(page, posts, pageSize)
}

const renderFeedListRoute = async (route: { page: number }) => {
     const token = ++renderToken

     renderShell('Загрузка ленты...', 'Получаем публикации', [])

     try {
          const index = await loadPublicFeedIndex()

          if (token !== renderToken) return
          renderFeedList(route.page, index.posts, index.pageSize)
     } catch {
          if (token !== renderToken) return
          renderShell('Не удалось загрузить ленту', 'Попробуйте обновить страницу', [
               createLink('/feed', 'Повторить'),
               createLink('/radio', 'Радио'),
          ])
     }
}

const renderFeedSearchRoute = async (
     route: { page: number; scope: FeedSearchScope; query: string }
) => {
     const search: FeedSearchState = {
          scope: route.scope,
          query: route.query,
     }
     const token = ++renderToken

     if (!getCleanSearchQuery(search.query)) {
          navigateTo('/feed', { replace: true })
          return
     }

     renderShell('Загрузка поиска...', 'Ищем публикации', [])

     try {
          const index = await loadPublicFeedIndex()

          if (token !== renderToken) return

          const posts = index.posts.filter((post) =>
               postMatchesSearch(post, search)
          )

          if (posts.length === 0) {
               renderShell('Ничего не найдено', search.query, [
                    createLink('/feed', 'К ленте'),
               ])
               return
          }

          renderFeedList(route.page, posts, index.pageSize, {
               getPageHref: (page) => createFeedSearchHref(search, page),
               hideSinglePagePagination: true,
               pageNotFoundSummary: (totalPages) =>
                    `В результатах всего ${totalPages}`,
               pageNotFoundActionHref: createFeedSearchHref(search, 1),
               pageNotFoundActionText: 'К результатам',
          })
     } catch {
          if (token !== renderToken) return
          renderShell('Не удалось выполнить поиск', 'Попробуйте обновить страницу', [
               createLink('/feed', 'Лента'),
               createLink('/radio', 'Радио'),
          ])
     }
}

const renderFeedPostRoute = async (route: { slug: string }) => {
     const token = ++renderToken

     setFeedRootLinkHref()
     renderShell('Загрузка поста...', 'Получаем публикацию', [])

     try {
          const index = await loadPublicFeedIndex()

          if (token !== renderToken) return

          const postIndex = index.posts.findIndex((item) => item.slug === route.slug)
          const post = postIndex >= 0 ? index.posts[postIndex] : null

          if (!post) {
               document.title = `Пост не найден | ${SITE_TITLE}`
               renderShell('Пост не найден', route.slug, [createLink('/feed', 'К ленте')])
               return
          }

          const postFeedPage = getFeedPostPage(
               index.posts,
               post.slug,
               index.pageSize
          )
          const previousPost = index.posts[postIndex - 1] ?? null
          const nextPost = index.posts[postIndex + 1] ?? null
          const detailView = createPostDetail(post, { neighbors: { previous: previousPost, next: nextPost } })

          setFeedRootLinkHref(getFeedListPostHref(post.slug, postFeedPage ?? 1))
          document.title = `${getPostDocumentTitle(post)} | ${SITE_TITLE}`
          renderView([detailView], { isDetail: true })
          bindPostDetailPalette(post, detailView, token)
          selectInitialFeedPlayerTrack([post])
          updateActiveTrackElements(feedPlayerGetState())
     } catch {
          if (token !== renderToken) return
          renderShell('Не удалось загрузить пост', 'Попробуйте обновить страницу', [
               createLink('/feed', 'Лента'),
               createLink('/radio', 'Радио'),
          ])
     }
}

const clearFeedView = () => {
     const root = document.getElementById('feed-view')

     if (!root) return

     root.classList.remove('feed-view-detail')
     clearFeedDetailPalette(root)
     root.replaceChildren()
}

const renderAboutRoute = () => {
     ++renderToken
     renderShell('О нас', 'Раздел будет добавлен позже', [
          createLink('/feed', 'Лента'),
          createLink('/radio', 'Радио'),
     ])
}

export const renderFeedRoute = (route: AppRoute) => {
     currentFeedRoute = route

     if (route.kind !== 'feedPost') {
          setFeedRootLinkHref()
     }

     if (route.kind === 'feedSearch') {
          lastFeedSearchState = {
               scope: route.scope,
               query: route.query,
          }
     } else if (route.kind !== 'feedPost') {
          lastFeedSearchState = { ...emptyFeedSearchState }
     }

     renderTopFeedSearch(route)

     switch (route.kind) {
          case 'feedList':
               void renderFeedListRoute(route)
               return

          case 'feedSearch':
               void renderFeedSearchRoute(route)
               return

          case 'feedPost':
               void renderFeedPostRoute(route)
               return

          case 'about':
               renderAboutRoute()
               return

          case 'notFound':
               ++renderToken
               renderShell('Страница не найдена', route.path, [
                    createLink('/radio', 'Радио'),
                    createLink('/feed', 'Лента'),
               ])
               return

          case 'radio':
               ++renderToken
               clearFeedView()
               return
     }
}
