import { initPostFeedMockup } from '../../src/postFeedMockup'

const postFeed = initPostFeedMockup(() => volume / 100)
connectFeedPlayer(postFeed)

// Move the controls from the playback mockup into independent layout items.
const dock = document.querySelector('.dock')
const toolbar = document.createElement('div')
toolbar.className = 'layout-toolbar'
toolbar.innerHTML = `
    <button id="edit-layout" type="button" aria-pressed="true">Раскладка</button>
    <label>Раздел <select id="layout-section"><option value="radio">Радио</option><option value="feed">Лента</option><option value="about">О нас</option></select></label>
    <label>В плеере <select id="layout-source"><option value="radio">Радио</option><option value="feed">Лента</option></select></label>
    <label>Вкладки <select id="layout-tabs">
        <optgroup label="Новые варианты">
            <option value="logo-above-dock">Логотип над панелью</option>
            <option value="around-logo-contour">Вокруг логотипа · волна</option>
            <option value="edge-marks">Метки на кромке</option>
            <option value="keys">Клавиши в панели</option>
            <option value="around-logo">Вокруг логотипа</option>
            <option value="section-picker">Переключатель раздела</option>
        </optgroup>
        <optgroup label="Мягкая плашка">
            <option value="rail-contour">В контуре панели</option>
            <option value="rail-recess">Утопленная</option>
            <option value="rail-frame">Тень рамки</option>
            <option value="rail-light">Подсветка</option>
        </optgroup>
        <optgroup label="Предыдущие варианты">
            <option value="rail">Раздельные</option>
            <option value="rail-soft">Мягкая плашка без теней</option>
            <option value="rail-edge">Плашка с риской</option>
            <option value="underline">Линия</option>
            <option value="pills">Капсулы</option>
        </optgroup>
    </select></label>
    <label id="logo-contrast-control">Контраст логотипа <select id="logo-contrast">
        <option value="soft-rise">Мягкий выступ</option>
        <option value="shade">Мягкая тень</option>
        <option value="outline">Только контур</option>
        <option value="original">Как было</option>
    </select></label>
    <label>Высота <input id="layout-height" type="range" min="70" max="240" step="1"> <output for="layout-height"></output></label>
    <button id="reset-layout" type="button">Сбросить</button>`
root.prepend(toolbar)

dock.insertAdjacentHTML('afterbegin', `
    <svg class="dock-contour" viewBox="0 0 800 80" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 78 H40 C130 78 100 8 255 8 Q400 1 545 8 C700 8 670 78 760 78 H800 V80 H0 Z"/>
        <path class="instrument-curve" d="M0 78 C115 78 132 75 205 40 C278 5 326 3 400 3 C474 3 522 5 595 40 C668 75 685 78 800 78 V80 H0 Z"/>
        <path class="soft-rise-curve" d="M0 78 C104 78 152 64 212 38 C272 12 324 3 400 3 C476 3 528 12 588 38 C648 64 696 78 800 78 V80 H0 Z"/>
    </svg>`)

// One shared highlight slides between the three labels.
const dial = document.createElement('span')
dial.className = 'tuning-scale'
dial.setAttribute('aria-hidden', 'true')
dial.innerHTML = `
    <svg class="tuning-contour" viewBox="0 0 100 40" preserveAspectRatio="none">
        <path d="M0 40 C15 40 10 5 34 3 Q50 0 66 3 C90 5 85 40 100 40 Z"/>
    </svg>`
document.querySelector('.sections').append(dial)

const sectionMenu = document.querySelector('.sections')
const sectionPicker = document.createElement('button')
sectionPicker.type = 'button'
sectionPicker.className = 'section-picker-toggle'
sectionPicker.setAttribute('aria-expanded', 'false')
sectionMenu.append(sectionPicker)

const setPickerOpen = (open) => {
    sectionPicker.setAttribute('aria-expanded', String(open))
    sectionMenu.toggleAttribute('data-open', open)
}
sectionPicker.onclick = () => setPickerOpen(!sectionMenu.hasAttribute('data-open'))
sectionMenu.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !sectionMenu.hasAttribute('data-open')) return
    setPickerOpen(false)
    sectionPicker.focus()
})
sectionMenu.addEventListener('click', (event) => {
    if (sectionMenu.hasAttribute('data-open') && event.target.closest('a')) {
        setPickerOpen(false)
        sectionPicker.focus()
    }
})
document.addEventListener('pointerdown', (event) => {
    if (!sectionMenu.contains(event.target)) setPickerOpen(false)
})

