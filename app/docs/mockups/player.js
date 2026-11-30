// The standalone air variants use fixtures; the server-backed stand supplies its feed.
const feedContent = document.getElementById('feed-content')?.content
const sprites = feedContent ? '/assets/sprites/' : '../../public/assets/sprites/'
const icon = (name) => `<img src="${sprites}${name}.svg" alt="">`
const button = (id, label, image) =>
    `<button id="${id}" type="button" class="icon-button" aria-label="${label}">${icon(image)}</button>`

const tracks = [
    { artist: 'LILII', title: 'Рассветы', city: 'Самара', date: '14.05.2026', tags: ['sovietwave', 'indiepop'], duration: 224 },
    { artist: 'ssshhhiiittt!', title: 'домой', city: 'Ярославль', date: '30.04.2026', tags: ['sovietwave', 'dreampop'], duration: 202 },
    { artist: 'hehehe', title: 'Наугад', city: 'Владивосток, Москва', date: '03.04.2026', tags: ['sovietwave', 'indiepop'], duration: 286 },
    { artist: 'Привет', title: 'Нормально', city: 'Москва', date: '01.04.2026', tags: ['sovietwave', 'indiepop'], duration: 141 },
]
const radio = { artist: 'Past Day', title: 'Осенний день', city: 'Санкт-Петербург', artistUrl: 'https://pastdayband.bandcamp.com' }
const airHistory = [
    ['18:42', radio.artist, radio.title],
    ['18:39', 'Наукоград', 'Глубина'],
    ['18:34', 'ЛУЧ', 'Звёздный странник'],
    ['18:31', tracks[0].artist, tracks[0].title],
]
const radioActions = `
    <div class="air-actions" id="air-actions">
        <button id="air-toggle" type="button" aria-label="Эфир" aria-expanded="false" aria-controls="air-list">${icon('icons/air')}${feedContent ? '' : '<span>Эфир</span>'}</button>
        <span class="listeners" aria-label="35 слушателей">${icon('icons/listeners')}35</span>
    </div>`
const airInBar = document.body.dataset.air !== 'screen'

