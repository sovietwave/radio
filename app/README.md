# web application

```shell
# install
npm i

# dev-server
npm start

# build and preview `dist/` folder
npm run preview

# build `dist/` folder
npm run build

```

## Дизайн-стенд

[Атлас текущих стилей](http://localhost:8080/docs/design-sizes.html) открывается через тот же
dev-сервер. Слева — каталог действующих стилей приложения. Справа — самостоятельная
система из шести текстовых ролей с образцами, размерами и назначением; на узком экране
она идёт первой. Элементы управления вынесены отдельно. Стенд не меняет стили приложения.

Из каталога `app` запустите `npm start` и откройте
<http://localhost:8080/post-feed-mockup.html> (если порт занят, используйте порт
из вывода Vite). Стенд не работает через `file://`:
Vite отдаёт модули, индекс `/feed/index.json` и медиа `/feed/media/`. Если обложки
или MP3 не загружаются, задайте `PUBLIC_FEED_MEDIA_ROOT` с путём к каталогу
публикаций перед запуском Vite (PowerShell: `$env:PUBLIC_FEED_MEDIA_ROOT = 'D:\путь\к\Постам'`).
Индекс загружается и без этого каталога; радио на стенде имитируется.

Стенд открывается в режиме просмотра. Кнопка **Раскладка** переключает
режим редактирования: перетаскивайте элементы ниже верхней панели стенда
или перемещайте их стрелками (с Shift — по 10 px).
Кнопки **Радио**, **Лента** и **О нас** перемещаются отдельно. Позиции и высота
сохраняются в браузере отдельно для широкого и узкого окна. Переключатель **Раздел**
меняет экран, **В плеере** — источник. Запуск трека из публикации переключает
нижний плеер на ленту. Старый адрес `/docs/mockups/layout.html` ведёт на тот же
стенд, начиная с радио.

В раскладке **Три зоны** слева находятся логотип, кнопки разделов и инструменты
открытого раздела. В центре — плеер текущего источника, справа — звук.
Перемотка трека из ленты доступна под ним в карточке поста, а поле поиска можно
перемещать отдельно.

## TODO

- [ ] Настроить Progressive Web Application
- [ ] download all `fonts/stereonic` variants

## Radio fallback noise

`public/assets/sfx/radio-static.wav` is a temporary, procedurally generated
radio-noise loop. It contains no third-party recordings and can be replaced
without changing the application code.

Recommended replacement format: mono WAV, 8–30 seconds, without speech, music,
clipping, or a noticeable loop seam. For a third-party replacement, record the
source URL, author, download date, license, and any edits in this section.

Useful libraries:

- [Freesound](https://freesound.org/search/?q=radio+tuning) — filter results by
  CC0 and verify the license on the individual sound page.
- [OpenGameArt](https://opengameart.org/) — select Sound Effects and CC0.
- [Mixkit Radio SFX](https://mixkit.co/free-sound-effects/radio/) — free under
  the Mixkit license; not CC0.
- [Pixabay Radio Tuning](https://pixabay.com/sound-effects/search/radio-tuning/)
  — free under the Pixabay Content License; not CC0.