const settings = [
    ['.sections', 'menu', 'Навигация'],
    ['#logo', 'logo', 'Логотип'],
    ['.track-line', 'track', 'Артист и трек'],
    ['#previous', 'previous', 'Предыдущий трек'],
    ['#play', 'play', 'Play / пауза'],
    ['#next', 'next', 'Следующий трек'],
    ['#progress-row', 'progress', 'Прогресс трека'],
    ['#air-toggle', 'air', 'Эфир'],
    ['.listeners', 'listeners', 'Слушатели'],
    ['#background', 'background', 'Смена фона'],
    ['#mute', 'mute', 'Кнопка динамика'],
    ['#volume', 'volume', 'Громкость'],
]

const items = settings.map(([selector, id, label]) => {
    const widget = document.querySelector(selector)
    const holder = document.createElement('div')
    holder.className = 'layout-item'
    holder.dataset.item = id
    const grip = document.createElement('button')
    grip.type = 'button'
    grip.className = 'layout-grip'
    grip.setAttribute('aria-label', `Переместить: ${label}`)
    holder.append(widget, grip)
    dock.append(holder)
    return { id, holder, widget, grip }
})
byId('bar').remove()
byId('logo').removeAttribute('aria-controls')
byId('logo').onclick = () => {
    const collapsed = root.classList.toggle('collapsed')
    setPickerOpen(false)
    byId('logo').setAttribute('aria-expanded', String(!collapsed))
    byId('logo').setAttribute('aria-label', collapsed ? 'Показать интерфейс' : 'Скрыть интерфейс')
    showAirList(false)
}

// The layout is kept separately for wide and narrow viewports.
// Keep the previous draft intact; it used different slots and panel heights.
const storageKey = 'swr-dock-layout-v2'
let saved = {}
try {
    saved = JSON.parse(localStorage.getItem(storageKey)) || {}
} catch {
    // Some browsers disallow localStorage on file://. Editing still works.
}
const saveLayout = () => {
    try {
        localStorage.setItem(storageKey, JSON.stringify(saved))
    } catch {
        // Keep changes in memory if storage is unavailable.
    }
}
const narrow = matchMedia('(max-width: 1150px)')
const profile = () => narrow.matches ? 'narrow' : 'wide'
const getLayout = () => (saved[profile()] ??= { positions: {} })
const clamp = (value, min, max) => Math.min(Math.max(min, max), Math.max(min, value))
const instrumentStyles = ['around-logo-contour', 'logo-above-dock']
const usesInstrumentPanel = () => instrumentStyles.includes(root.dataset.tabs)
const logoAboveDock = () => root.dataset.tabs === 'logo-above-dock'
const hasSoftRise = () => logoAboveDock() && root.dataset.logoContrast === 'soft-rise'
const menuInset = () => narrow.matches ? 8 : 16

