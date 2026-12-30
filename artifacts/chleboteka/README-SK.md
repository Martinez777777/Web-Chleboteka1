# Chlebotéka — inštalácia na Websupport

Balík obsahuje hotový web a PHP API. Po nahratí nepotrebuje Node.js ani Replit. Administrácia ukladá obsah do MySQL alebo MariaDB.

## Čo treba mať

- Webhosting s PHP 8.2 alebo novším
- Databázu MySQL alebo MariaDB a jej prihlasovacie údaje
- HTTPS zapnuté pre doménu

## Inštalácia

1. Vo WebAdmine majte vytvorenú MariaDB databázu a poznajte hostiteľa (vrátane portu, napr. `3314`), názov databázy, meno používateľa a heslo.
2. Rozbaľte `chleboteka-websupport.zip` a cez FTP/SFTP (alebo Správcu súborov vo WebAdmine) nahrajte **obsah archívu** vrátane skrytého súboru `.htaccess` do koreňového priečinka webu (zvyčajne `web` alebo `public_html`).
3. V koreňovom priečinku skopírujte `config.example.php` ako `config.php` (ak už na hostingu `config.php` máte, ponechajte ho a neprepíšte ho).
4. V `config.php` doplňte údaje databázy (`db_host`, prípadne `db_port`, `db_name`, `db_user`, `db_password`). Namiesto ukážkového `app_secret` vložte vlastný náhodný kľúč (aspoň 64 znakov), prípadne ho vygenerujte:

   ```sh
   php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
   ```

   Kľúč ani heslo databázy nikomu neposielajte a nevkladajte ich do verejného chatu.
5. Skontrolujte, že priečinok `uploads` môže zapisovať PHP. Bežne stačia práva `755`; ak hosting používa odlišného vlastníka súborov, riaďte sa nastavením Websupportu.
6. Otvorte `https://vaša-domena.sk/admin`. Ak používate **existujúcu databázu**, prihlásite sa svojím pôvodným heslom a všetky uložené údaje aj nahrané obrázky zostanú zachované (nové položky ako cookies lišta a Sviatky – Otváracie hodiny sa bezpečne doplnia automaticky). Pri úplne novej databáze sa prihlásite predvoleným heslom `admin123` a hneď si nastavíte vlastné heslo.

Tabuľky sa vytvoria automaticky pri prvom použití stránky, ak ešte neexistujú. Súbor `schema.mysql.sql` je priložený aj pre prípad, že chcete tabuľky vytvoriť vopred cez phpMyAdmin.

## Administrácia a obsah

Na `/admin` môžete upravovať texty, SEO údaje a sociálne siete, zapínať a vypínať sekcie (vrátane sekcie **Sviatky – Otváracie hodiny** s fotkou a zväčšením), spravovať spodnú **cookies lištu a okno o spracovaní osobných údajov**, meniť logo a obrázky, spravovať textové oznamy a popup okná, ponuku, obedové menu, galériu, kontakty, mapu a otváracie hodiny. V časti **Jazyky** môžete zapnúť angličtinu, nemčinu a ukrajinčinu a upraviť preklady textov webu aj jednotlivých položiek. Slovenčina zostáva zapnutá.

Popup okná sa zobrazujú pri každom otvorení stránky alebo podstránky a po 15 sekundách sa zavrú automaticky. Návštevník ich môže zavrieť aj tlačidlom X.

## Ak sa stránka nepripojí k databáze

- Overte údaje v `config.php`, najmä hostiteľa databázy, port (`db_port` alebo `host:port`) a jej názov.
- Skontrolujte vo WebAdmine, že používateľ má prístup k databáze.
- Hosting musí mať zapnuté PHP 8.2+ a rozšírenia `PDO MySQL`, `fileinfo` a `session`.
- Chyby nájdete v serverových logoch Websupportu. Do verejného webu nevkladajte prihlasovacie údaje.

## Zálohy a aktualizácie

Zálohujte databázu aj priečinok `uploads`. Pri aktualizácii nahrajte nové súbory, ale **neprepíšte** vlastný `config.php`, databázu ani obsah priečinka `uploads`.
