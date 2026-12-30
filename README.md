# Twitch MultiView
Русскоязычный мультипросмотр Twitch. Cloudflare Worker + Static Assets + D1. Без сторонних проигрывателей и неофициальных API.

## Размещение на Cloudflare (из GitHub)
1. Создай репозиторий GitHub, загрузи исходники (сохрани структуру папок). 
2. Установи Node.js 22+ и в корне проекта выполни npm install, затем npx wrangler login.
3. Создай D1: npx wrangler d1 create twitch-multiview. Скопируй реальный database_id в wrangler.toml вместо REPLACE_WITH_D1_DATABASE_ID.
4. Создай таблицы: npx wrangler d1 migrations apply twitch-multiview --remote.
5. Разверни: npm run deploy. Скопируй точный HTTPS origin опубликованного Worker (без завершающего слеша).
6. В https://dev.twitch.tv/console/apps зарегистрируй приложение типа Confidential, с redirect URL: https://ТВОЙ-ДОМЕН/auth/callback. Включи 2FA на Twitch, если консоль требует. Получи Client ID и Client Secret.
7. В Cloudflare Workers & Pages → twitch-multiview → Settings → Variables and Secrets добавь APP_ORIGIN (точный origin), TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET (тип Secret). Не коммить ключи. Для CLI можно использовать npx wrangler secret put TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, APP_ORIGIN (каждая команда отдельно).
8. Открой сайт; войди через Twitch и импортируй подписки или добавь канал вручную. Вход OAuth требует только user:read:follows. Для чата Twitch может отдельно попросить авторизацию внутри iframe, это штатная функция Twitch.
9. Для дальнейших автодеплоев подключи GitHub в Cloudflare Workers Builds: репозиторий, ветка main, команда deploy — npx wrangler deploy. Укажи тот же Worker; не создавай новую БД при каждом деплое. Проверки GitHub Actions выполняются при push/PR.

## Локальная разработка
Заполни database_id, выполни npm install и npx wrangler d1 migrations apply twitch-multiview --local. Создай .dev.vars (не публикуй) с APP_ORIGIN=http://localhost:8787, TWITCH_CLIENT_ID и TWITCH_CLIENT_SECRET. Добавь http://localhost:8787/auth/callback в список redirect URLs Twitch. Запусти npm run dev. Для реального embed предпочтителен публичный HTTPS-домен.
npm run check и npm test проверяют синтаксис и базовую логику. Реальный OAuth, D1, Twitch embeds и одновременное воспроизведение проверяются после подключения настоящего приложения и домена.

## Что поддерживается
- Реальный OAuth Authorization Code Grant серверным способом (state, HttpOnly cookie, обновление токенов, почасовая проверка активных сессий).
- Избранное в D1 по Twitch user ID, импорт всех бесплатных подписок/follows с пагинацией.
- Get Streams каждые 30 секунд, порции до 100 ID, живые плееры не пересоздаются при обновлении метаданных. Возможны задержки браузерных таймеров в фоновых вкладках.
- Авто-сетка, выбор числа колонок с ограничением доступной ширины, независимые звук и качество (фактические настройки сохраняются в браузере), официальный чат, полноэкранный режим.
- Twitch требует видимый плеер не меньше 400×300 px и HTTPS. На очень узком экране доступна горизонтальная прокрутка. Автозапуск может блокироваться, особенно на мобильных; кнопка Смотреть запускает официальный плеер по действию пользователя.
- Twitch OAuth сайта не внедряет токен в Twitch iframe. Авторизация самого embed зависит от Twitch и cookies браузера.
- Баллы канала: официальная FAQ Twitch прямо исключает начисление при просмотре через сторонний embed. Helix Channel Points API предназначено для управления наградами вещателя, не для баланса зрителя или автосбора бонусов. Обходы, фоновые фиктивные просмотры и неофициальные API не реализованы. На каждой карточке есть ссылка Twitch, где баллы могут начисляться по правилам Twitch.
- Не гарантируется обход принудительной паузы нескольких плееров. Сайт только отображает официальные плееры и реальные события проигрывания, не отключает ограничения Twitch.

## Документация
https://dev.twitch.tv/docs/embed/video-and-clips/
https://dev.twitch.tv/docs/embed/chat/
https://dev.twitch.tv/docs/api/reference/
https://dev.twitch.tv/docs/authentication/validate-tokens/
https://help.twitch.tv/s/article/channel-points-faq
https://developers.cloudflare.com/workers/static-assets/binding/

## Безопасность
Токены хранятся только в закрытой D1, не передаются браузеру. Сессионный cookie HttpOnly, SameSite=Lax, Secure на HTTPS. Мутации проверяют Origin. Сессии живут до 30 дней; выход удаляет серверную сессию. Не добавляй доступ к D1 сторонним пользователям. Twitch client secret только в Secrets.

## Компактные карточки и дополнительное расширение Chrome
У каждого онлайн-канала собственный плеер и чат справа. Плеер остается не меньше 400×300 px (требование Twitch); минимальная ширина карточки 620 px. На узком экране доступна горизонтальная прокрутка. Баллы отображаются под видео, если дополнение сообщает реальное значение из открытой страницы Twitch.

### Подключение расширения (опционально, экспериментальная функция)
1. После публикации укажи **точный домен MultiView** в extension/manifest.json в externally_connectable.matches вместо https://multiview.example.invalid/*. Не используй wildcard для чужих доменов. Для локальной проверки разрешён localhost.
2. В Chrome/Edge открой chrome://extensions (edge://extensions), включи режим разработчика, нажми «Загрузить распакованное расширение», выбери папку extension.
3. Открой обычную страницу нужного канала на twitch.tv, войди в аккаунт Twitch и обнови страницу после установки расширения. В раскрывающемся меню расширения включи «Автосбор доступного сундука» (по умолчанию выключено). Не включай одновременно два авто-сборщика, чтобы исключить повторные клики.
4. Скопируй ID из меню расширения и вставь в MultiView → «Баллы · расширение», нажми OK. Баланс и статус обновляются раз в 10 секунд, только пока обычная вкладка соответствующего канала открыта. Убедись, что в Twitch и MultiView используется один аккаунт. Баланс выводится как видимая строка из Twitch, без домыслов.
5. Если поле показывает «—», значит реальное значение не получено; если текущая версия Twitch изменила DOM, селектор потребуется обновить. Расширение не делает запросов к приватному API Twitch, не подменяет сетевые запросы, не открывает вкладки автоматически и не влияет на ограничения многопоточного просмотра. Автосбор просто пробует нажать действительно присутствующую видимую кнопку бонуса канала, не обещает начисление. Проверка на живом Twitch с авторизованным аккаунтом пока не пройдена.

Принцип работы подтвержден открытым обсуждением разработчиков BetterTTV: https://github.com/night/betterttv/issues/5216 .


## Production deployment
Worker: `twitch-multiview-app` · https://twitch-multiview-app.cvote3.workers.dev
Twitch OAuth callback: `https://twitch-multiview-app.cvote3.workers.dev/auth/callback`. D1 is already provisioned; production schema initialized. Set `TWITCH_CLIENT_ID` and `TWITCH_CLIENT_SECRET` as Cloudflare runtime secrets. Never commit either secret to GitHub.

Cloudflare builds are connected to the `main` branch.
