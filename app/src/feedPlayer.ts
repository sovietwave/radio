import type { PublicFeedPost, PublicFeedTrack } from './feedTypes'
import { radioGetVolume, radioStopPlayback } from './radio'

export type FeedPlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error'
export type FeedPlayerAdjacentTrackDirection = 'previous' | 'next'

export interface FeedPlayerState {
     status: FeedPlayerStatus
     post: PublicFeedPost | null
     track: PublicFeedTrack | null
     trackIndex: number
     currentTime: number
     duration: number | null
     error: string | null
}

const stateChangeEventName = 'feed-player:state-change'
const openPostRequestEventName = 'feed-player:open-post-request'
const adjacentTrackRequestEventName = 'feed-player:adjacent-track-request'
const volumeChangeEventName = 'swr:volume-change'
const missingMediaError =
     'Mp3 не найден: проверьте PUBLIC_FEED_MEDIA_ROOT или серверный /feed/media'

let feedAudio: HTMLAudioElement | null = null
let isInitialized = false
let activeRequestId = 0
let activeAudioUrl = ''
let getVolume = radioGetVolume
let onAdjacentTrack: ((direction: FeedPlayerAdjacentTrackDirection) => void) | undefined

let state: FeedPlayerState = {
     status: 'idle',
     post: null,
     track: null,
     trackIndex: -1,
     currentTime: 0,
     duration: null,
     error: null,
}

const getTrackTitle = (post: PublicFeedPost, track: PublicFeedTrack): string =>
     track.title.trim() || post.title.trim() || 'Без названия'

const getTrackArtist = (post: PublicFeedPost, track: PublicFeedTrack): string =>
     track.artist.trim() || post.artist.trim() || 'Советская Волна'

const getDuration = (): number | null => {
     if (!feedAudio || !Number.isFinite(feedAudio.duration)) return state.duration
     return feedAudio.duration
}

const formatTime = (seconds: number | null): string => {
     if (seconds === null || !Number.isFinite(seconds)) return '0:00'

     const normalizedSeconds = Math.max(0, Math.floor(seconds))
     const minutes = Math.floor(normalizedSeconds / 60)
     const rest = normalizedSeconds % 60

     return `${minutes}:${rest.toString().padStart(2, '0')}`
}

export const feedPlayerRenderProgress = (
     snapshot: FeedPlayerState,
     progress: HTMLInputElement,
     timeElement: HTMLElement
) => {
     const duration = Math.max(0, snapshot.duration ?? 0)

     progress.disabled = !canSeek(snapshot)
     progress.max = `${duration}`
     progress.value = `${Math.min(snapshot.currentTime, duration)}`

     const time = `${formatTime(snapshot.currentTime)} / ${formatTime(snapshot.duration)}`
     if (timeElement.textContent !== time) timeElement.textContent = time
}

const cloneState = (): FeedPlayerState => ({ ...state })

const dispatchStateChange = () => {
     renderPlayerBar()
     window.dispatchEvent(
          new CustomEvent<FeedPlayerState>(stateChangeEventName, {
               detail: cloneState(),
          })
     )
}

const getElement = <T extends HTMLElement>(id: string): T | null =>
     document.getElementById(id) as T | null

const setButtonState = (
     id: string,
     disabled: boolean,
     label?: string
) => {
     const button = getElement<HTMLButtonElement>(id)
     if (!button) return

     button.disabled = disabled
     if (label) button.setAttribute('aria-label', label)
}

const renderPlayerBar = () => {
     const artistElement = getElement('feed-player-artist')
     const titleElement = getElement<HTMLButtonElement>('feed-player-title')
     const errorElement = getElement('feed-player-error')
     const toggleButton = getElement<HTMLButtonElement>('feed-player-toggle')

     const hasTrack = Boolean(state.post && state.track)
     const isPlayable = hasTrack && state.status !== 'error'

     if (artistElement) {
          artistElement.textContent =
               state.post && state.track
                    ? getTrackArtist(state.post, state.track)
                    : ''
     }

     if (titleElement) {
          if (state.post && state.track) {
               const title = getTrackTitle(state.post, state.track)

               titleElement.textContent = title
               titleElement.disabled = false
               titleElement.setAttribute('aria-label', `Открыть пост: ${title}`)
          } else {
               titleElement.textContent = ''
               titleElement.disabled = true
               titleElement.removeAttribute('aria-label')
          }
     }

     if (errorElement) {
          errorElement.textContent = state.error ?? ''
          errorElement.hidden = state.status !== 'error'
     }

     if (toggleButton) {
          toggleButton.disabled = !isPlayable
          toggleButton.dataset.status = state.status
          toggleButton.setAttribute(
               'aria-label',
               state.status === 'playing' ? 'Пауза' : 'Воспроизвести'
          )
     }

     setButtonState('feed-player-prev', !hasTrack)
     setButtonState('feed-player-next', !hasTrack)
}

const setState = (nextState: Partial<FeedPlayerState>) => {
     state = { ...state, ...nextState }
     dispatchStateChange()
}