const initialPosition = ({ id, holder }) => {
    const center = (dock.clientWidth - holder.offsetWidth) / 2
    const right = (gap) => dock.clientWidth - holder.offsetWidth - gap
    const volumeWidth = byId('volume').offsetWidth || 56
    const buttonWidth = byId('mute').offsetWidth || 34
    const row = Math.round((dock.clientHeight - 40) / 2)
    const lastRow = dock.clientHeight - 44
    const style = root.dataset.tabs
    if (usesInstrumentPanel()) {
        const y = (height) => Math.round((dock.clientHeight - height) / 2)
        const raisedLogo = logoAboveDock()
        const topRow = raisedLogo ? 0 : menuInset()
        const keysY = narrow.matches ? topRow + 44 : Math.max(topRow, y(52))
        const volumeY = narrow.matches ? keysY + 44 : y(52)
        const trackX = narrow.matches ? 58 : 80
        const sectionX = narrow.matches ? 8 : trackX + byId('artist').parentElement.offsetWidth + 16
        const progressX = sectionX + (narrow.matches ? 50 : 58)
        const gap = narrow.matches ? 8 : 16
        const menuY = narrow.matches ? dock.clientHeight - holder.offsetHeight : y(holder.offsetHeight)
        return {
            menu: [center, raisedLogo ? menuY : -holder.offsetHeight + menuInset()],
            logo: [center, raisedLogo ? -holder.offsetHeight - 8 : (narrow.matches ? dock.clientHeight - holder.offsetHeight : y(60))],
            play: [narrow.matches ? 8 : 16, narrow.matches ? topRow : keysY],
            track: [trackX, narrow.matches ? topRow : keysY],
            previous: [sectionX, keysY], progress: [progressX, keysY + 12],
            next: [progressX + byId('progress-row').offsetWidth + gap, keysY],
            listeners: [sectionX, keysY], air: [sectionX + (narrow.matches ? 74 : 90), keysY],
            mute: [right(volumeWidth + buttonWidth + gap * 3), volumeY],
            volume: [right(buttonWidth + gap * 2), volumeY],
            background: [right(gap), volumeY],
        }[id]
    }
    const menu = [center, {
        keys: narrow.matches ? lastRow - 28 : row - 10,
        'around-logo': -holder.offsetHeight,
        'edge-marks': -holder.offsetHeight,
        'rail-contour': -holder.offsetHeight - 4,
    }[style] ?? -holder.offsetHeight - 8]
    if (narrow.matches) return {
        menu, logo: [center, lastRow],
        play: [8, 4], track: [52, 4],
        previous: [8, 44], progress: [52, 51], next: [52 + 146, 44],
        listeners: [12, 44], air: [62, 44],
        mute: [right(volumeWidth + buttonWidth + 10), lastRow],
        volume: [right(buttonWidth + 7), lastRow], background: [right(4), lastRow],
    }[id]
    const sectionLeft = 64 + byId('track-title').parentElement.offsetWidth + 12
    return {
        menu, logo: [center, row + (style === 'keys' ? 12 : 0)],
        play: [16, row], track: [64, row],
        previous: [sectionLeft, row], progress: [sectionLeft + 48, row + 8],
        next: [sectionLeft + 56 + byId('progress-row').offsetWidth, row],
        listeners: [sectionLeft, row], air: [sectionLeft + 52, row],
        mute: [right(volumeWidth + buttonWidth + 36), row],
        volume: [right(buttonWidth + 28), row], background: [right(16), row],
    }[id]
}

const placeItem = ({ id, holder }, [x, y]) => {
    const maxX = dock.clientWidth - holder.offsetWidth
    const raisedLogo = logoAboveDock()
    const edgeAligned = ['edge-marks', 'around-logo'].includes(root.dataset.tabs)
    const abovePanel = raisedLogo ? id === 'logo' : id === 'menu' && root.dataset.tabs !== 'keys'
    const upperEdge = raisedLogo || edgeAligned ? 0 : usesInstrumentPanel() ? menuInset() : -4
    const maxY = (abovePanel ? upperEdge : dock.clientHeight) - holder.offsetHeight
    const minY = (abovePanel || id === 'menu' && !raisedLogo) ? Math.min(-96, maxY) : 0
    const point = [clamp(x, 0, maxX), clamp(y, minY, maxY)]
    holder.style.left = `${point[0]}px`
    holder.style.top = `${point[1]}px`
    if (id === 'logo' && hasSoftRise()) {
        dock.style.setProperty('--contour-center', `${point[0] + holder.offsetWidth / 2}px`)
        dock.style.setProperty('--contour-height', `${-point[1] + 18}px`)
    }
    if (id === 'menu') {
        if (!hasSoftRise()) {
            dock.style.setProperty('--contour-center', `${point[0] + holder.offsetWidth / 2}px`)
            dock.style.setProperty('--contour-height', `${-point[1] + 14}px`)
        }
        holder.style.setProperty('--contour-overlap', `${-point[1] - holder.offsetHeight + 2}px`)
    }
    return point
}
const positionKey = (id) => {
    const style = root.dataset.tabs
    const customMenu = id === 'menu' && ['edge-marks', 'keys', 'around-logo', 'section-picker'].includes(style)
    return usesInstrumentPanel() || customMenu || (id === 'logo' && style === 'keys')
        ? `${style}:${id}` : id
}
const positionItems = () => {
    const { positions } = getLayout()
    for (const item of items) {
        if (!item.holder.getClientRects().length) continue
        placeItem(item, positions[positionKey(item.id)] ?? initialPosition(item))
    }
}

const heightControl = byId('layout-height')
const tabsControl = byId('layout-tabs')
const logoContrast = byId('logo-contrast')
const syncLogoContrast = () => {
    root.dataset.logoContrast = logoContrast.value
    if (logoAboveDock()) positionItems()
}
logoContrast.onchange = syncLogoContrast
syncLogoContrast()

