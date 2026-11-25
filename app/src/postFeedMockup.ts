import { createPostDetail, postMatchesSearch, updateActiveTrackElements } from './feed'
import { loadPublicFeedIndex } from './feedData'
import { feedPlayerGetState, feedPlayerInit, feedPlayerPlayTrack } from './feedPlayer'
import type { PublicFeedPost } from './feedTypes'
import type { FeedSearchScope } from './router'

const feed = document.querySelector<HTMLElement>('.mockup-feed')!
const track = document.querySelector<HTMLElement>('.mockup-track')!
const form = document.querySelector<HTMLFormElement>('form')!
const input = form.querySelector<HTMLInputElement>('input')!
const scopes: FeedSearchScope[] = ['q', 'artist', 'music', 'tag', 'city']
const gap = 120

interface Slot {
     top: number
     height: number
     start: number
     end: number
}

let allPosts: PublicFeedPost[] = []
let posts: PublicFeedPost[] = []
let slots: Slot[] = []
let viewport = 0
let cardHeight = 0
let active = 0
let single = false
let raf = 0
const mounted = new Map<number, { frame: HTMLElement; detail: HTMLElement; button: HTMLButtonElement }>()

function postCenter(index: number) {
     const { start, end } = slots[index]
     return Math.round((start + end) / 2)
}

function needsCentering(index: number) {
     return Math.abs(feed.scrollTop - postCenter(index)) > 2
}

function centerPost(index: number) {
     if (!needsCentering(index)) return
     const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
     feed.scrollTo({ top: postCenter(index), behavior: reduced ? 'instant' : 'smooth' })
}

function coverAction(post: PublicFeedPost, needsCenter: boolean) {
     const { post: selected, status } = feedPlayerGetState()
     if (!post.tracks.length || (selected?.slug === post.slug && status === 'playing')) {
          return needsCenter ? 'center' : 'zoom'
     }
     if (selected?.slug === post.slug && status === 'loading') {
          return needsCenter ? 'center' : 'wait'
     }
     return 'play'
}

function createDetail(post: PublicFeedPost, index?: number) {
     const detail = createPostDetail(post, {
          canOpenCover: index === undefined ? undefined : () => {
               const action = coverAction(post, needsCentering(index))
               centerPost(index)
               if (action === 'play') feedPlayerPlayTrack(post, post.tracks[0].id)
               return action === 'zoom'
          },
     })
     const cover = detail.querySelector<HTMLElement>('.feed-detail-cover')!
     const syncCoverRatio = () => {
          const ratio = cover.style.getPropertyValue('--feed-cover-ratio-value')
          if (ratio) detail.style.setProperty('--mockup-cover-ratio', ratio)
     }
     syncCoverRatio()
     cover.querySelector('img.feed-cover-image')?.addEventListener('load', syncCoverRatio, { once: true })

     if (index !== undefined) {
          detail.querySelector('.feed-detail')?.addEventListener('click', (event) => {
               if (!(event.target instanceof Element) || event.defaultPrevented) return
               if (event.target.closest('a, button, .feed-detail-cover')) return
               if (!window.getSelection()?.isCollapsed) return
               centerPost(index)
          })
     }

     // Keep the existing search links in the prototype instead of leaving for the live feed.
     for (const link of detail.querySelectorAll<HTMLAnchorElement>('a.feed-metadata-link')) {
          const search = new URL(link.href).search
          link.href = search ? `#${search.slice(1)}` : '#'
          link.addEventListener('click', (event) => event.stopImmediatePropagation(), { capture: true })
     }
     return detail
}

function setPositions() {
     let top = Math.floor((viewport - Math.min(slots[0].height, cardHeight)) / 2)
     for (const slot of slots) {
          const readingHeight = Math.min(slot.height, cardHeight)
          const inset = Math.floor((viewport - readingHeight) / 2)
          slot.top = top
          slot.start = top - inset
          slot.end = slot.start + slot.height - readingHeight
          top += slot.height + gap
     }
     track.style.height = `${viewport + slots.at(-1)!.end}px`
}

// Cover sizes can settle after loading. Adjust only the affected slots and keep
// the active post anchored, so late covers above it don't move the reading position.
const coverResize = new ResizeObserver(() => {
     if (single || !slots.length) return
     const oldStart = slots[active].start
     let changed = false
     for (const [index, { detail }] of mounted) {
          const height = detail.offsetHeight
          if (height === slots[index].height) continue
          slots[index].height = height
          changed = true
     }
     if (!changed) return
     setPositions()
     feed.scrollTop += slots[active].start - oldStart
     draw()
})

