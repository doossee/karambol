# Ответы для анкет магазинов

Ответы верны для игры без рекламы, покупок, аккаунтов и своего сервера, в которой чат приложения состоит только из готовых фраз. Если что-то из этого изменится, анкеты нужно заполнить заново.

## App Store Connect

| Раздел | Ответ |
|---|---|
| Platforms | iOS |
| Primary Language | Russian (или English, если важнее другие страны) |
| Bundle ID | `io.github.doossee.racer` |
| SKU | `racer-001` |
| Category | Games; подкатегории Racing и Action |
| Content Rights | Да, есть чужие материалы, права на них есть: открытые данные карт и рельефа, шрифты, снимки поверхностей (списки и лицензии: `LICENSE.txt` в `public/models`, `public/assets` и `public/fonts`) |
| Price | Free |
| Export compliance | Вопроса не будет: в приложении записано, что особого шифрования нет, шифрует сама iOS (AES-GCM, TLS, WebRTC). Подпись сообщений для службы-посредника игра считает своим кодом: это проверка подлинности, а не шифрование |
| Digital Services Act | Решаете вы. Бесплатная игра как хобби обычно «not a trader»; продавцу придётся показать в ЕС адрес, телефон и почту |
| Support URL | страница Issues проекта на GitHub |
| Marketing URL | адрес сайта игры |
| Privacy Policy URL | страница сайта с текстом из `privacy.md` |
| Copyright | год и ваше имя или псевдоним, например `2027 …` |

**App Privacy:** «Do you or your third-party partners collect data from this app?» → **No, we do not collect data from this app**. На странице будет «Data Not Collected».
Почему: Apple считает сбором только то, что вы или ваши партнёры можете читать дольше, чем нужно для ответа на запрос. Имя, ход гонки и фразы идут игрокам комнаты и нигде не хранятся.

**Age Rating**

| Вопрос | Ответ |
|---|---|
| Parental Controls, Age Assurance | No |
| Unrestricted Web Access | No |
| User-Generated Content | No: игроки ничего не публикуют. Свободный текст один, имя до 16 знаков, его видят игроки комнаты и те, кто подключён к тому же компьютеру в Wi-Fi. В быстрой игре приложение показывает вместо имён незнакомых номера |
| Social Media, Shared Location | No |
| Messaging and Chat | **Yes**: готовые фразы внутри комнаты, в быстрой игре и с незнакомыми |
| Advertising | No |
| Profanity, Horror, Alcohol, Dating, Medical, Sexuality: все строки | None / No |
| Cartoon or Fantasy Violence | **Frequent**: машины бьют друг друга всю гонку, взрываются, людей не ранят |
| Realistic Violence, Graphic Violence | None |
| Guns or Other Weapons | None: вместо оружия бильярдные шары |
| Gambling, Simulated Gambling, Contests, Loot Boxes | None / No |

Получится примерно 13+.

**App Review Information**

- Sign-in required: **No**.
- Имя, телефон и почта для связи: ваши, их видит только Apple.
- Notes, вставить целиком:

```
The whole game is inside the app and works offline: press "Race against bots" ("Гонка с ботами"), choose a track and start. No account, no ads, no purchases.

The game is played in landscape only. The gas is pressed automatically; steer with the buttons at the lower left, the balls are at the lower right.

Playing with friends: "Create a room" shows a code. Another device types this code, and the two devices connect directly (WebRTC). "Quick play" ("Быстрая игра") matches the player with strangers who are looking for a race at the same moment; before the first search the app says so and asks. Strangers appear in the app as "Racer 2", never by the name they have typed. In the app players talk only with a short list of ready phrases: nobody can type a message, and a text typed in the browser version is not shown in the app. The only free text is the name of a player, up to 16 characters, and the app shows it only in rooms entered by a code or in the same Wi-Fi. To test it you need two devices with the app, or one device and a browser at the site of the game.

The Local Network permission: a player may run the free companion program on a computer; the app then finds it in the same Wi-Fi, and its menu lists the open rooms on that computer: whoever is connected to the same computer can enter them without typing a code. The host can switch this off for a room. The app only exchanges messages with it and loads no code or pages from it. You can refuse the permission, everything else works.

The Motion permission appears only when the player chooses steering by tilt in the controls.

All cars, tracks and names of cars are original.
```

## Google Play Console

| Раздел | Ответ |
|---|---|
| App or game | Game |
| Free or paid | Free (платной бесплатную потом сделать нельзя) |
| Category | Racing |
| Tags | Racing, Arcade racing, Combat racing, если такие предложены |
| Contact details | Почта обязательна и видна всем: заведите отдельную для игры. Телефон можно не указывать |
| Privacy policy | страница сайта с текстом из `privacy.md` |
| App access | All functionality is available without special access |
| Ads | No, my app does not contain ads |
| Target audience | 13–15, 16–17, 18 and over. Младшие группы не отмечайте: они включают правила для детских приложений |
| News, Government, Financial features, Health | No / нет таких функций |
| Advertising ID | No |

**Data safety**

Google считает сбором любую отправку с телефона, кроме сквозного шифрования между отправителем и получателем. Прямая связь игроков под это исключение подходит. Комната на компьютере в Wi-Fi (без шифрования) и интернет-ссылка (через серверы Cloudflare) не подходят, поэтому данные нужно указать, хотя у вас ничего не хранится.

| Вопрос | Ответ |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **No**: внутри сети Wi-Fi шифрования нет |
| Do you provide a way for users to request that their data is deleted? | No: хранить и удалять нечего |
| Data types | Personal info → **Name** (имя в игре); Messages → **Other in-app messages** (готовые фразы); App activity → **Other actions** (ход гонки) |
| Для каждого: collected or shared | **Collected**. Shared не отмечайте: данные уходят другим игрокам по действию самого игрока, такое Google передачей не считает |
| Processed ephemerally | **Yes** |
| Required or optional | **Users can choose**: гонка с ботами ничего из этого не отправляет |
| Why is this data collected | **App functionality** |

**Content rating** (анкета IARC): категория **Game**.

| Вопрос | Ответ |
|---|---|
| Насилие | Да: столкновения и взрывы машин, без людей, без крови, в мультяшном или фантастическом духе |
| Насилие против людей, кровь, страх | Нет |
| Секс, грубый язык, наркотики, алкоголь | Нет |
| Азартные игры, в том числе понарошку; случайные платные предметы | Нет |
| Общение или обмен содержимым между игроками | **Да**: игроки одной комнаты видят имена друг друга и обмениваются готовыми фразами, свободного чата в приложении нет. Вход по коду, в открытую комнату на компьютере в той же сети Wi-Fi и без него, а «Быстрая игра» соединяет с незнакомыми, там вместо имён номера |
| Передача места игрока другим | Нет |
| Покупки | Нет |
| Открытый доступ в интернет, браузер | Нет |

Вопросы в анкете могут называться немного иначе: отвечайте по смыслу этой таблицы. Рейтинг система посчитает сама.

**Заявка на production после закрытого теста** (если Google её попросит):

```
Testers: [how many] friends who play games on their phones, invited personally. They raced against bots and with each other for [how many] days.
They reported: [what they found]. We changed: [what was fixed].
The game is a free arcade combat racer for players of 13 and older. It is ready because [what the testers can do now without problems].
```

Впишите в скобки то, что было на самом деле: Google сверяет ответы с ходом теста.