document.body.insertAdjacentHTML('afterbegin', `
    <div class="frame" aria-hidden="true"></div>
    <main>
        <section class="radio" id="radio" aria-label="Радио">
            <div class="radio-track">
                <div class="radio-artist">${feedContent ? `<a href="${radio.artistUrl}" target="_blank" rel="noopener" title="Страница артиста">${radio.artist}</a>` : radio.artist}</div>
                <div class="radio-title">${radio.title}</div>
                ${button('radio-play', 'Слушать радио', 'play')}
                <div class="radio-city">${radio.city}</div>
                ${airInBar ? '' : radioActions}
            </div>
            <aside id="air-list" class="${feedContent ? 'air-panel' : 'air-list'}" aria-label="История эфира" hidden>
                ${feedContent ? `
                    <header class="air-panel-header">
                        <h2>Дневной эфир</h2>
                        <div>7:00 — 19:00 МСК</div>
                        <div>#chillwave #dreamwave #sovietwave</div>
                    </header>` : ''}
                <ol>
                    ${airHistory.map(([time, artist, title]) => `
                        <li><time>${time}</time> ${feedContent
                            ? `<div>${artist}<span class="air-panel-track">${title}</span></div>`
                            : `${artist} — ${title}`}</li>`).join('')}
                </ol>
            </aside>
        </section>
        <section ${feedContent ? '' : 'class="content"'} id="feed" aria-label="Лента" hidden>
            ${feedContent ? '' : `
            <div class="feed-column">
                <form id="search" role="search">
                    <input type="search" name="query" aria-label="Поиск по ленте" placeholder="Поиск">
                    <select name="scope" aria-label="Область поиска">
                        <option value="all">Везде</option>
                        <option value="artist">Артист</option>
                        <option value="title">Музыка</option>
                        <option value="tags">Тег</option>
                        <option value="city">Город</option>
                    </select>
                    <button type="submit" class="icon-button" aria-label="Найти">${icon('icons/search')}</button>
                </form>
                <div id="posts">
                    ${tracks.map(({ artist, title, city, date, tags }, i) => `
                        <article class="post" data-post="${i}">
                            <div class="cover" aria-hidden="true"></div>
                            <div class="post-body">
                                <h2>${artist} — ${title}</h2>
                                <div class="post-meta">${date} · ${city}</div>
                                <button type="button" class="track-row" data-track="${i}" aria-pressed="false">${icon('play')}<span>${title}</span></button>
                                <div class="post-meta">${tags.map((tag) => `#${tag}`).join(' · ')}</div>
                            </div>
                        </article>`).join('')}
                    <p id="no-results" hidden>Ничего не найдено</p>
                </div>
            </div>`}
        </section>
        <section class="content about" id="about" hidden><h1>О нас</h1></section>
    </main>
    <footer class="dock">
        <nav class="sections" id="section-navigation" aria-label="Разделы">
            <a href="#radio">Радио</a>
            <a href="#feed">Лента</a>
            <a href="#about">О нас</a>
        </nav>
        <div class="bar" id="bar">
            <div class="transport">
                <div class="transport-controls">
                    ${button('previous', 'Предыдущий трек', 'skip-back')}
                    ${button('play', 'Пауза', 'pause')}
                    ${button('next', 'Следующий трек', 'skip-forward')}
                </div>
                <div class="now-playing">
                    <div class="track-line"><span id="artist"></span><span id="track-title"></span></div>
                    ${feedContent ? '' : `<div id="progress-row" class="progress-row">
                        <input id="progress" type="range" min="0" step="1" aria-label="Позиция трека">
                        <span id="track-time"></span>
                    </div>`}
                </div>
            </div>
            <div class="bar-actions">
                ${airInBar ? radioActions : ''}
                ${button('background', 'Сменить фон', 'icons/back')}
                <div class="volume">
                    ${button('mute', 'Выключить звук', 'icons/volume')}
                    <input id="volume" type="range" min="0" max="100" value="75" aria-label="Громкость">
                </div>
            </div>
        </div>
        <button id="logo" type="button" aria-label="Скрыть интерфейс" aria-expanded="true" aria-controls="bar">${icon('logo')}</button>
    </footer>`)

const byId = (id) => document.getElementById(id)
if (feedContent) byId('feed').append(feedContent)
const root = document.body
const links = [...document.querySelectorAll('.sections a')]
const trackRows = [...document.querySelectorAll('[data-track]')]
const panels = ['radio', 'feed', 'about']
const feed = { index: 0, time: 0 }
let liveFeed
let source = 'radio'
let playing = !feedContent
let section
let feedScroll = 0
let volume = 75
let unmutedVolume = volume

const changeIcon = (id, label, image) => {
    const target = byId(id)
    target.setAttribute('aria-label', label)
    target.firstElementChild.src = `${sprites}${image}.svg`
}

const showAirList = (show) => {
    byId('air-list').hidden = !show
    byId('air-toggle').setAttribute('aria-expanded', String(show))
}

const renderSection = () => {
    const hash = location.hash.slice(1).split('?')[0]
    const next = panels.includes(hash) ? hash : root.dataset.defaultSection || 'radio'
    if (section === next) return
    if (!feedContent && section === 'feed') feedScroll = byId('feed').scrollTop
    section = next
    root.dataset.section = section
    for (const id of panels) byId(id).hidden = id !== section
    if (!feedContent && section === 'feed') byId('feed').scrollTop = feedScroll
    if (section !== 'radio') showAirList(false)
    if (airInBar) byId('air-actions')?.toggleAttribute('hidden', section !== 'radio')
    byId('background').hidden = section !== 'radio'
    for (const link of links) {
        if (link.hash === `#${section}`) link.setAttribute('aria-current', 'page')
        else link.removeAttribute('aria-current')
    }
    window.dispatchEvent(new Event('mockup:section'))
}

const formatTime = (seconds) =>
    `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`

const renderProgress = (time, duration) => {
    byId('progress').max = duration ?? 0
    byId('progress').value = time
    byId('track-time').textContent = duration === null
        ? '— / —'
        : `${formatTime(time)} / ${formatTime(duration)}`
}

const renderPlayer = () => {
    const isFeed = source === 'feed'
    const state = isFeed && liveFeed?.getState()
    const { artist, title } = !isFeed ? radio : state
        ? { artist: state.track?.artist || state.post?.artist || '', title: state.track?.title || state.post?.title || 'Выберите трек' }
        : tracks[feed.index]
    byId('artist').textContent = artist
    byId('track-title').textContent = title
    if (!feedContent) {
        byId('previous').hidden = byId('next').hidden = byId('progress-row').hidden = !isFeed
        renderProgress(feed.time, isFeed ? tracks[feed.index].duration : null)
    }
    const active = state ? state.status === 'playing' : playing
    byId('play').disabled = state?.status === 'loading'
    changeIcon('play', active ? 'Пауза' : 'Воспроизвести', active ? 'pause' : 'play')
    const radioPlaying = !isFeed && playing
    changeIcon('radio-play', radioPlaying ? 'Пауза радио' : 'Слушать радио', radioPlaying ? 'pause' : 'play')
    for (const row of trackRows) {
        const active = isFeed && Number(row.dataset.track) === feed.index
        row.setAttribute('aria-pressed', String(active))
        row.firstElementChild.src = `${sprites}${active && playing ? 'pause' : 'play'}.svg`
    }
    window.dispatchEvent(new Event('mockup:player'))
}