function measure(preserve = false) {
     if (single || !posts.length) return
     const offset = preserve ? feed.scrollTop - (slots[active]?.start ?? 0) : 0
     viewport = feed.clientHeight
     cardHeight = Math.round(viewport * .437)
     track.style.setProperty('--mockup-card-height', `${cardHeight}px`)
     const probe = document.createElement('div')
     probe.className = 'mockup-frame mockup-measure'
     probe.inert = true
     track.append(probe)
     slots = posts.map((post, index) => {
          const existing = mounted.get(index)?.detail
          if (!existing) probe.replaceChildren(createDetail(post))
          return { top: 0, height: (existing ?? probe.firstElementChild as HTMLElement).offsetHeight, start: 0, end: 0 }
     })
     probe.remove()
     setPositions()
     feed.scrollTop = slots[active].start + offset
     draw()
}

function draw() {
     if (single || !slots.length) return
     const scroll = feed.scrollTop
     const i = Math.max(0, slots.findLastIndex(({ start }) => start <= scroll))
     const next = slots[i + 1]
     active = next && scroll >= (slots[i].end + next.start) / 2 ? i + 1 : i
     const first = Math.max(0, active - 1)
     const last = Math.min(slots.length - 1, active + 1)
     for (const [index, { frame, detail }] of mounted) {
          if (index >= first && index <= last) continue
          coverResize.unobserve(detail)
          frame.remove()
          mounted.delete(index)
     }
     let mountedNewPost = false
     for (let index = first; index <= last; index++) {
          let entry = mounted.get(index)
          if (!entry) {
               const post = posts[index]
               const frame = document.createElement('div')
               frame.className = 'mockup-frame'
               frame.dataset.post = post.slug
               const detail = createDetail(post, index)
               const button = document.createElement('button')
               button.type = 'button'
               button.className = 'mockup-peek'
               button.setAttribute('aria-label', `Открыть: ${post.title}`)
               button.addEventListener('click', () => centerPost(index))
               frame.append(detail, button)
               const following = mounted.get(index + 1)?.frame ?? null
               track.insertBefore(frame, following)
               coverResize.observe(detail)
               entry = { frame, detail, button }
               mounted.set(index, entry)
               mountedNewPost = true
          }
          const { frame, detail, button } = entry
          const { top, height, start, end } = slots[index]
          const y = top - scroll
          // Keep the full reading range clear, then dim uniformly with distance from it.
          const distance = Math.max(start - scroll, scroll - end, 0)
          const progress = Math.min(1, distance / Math.max(1, viewport * .45))
          const dim = progress * progress * (3 - 2 * progress)
          frame.style.top = `${top}px`
          frame.style.setProperty('--mockup-dim', String(dim))
          const visible = Math.min(y + height, viewport) - Math.max(y, 0)
          const needsCenter = needsCentering(index)
          detail.toggleAttribute('data-center-on-click', index === active && needsCenter)
          detail.dataset.coverAction = coverAction(posts[index], needsCenter)
          detail.inert = index !== active
          button.hidden = index === active || visible < 20
     }
     if (mountedNewPost) updateActiveTrackElements(feedPlayerGetState())
}

function showMessage(text: string) {
     const message = document.createElement('p')
     message.className = 'mockup-message'
     message.setAttribute('role', 'status')
     message.textContent = text
     track.replaceChildren(message)
}

function openRoute() {
     const params = new URLSearchParams(location.hash.slice(1))
     const slug = params.get('post')
     const scope = scopes.find((key) => params.has(key)) ?? 'q'
     const query = params.get(scope) ?? ''
     input.value = query
     active = 0
     single = slug !== null
     coverResize.disconnect()
     mounted.clear()
     slots = []
     track.replaceChildren()
     track.style.height = ''
     track.style.removeProperty('--mockup-card-height')
     feed.scrollTop = 0
     if (single) {
          const post = allPosts.find((item) => item.slug === slug)
          if (!post) return showMessage('Пост не найден')
          track.append(createDetail(post))
          updateActiveTrackElements(feedPlayerGetState())
          return
     }
     posts = allPosts.filter((post) => postMatchesSearch(post, { scope, query }))
     if (!posts.length) return showMessage('Ничего не найдено')
     measure()
}

form.addEventListener('submit', (event) => {
     event.preventDefault()
     const query = input.value.trim()
     location.hash = query ? new URLSearchParams({ q: query }).toString() : ''
})
feed.addEventListener('scroll', () => {
     if (raf) return
     raf = requestAnimationFrame(() => {
          raf = 0
          draw()
     })
}, { passive: true })
window.addEventListener('feed-player:state-change', draw)
window.addEventListener('resize', () => measure(true))

loadPublicFeedIndex().then(({ posts: index }) => {
     allPosts = index
     feedPlayerInit()
     window.addEventListener('hashchange', openRoute)
     openRoute()
     void document.fonts.ready.then(() => measure(true))
}).catch(() => showMessage('Не удалось загрузить публикации'))