const setStateForRequest = (
     requestId: number,
     nextState: Partial<FeedPlayerState>
) => {
     if (requestId !== activeRequestId) return
     setState(nextState)
}

const setAudioVolume = (volume: number) => {
     if (!feedAudio) return
     feedAudio.volume = Math.min(1, Math.max(0, volume))
}

const getAbsoluteAudioUrl = (audioUrl: string): string => {
     try {
          return new URL(audioUrl, window.location.href).href
     } catch {
          return audioUrl
     }
}

const isSameOriginFeedMediaUrl = (audioUrl: string): boolean => {
     try {
          const url = new URL(audioUrl, window.location.href)

          return (
               url.origin === window.location.origin &&
               url.pathname.startsWith('/feed/media/')
          )
     } catch {
          return false
     }
}

const assertPlayableFeedMedia = async (audioUrl: string) => {
     if (!isSameOriginFeedMediaUrl(audioUrl)) return

     const response = await fetch(audioUrl, {
          method: 'HEAD',
          cache: 'no-store',
     })
     const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''

     if (!response.ok || contentType.includes('text/html')) {
          throw new Error(missingMediaError)
     }
}

const isActiveAudioElementSource = () => {
     if (!feedAudio || !activeAudioUrl) return true

     return feedAudio.currentSrc === activeAudioUrl || feedAudio.src === activeAudioUrl
}

const getTrackSelection = (
     post: PublicFeedPost,
     trackId: string
): { track: PublicFeedTrack; trackIndex: number } | null => {
     const trackIndex = post.tracks.findIndex((track) => track.id === trackId)
     const track = post.tracks[trackIndex]

     return trackIndex >= 0 && track ? { track, trackIndex } : null
}

export const feedPlayerHasTrackSource = () => {
     if (!feedAudio || !state.track || !activeAudioUrl) return false

     const audioUrl = getAbsoluteAudioUrl(state.track.audioUrl)

     return (
          activeAudioUrl === audioUrl &&
          (feedAudio.currentSrc === audioUrl || feedAudio.src === audioUrl)
     )
}

const canSeek = (snapshot: FeedPlayerState) =>
     (snapshot.status === 'playing' || snapshot.status === 'paused') &&
     snapshot.duration !== null &&
     Number.isFinite(snapshot.duration) &&
     snapshot.duration > 0 &&
     feedAudio !== null &&
     feedAudio.readyState >= HTMLMediaElement.HAVE_METADATA &&
     feedPlayerHasTrackSource()

export const feedPlayerGetState = (): FeedPlayerState => cloneState()

export const feedPlayerSelectTrack = (
     post: PublicFeedPost,
     trackId: string
): boolean => {
     if (!feedAudio) return false

     const selection = getTrackSelection(post, trackId)
     if (!selection) return false

     activeRequestId += 1
     activeAudioUrl = ''
     feedAudio.pause()
     feedAudio.removeAttribute('src')
     feedAudio.load()

     setState({
          status: 'paused',
          post,
          track: selection.track,
          trackIndex: selection.trackIndex,
          currentTime: 0,
          duration: selection.track.duration,
          error: null,
     })

     return true
}

export const feedPlayerPlayTrack = (
     post: PublicFeedPost,
     trackId: string
) => {
     const selection = getTrackSelection(post, trackId)

     if (!feedAudio || !selection) return

     const requestId = activeRequestId + 1
     const { track, trackIndex } = selection
     const audioUrl = getAbsoluteAudioUrl(track.audioUrl)

     activeRequestId = requestId
     activeAudioUrl = ''
     setState({
          status: 'loading',
          post,
          track,
          trackIndex,
          currentTime: 0,
          duration: track.duration,
          error: null,
     })

     void assertPlayableFeedMedia(track.audioUrl)
          .then(() => {
               if (!feedAudio || requestId !== activeRequestId) return

               radioStopPlayback()

               activeAudioUrl = audioUrl
               feedAudio.pause()
               feedAudio.src = audioUrl
               feedAudio.currentTime = 0
               feedAudio.title = `${getTrackArtist(post, track)} - ${getTrackTitle(
                    post,
                    track
               )}`
               setAudioVolume(getVolume())

               void feedAudio.play().catch(() => {
                    setStateForRequest(requestId, {
                         status: 'error',
                         error: 'Не удалось воспроизвести трек',
                    })
               })
          })
          .catch((error) => {
               const message = error instanceof Error ? error.message : missingMediaError

               setStateForRequest(requestId, {
                    status: 'error',
                    error: message,
               })
          })
}

export const feedPlayerToggle = () => {
     if (!feedAudio || !state.track || !state.post) return

     if (state.status === 'playing' || state.status === 'loading') {
          feedAudio.pause()
          return
     }

     if (state.status === 'error') {
          feedPlayerPlayTrack(state.post, state.track.id)
          return
     }

     if (!feedPlayerHasTrackSource()) {
          feedPlayerPlayTrack(state.post, state.track.id)
          return
     }

     radioStopPlayback()
     setAudioVolume(getVolume())

     void feedAudio.play().catch(() => {
          setState({
               status: 'error',
               error: 'Не удалось воспроизвести трек',
          })
     })
}