const changeSource = (next) => {
    source = next
    if (liveFeed) {
        if (source === 'radio') liveFeed.stop()
        else liveFeed.selectDefault()
    }
    renderPlayer()
}

const connectFeedPlayer = (player) => {
    liveFeed = player
    window.addEventListener('feed-player:state-change', (event) => {
        if (event.detail.track) source = 'feed'
        renderPlayer()
    })
}

const playFeed = (index) => {
    if (feed.index !== index) feed.time = 0
    playing = source === 'feed' && feed.index === index ? !playing : true
    feed.index = index
    source = 'feed'
    renderPlayer()
}

const skip = (offset) => playFeed((feed.index + offset + tracks.length) % tracks.length)
byId('previous').onclick = () => liveFeed ? liveFeed.previous() : skip(-1)
byId('next').onclick = () => liveFeed ? liveFeed.next() : skip(1)
byId('play').onclick = () => {
    if (source === 'feed' && liveFeed) {
        liveFeed.toggle()
        return
    }
    playing = !playing
    renderPlayer()
}
byId('radio-play').onclick = () => {
    playing = source !== 'radio' || !playing
    changeSource('radio')
}
for (const row of trackRows) row.onclick = () => playFeed(Number(row.dataset.track))
if (!feedContent) {
    byId('progress').oninput = (event) => {
        feed.time = Number(event.target.value)
        renderProgress(feed.time, tracks[feed.index].duration)
    }
    setInterval(() => {
        if (source !== 'feed' || !playing) return
        if (++feed.time >= tracks[feed.index].duration) skip(1)
        else renderProgress(feed.time, tracks[feed.index].duration)
    }, 1000)
}

const offlineSearch = byId('search')
if (offlineSearch) offlineSearch.onsubmit = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const query = form.get('query').trim().toLowerCase()
    const scope = form.get('scope')
    let found = false
    for (const post of document.querySelectorAll('[data-post]')) {
        const { artist, title, city, tags } = tracks[Number(post.dataset.post)]
        const fields = { artist, title, city, tags: tags.join(' ') }
        const values = scope === 'all' ? Object.values(fields) : [fields[scope]]
        post.hidden = !values.some((value) => value.toLowerCase().includes(query))
        if (!post.hidden) found = true
    }
    byId('no-results').hidden = found
    byId('feed').scrollTop = 0
}

const setVolume = (value) => {
    volume = value
    if (volume > 0) unmutedVolume = volume
    byId('volume').value = volume
    changeIcon('mute', volume ? 'Выключить звук' : 'Включить звук', volume ? 'icons/volume' : 'icons/mute')
    if (liveFeed) window.dispatchEvent(new CustomEvent('swr:volume-change', { detail: { volume: volume / 100 } }))
}
byId('volume').oninput = (event) => setVolume(Number(event.target.value))
byId('mute').onclick = () => setVolume(volume ? 0 : unmutedVolume)
byId('air-toggle').onclick = () => showAirList(byId('air-list').hidden)

const backgrounds = ['day20', 'day19', 'day10']
let backgroundIndex = 0
byId('background').onclick = () => {
    backgroundIndex = (backgroundIndex + 1) % backgrounds.length
    byId('radio').style.backgroundImage = `url("${sprites}bg/${backgrounds[backgroundIndex]}.jpg")`
}

byId('logo').onclick = () => {
    const collapsed = root.classList.toggle('collapsed')
    byId('bar').hidden = collapsed
    document.querySelector('.sections').hidden = collapsed
    byId('logo').setAttribute('aria-expanded', String(!collapsed))
    byId('logo').setAttribute('aria-label', collapsed ? 'Показать интерфейс' : 'Скрыть интерфейс')
    showAirList(false)
}
window.addEventListener('hashchange', renderSection)
renderSection()
renderPlayer()