const requestedTabs = new URLSearchParams(location.search).get('tabs')
if ([...tabsControl.options].some(({ value }) => value === requestedTabs)) {
    tabsControl.value = requestedTabs
}
const syncTabs = () => {
    root.dataset.tabs = tabsControl.value
    root.toggleAttribute('data-instrument-panel', usesInstrumentPanel())
    byId('logo-contrast-control').hidden = !logoAboveDock()
    setPickerOpen(false)
    syncHeight()
}
tabsControl.onchange = syncTabs

const syncHeight = () => {
    const height = getLayout().height ?? (narrow.matches ? 172 : usesInstrumentPanel() ? 70 : 72)
    heightControl.value = height
    toolbar.querySelector('output').textContent = `${height}px`
    root.style.setProperty('--dock', `${height}px`)
    positionItems()
}
heightControl.oninput = () => {
    getLayout().height = Number(heightControl.value)
    syncHeight()
    saveLayout()
}
byId('reset-layout').onclick = () => {
    delete saved[profile()]
    syncHeight()
    saveLayout()
}
narrow.addEventListener('change', syncHeight)
window.addEventListener('resize', positionItems)
new ResizeObserver(() => root.style.setProperty('--editor', `${toolbar.offsetHeight}px`)).observe(toolbar)
document.fonts.ready.then(positionItems)

const setEditing = (editing) => {
    root.toggleAttribute('data-editing', editing)
    root.classList.remove('collapsed')
    byId('logo').setAttribute('aria-expanded', 'true')
    byId('logo').setAttribute('aria-label', 'Скрыть интерфейс')
    byId('edit-layout').setAttribute('aria-pressed', String(editing))
    for (const { widget, grip } of items) {
        widget.inert = editing
        grip.hidden = !editing
    }
    positionItems()
}
byId('edit-layout').onclick = () => setEditing(!root.hasAttribute('data-editing'))

for (const item of items) {
    const { id, holder, grip } = item
    let drag
    const pos = () => [holder.offsetLeft, holder.offsetTop]
    const move = (x, y) => {
        getLayout().positions[positionKey(id)] = placeItem(item, [x, y])
    }
    grip.onpointerdown = (event) => {
        if (drag || event.button !== 0) return
        drag = { pointer: event.pointerId, origin: pos(), x: event.clientX, y: event.clientY }
        grip.setPointerCapture(event.pointerId)
        holder.classList.add('dragging')
    }
    grip.onpointermove = (event) => {
        if (drag?.pointer !== event.pointerId) return
        move(drag.origin[0] + event.clientX - drag.x, drag.origin[1] + event.clientY - drag.y)
    }
    grip.onlostpointercapture = () => {
        drag = null
        holder.classList.remove('dragging')
        saveLayout()
    }
    grip.onkeydown = (event) => {
        const directions = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
        const direction = directions[event.key]
        if (!direction) return
        event.preventDefault()
        const step = event.shiftKey ? 10 : 1
        const [x, y] = pos()
        move(x + direction[0] * step, y + direction[1] * step)
        saveLayout()
    }
}

const syncSection = () => {
    byId('layout-section').value = section
    sectionPicker.textContent = links.find((link) => link.hash === `#${section}`).textContent
    setPickerOpen(false)
    byId('air-toggle').hidden = section !== 'radio'
    dock.querySelector('.listeners').hidden = section !== 'radio'
    for (const id of ['previous', 'next', 'progress-row']) byId(id).hidden = section !== 'feed'
    // Keep the shared camera slot, but do not add backgrounds to the other sections.
    byId('background').hidden = false
    byId('background').disabled = section !== 'radio'
    syncSource()
    positionItems()
}
const syncSource = () => {
    byId('layout-source').value = source
    const { track, duration, status } = postFeed.getState()
    const hasTrack = source === 'feed' && track !== null
    for (const id of ['previous', 'next']) byId(id).disabled = !hasTrack
    byId('progress').disabled = !hasTrack || !duration || status === 'loading' || status === 'error'
}
byId('layout-section').onchange = (event) => { location.hash = event.target.value }
byId('layout-source').onchange = (event) => {
    playing = true
    changeSource(event.target.value)
}
window.addEventListener('mockup:section', syncSection)
window.addEventListener('mockup:player', syncSource)
syncTabs()
syncSection()
setEditing(!new URLSearchParams(location.search).has('preview'))