const requestAdjacentTrack = (direction: FeedPlayerAdjacentTrackDirection) => {
     if (!state.post) return
     if (onAdjacentTrack) {
          onAdjacentTrack(direction)
          return
     }

     window.dispatchEvent(
          new CustomEvent(adjacentTrackRequestEventName, {
               detail: {
                    slug: state.post.slug,
                    direction,
               },
          })
     )
}

export const feedPlayerPrev = () => {
     if (!state.post || state.trackIndex < 0) return

     if (state.trackIndex === 0) {
          requestAdjacentTrack('previous')
          return
     }

     const previousTrack = state.post.tracks[state.trackIndex - 1]
     if (previousTrack) feedPlayerPlayTrack(state.post, previousTrack.id)
}

export const feedPlayerNext = () => {
     if (!state.post || state.trackIndex < 0) return

     const nextTrack = state.post.tracks[state.trackIndex + 1]
     if (nextTrack) {
          feedPlayerPlayTrack(state.post, nextTrack.id)
          return
     }

     requestAdjacentTrack('next')
}

export const feedPlayerStop = () => {
     activeRequestId += 1
     activeAudioUrl = ''

     if (feedAudio) {
          feedAudio.pause()
          feedAudio.removeAttribute('src')
          feedAudio.load()
     }

     setState({
          status: 'idle',
          post: null,
          track: null,
          trackIndex: -1,
          currentTime: 0,
          duration: null,
          error: null,
     })
}

const onFeedPlayTrackRequest = (event: Event) => {
     const { post, track } = (event as CustomEvent<{
          post: PublicFeedPost
          track: PublicFeedTrack
     }>).detail

     if (!post || !track) return
     feedPlayerPlayTrack(post, track.id)
}

const requestActivePostOpen = () => {
     if (!state.post || !state.track) return

     window.dispatchEvent(
          new CustomEvent(openPostRequestEventName, {
               detail: {
                    slug: state.post.slug,
               },
          })
     )
}

export const feedPlayerSeek = (value: number) => {
     if (!feedAudio || !canSeek(state) || !Number.isFinite(value)) return
     const currentTime = Math.min(Math.max(0, value), state.duration ?? 0)
     feedAudio.currentTime = currentTime
     setState({ currentTime })
}

const bindDomControls = () => {
     getElement<HTMLButtonElement>('feed-player-prev')?.addEventListener(
          'click',
          feedPlayerPrev
     )
     getElement<HTMLButtonElement>('feed-player-toggle')?.addEventListener(
          'click',
          feedPlayerToggle
     )
     getElement<HTMLButtonElement>('feed-player-next')?.addEventListener(
          'click',
          feedPlayerNext
     )
     getElement<HTMLButtonElement>('feed-player-title')?.addEventListener(
          'click',
          requestActivePostOpen
     )
}

const bindAudioEvents = () => {
     if (!feedAudio) return

     feedAudio.addEventListener('play', () => {
          if (!isActiveAudioElementSource()) return
          setState({ status: 'playing', error: null })
     })
     feedAudio.addEventListener('pause', () => {
          if (!isActiveAudioElementSource()) return
          if (state.status === 'idle' || state.status === 'error') return
          setState({ status: 'paused' })
     })
     feedAudio.addEventListener('loadedmetadata', () => {
          if (!isActiveAudioElementSource()) return
          setState({ duration: getDuration() })
     })
     feedAudio.addEventListener('timeupdate', () => {
          if (!isActiveAudioElementSource()) return
          setState({
               currentTime: feedAudio?.currentTime ?? 0,
               duration: getDuration(),
          })
     })
     feedAudio.addEventListener('ended', () => {
          if (!isActiveAudioElementSource()) return
          if (state.post && state.trackIndex >= 0) {
               feedPlayerNext()
               return
          }

          setState({
               status: 'paused',
               currentTime: state.duration ?? feedAudio?.currentTime ?? 0,
          })
     })
     feedAudio.addEventListener('error', () => {
          if (!isActiveAudioElementSource()) return
          if (state.status === 'idle') return
          setState({
               status: 'error',
               error: 'Ошибка загрузки mp3',
          })
     })
}

export const feedPlayerInit = (options: {
     getVolume?: () => number
     onAdjacentTrack?: (direction: FeedPlayerAdjacentTrackDirection) => void
} = {}) => {
     if (isInitialized) return

     getVolume = options.getVolume ?? radioGetVolume
     onAdjacentTrack = options.onAdjacentTrack
     feedAudio = document.createElement('audio')
     feedAudio.preload = 'metadata'
     feedAudio.setAttribute('playsinline', 'true')
     feedAudio.setAttribute('webkit-playsinline', 'true')
     setAudioVolume(getVolume())

     bindAudioEvents()
     bindDomControls()
     window.addEventListener('feed:play-track-request', onFeedPlayTrackRequest)
     window.addEventListener(volumeChangeEventName, (event) => {
          const volume = Number((event as CustomEvent<{ volume: number }>).detail?.volume)
          if (Number.isFinite(volume)) setAudioVolume(volume)
     })

     isInitialized = true
     renderPlayerBar()
}
