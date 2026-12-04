# Chlebotéka — inštalácia na Websupport

Balík obsahuje hotový web a PHP API. Po nahratí nepotrebuje Node.js ani Replit. Administrácia ukladá obsah do MySQL alebo MariaDB.

## Čo treba mať

- Webhosting s PHP 8.2 alebo novším
- Databázu MySQL alebo MariaDB a jej prihlasovacie údaje
- HTTPS zapnuté pre doménu

## Inštalácia

1. Vo WebAdmine vytvorte databázu a databázového používateľa. Poznačte si hostiteľa, názov databázy, meno používateľa a heslo.
2. Rozbaľte `chleboteka-websupport.zip` a cez FTP/SFTP nahrajte **obsah archívu** do koreňového priečinka webu (zvyčajne `public_html`).
3. V koreňovom priečinku skopírujte `config.example.php` ako `config.php`.
4. V `config.php` doplňte údaje databázy. Namiesto ukážkového `app_secret` vložte vlastný náhodný kľúč. Vygenerujete ho na počítači s PHP:

   ```sh
   php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
   ```

   Kľúč ani heslo databázy nikomu neposielajte a nevkladajte ich do verejného chatu.
5. Skontrolujte, že priečinok `uploads` môže zapisovať PHP. Bežne stačia práva `755`; ak hosting používa odlišného vlastníka súborov, riaďte sa nastavením Websupportu.
6. Otvorte `https://vaša-domena.sk/admin` a prihláste sa predvoleným heslom `admin123`. Používateľské meno netreba. Pri prvom prihlásení si nastavíte vlastné heslo ľubovoľnej dĺžky; nesmie byť prázdne.
7. Prihláste sa a doplňte skutočnú adresu, telefón, otváracie hodiny, fotografie a ponuku.

Tabuľky sa vytvoria pri prvom použití stránky. Súbor `schema.mysql.sql` je priložený aj pre prípad, že chcete tabuľky vytvoriť vopred cez phpMyAdmin.

## Administrácia a obsah

Na `/admin` môžete upravovať texty a SEO údaje, zapínať a vypínať sekcie, meniť logo a obrázky, spravovať textové oznamy a popup okná, ponuku, obedové menu, galériu, kontakty, mapu a otváracie hodiny. V časti **Jazyky** môžete zapnúť angličtinu, nemčinu a ukrajinčinu a upraviť preklady textov webu aj jednotlivých položiek. Slovenčina zostáva zapnutá. Zmeny sa uložia do databázy. Predvolený prístup je určený iba na prvé prihlásenie; po zmene hesla používajte nové heslo a HTTPS.

Popup okná sa zobrazujú pri každom otvorení stránky alebo podstránky a po 15 sekundách sa zavrú automaticky. Návštevník ich môže zavrieť aj tlačidlom X.

## Ak sa stránka nepripojí k databáze

- Overte údaje v `config.php`, najmä hostiteľa databázy a jej názov.
- Skontrolujte vo WebAdmine, že používateľ má prístup k databáze.
- Hosting musí mať zapnuté rozšírenia PHP `PDO MySQL`, `fileinfo` a `session`.
- Chyby nájdete v serverových logoch Websupportu. Do verejného webu nevkladajte prihlasovacie údaje.

## Zálohy a aktualizácie

Zálohujte databázu aj priečinok `uploads`. Pri aktualizácii nahrajte nové súbory, ale neprepíšte vlastný `config.php`, databázu ani nahrané obrázky.
