# CMS miejscówek: co dodać w repo serwera

Adres: `https://nerdlife.pl/sirilapp/nerd-astro-cms/`. Kod CMS wdraża się z tego repo, a obraz z bibliotekami, kontener i hasło są w repo serwera.

## Zmiany w repo serwera

1. **Obraz.** Skopiuj `Dockerfile` i `requirements.txt` z `server/cms/` do `ansible/roles/apps/files/cms/`, wgraj do `/opt/stacks/_cms/` i zbuduj `vps-cms` tak jak `vps-php`.
   Po każdej zmianie `requirements.txt` skopiuj plik ponownie.

2. **Sieć.** Osobna sieć bez wyjścia do internetu (rola `docker`), a w roli `caddy` dopisz `nerd-astro-cms` do listy `sieci` obok `grafana`:

   ```yaml
   - name: Utworz siec CMS miejscowek, bez internetu
     community.docker.docker_network:
       name: web_nerd-astro-cms
       internal: true
   ```

3. **Prawa, hasło i kontener** (rola `apps`, po zadaniu „Uruchom stosy”). Plik `compose.yml` z tego katalogu idzie do `ansible/roles/apps/files/cms-compose.yml`:

   ```yaml
   # PHP (33) i CMS (10001, grupa 33) zapisuja w tych samych katalogach
   - name: Prawa do danych miejscowek
     ansible.builtin.file:
       path: "/srv/apps/nerd-astro-spots/{{ item.d }}"
       state: directory
       owner: "33"
       group: "33"
       mode: "{{ item.m }}"
     loop: [{ d: data, m: "2770" }, { d: photos, m: "2775" }]

   - name: Utworz katalogi CMS
     ansible.builtin.file:
       path: "{{ item.p }}"
       state: directory
       owner: "{{ item.o }}"
       group: root
       mode: "{{ item.m }}"
     loop:
       - { p: /srv/apps/nerd-astro-cms, o: root, m: "0755" }
       - { p: /opt/stacks/nerd-astro-cms, o: root, m: "0750" }
       - { p: /opt/stacks/nerd-astro-cms/sekret, o: "10001", m: "0500" }

   # Bez pliku nikt sie nie zaloguje. Haslo: ./klucz-cms.sh
   - name: Wgraj skrot hasla CMS
     ansible.builtin.copy:
       dest: /opt/stacks/nerd-astro-cms/sekret/haslo
       content: "{{ vault_cms_haslo }}\n"
       owner: "10001"
       group: root
       mode: "0400"
     when: vault_cms_haslo is defined
     no_log: true

   - name: Wgraj compose CMS
     ansible.builtin.copy:
       src: cms-compose.yml
       dest: /opt/stacks/nerd-astro-cms/compose.yml
       mode: "0644"

   # Na nowym serwerze kod pojawia sie dopiero po pierwszym wdrozeniu nerd-astro
   - name: Sprawdz, czy jest kod CMS
     ansible.builtin.stat: { path: /srv/apps/nerd-astro-cms/app.py }
     register: cms_kod

   - name: Uruchom CMS
     community.docker.docker_compose_v2:
       project_src: /opt/stacks/nerd-astro-cms
       state: present
       wait: true
       wait_timeout: 120
     when: cms_kod.stat.exists
   ```

4. **Caddy**, blok `nerdlife.pl`, przed ostatnim `handle`:

   ```
   	redir /sirilapp/nerd-astro-cms /sirilapp/nerd-astro-cms/ 308
   	handle /sirilapp/nerd-astro-cms/* {
   		header X-Robots-Tag "noindex, nofollow"
   		reverse_proxy nerd-astro-cms:8080 {
   			header_up X-Forwarded-For {client_ip}
   		}
   	}
   ```

5. **`vps-deploy`**, projekt `nerd-astro`. `api.php` musi iść przed stroną: formularz nie może obiecywać zatwierdzania, zanim API zacznie go wymagać.

   ```bash
   SYNC=("nerd-astro-website/server/spots/api.php|/srv/apps/nerd-astro-spots/api.php"
         "nerd-astro-website/server/spots/.htaccess|/srv/apps/nerd-astro-spots/.htaccess"
         "nerd-astro-website/out|/srv/apps/nerd-astro"
         "nerd-astro-website/scripts/fetch-orbit-data.mjs|/srv/vps-orbit/fetch-orbit-data.mjs"
         "nerd-astro-website/server/cms|/srv/apps/nerd-astro-cms")
   ```

   Python czyta kod tylko przy starcie, więc po zmianie plików potrzebny jest restart (wylogowuje z CMS). Dodaj funkcję:

   ```bash
   # Restart CMS tylko wtedy, gdy zmienil sie jego kod
   cms_suma() { find /srv/apps/nerd-astro-cms -type f -exec sha256sum {} + 2>/dev/null | sort | sha256sum; }
   cms_restart() { # suma sprzed zmiany
     [ "$APP" = nerd-astro ] && [ "$1" != "$(cms_suma)" ] && docker container inspect nerd-astro-cms >/dev/null 2>&1 || return 0
     docker restart nerd-astro-cms >/dev/null
     odpowiada https://nerdlife.pl/sirilapp/nerd-astro-cms/login || { log "CMS nie odpowiada"; return 1; }
   }
   ```

   Przed pętlą kopiującą: `local suma; suma=$(cms_suma)`. Po niej: `cms_restart "$suma" || zle=1`. W gałęzi przywracania przed pętlą `suma=$(cms_suma)`, a po niej `cms_restart "$suma"`.

6. **`vps-backup`**. Wpis przechodzi między dwoma plikami JSON, więc kopia ma powstać pod tą samą blokadą. Przed `tar` całego `/srv/apps` dodaj:

   ```bash
   # Miejscowki: spojna kopia, w trakcie nikt nie zapisuje
   flock -w 60 /srv/apps/nerd-astro-spots/data/.lock tar -czf "$T/nerd-astro-spots.tar.gz" -C /srv/apps nerd-astro-spots
   ```

   Sprawdź, czy wysyłka do R2 obejmuje nowy plik.

7. **`vps-images`**. Obok `vps-php` buduj co tydzień `vps-cms` (`docker build -q --pull --no-cache -t vps-cms /opt/stacks/_cms`) i dodaj adres `/sirilapp/nerd-astro-cms/login` do `STRONY`.

8. **Monitoring**: `https://nerdlife.pl/sirilapp/nerd-astro-cms/zdrowie` w `prometheus.yml`. 200 = dane da się odczytać i zapisać, 503 = problem. Blokada `web-login` w fail2ban obejmuje `/login` bez zmian.

9. **Hasło**: `klucz-cms.sh` do głównego katalogu repo serwera.

## Kolejność

Żaden krok nie pokazuje niezatwierdzonych wpisów: nowe API zapisuje je do osobnego pliku, którego stare API nie zna.

1. Kopia: `sudo vps-backup`.
2. `./deploy.sh --tags docker,apps,caddy,backup,deploy`. CMS jeszcze nie startuje, bo nie ma kodu. Nie publikuj wtedy innych zmian nerd-astro: nowy `vps-deploy` wymaga katalogu `server/cms`.
3. Push tego repo na `main`. Od tej chwili nowe wpisy czekają, a opublikowane zostają na mapie.
4. `./deploy.sh --tags apps`: startuje CMS. Nikt się jeszcze nie zaloguje.
5. Właściciel ustawia hasło: `./klucz-cms.sh`.

## Drugi krok logowania: kod z maila

Po dobrym haśle CMS wysyła 6-cyfrowy kod na adres właściciela. Włącza to plik `sekret/poczta` z adresem i hasłem skrzynki:

- nie ma pliku: wystarcza hasło, a CMS pokazuje, że drugi krok jest wyłączony;
- jest plik: kod jest wymagany zawsze, także gdy wysyłka nie działa albo plik jest uszkodzony. Włączenie wylogowuje wszystkich.

CMS nadal nie ma internetu. Mały kontener `nerd-astro-cms-poczta` przekazuje samo TCP do `ssl0.ovh.net:465`, a certyfikat i nazwę serwera sprawdza CMS.

Zmiany w repo serwera:

1. `compose.yml` z tego katalogu do `ansible/roles/cms/files/compose.yml`. Doszły: cztery zmienne `CMS_MAIL_FILE` i `CMS_SMTP_*`, usługa `poczta`, sieci `poczta` (bez internetu) i `wyjscie`. Obraz się nie zmienia.
2. W roli `cms`, po zadaniu „Wgraj skrot hasla CMS”:

   ```yaml
   # Wlacza kody z maila. Obie wartosci naraz, bo niepelny plik zamyka logowanie.
   - name: Wgraj ustawienia poczty CMS
     ansible.builtin.copy:
       dest: /opt/stacks/nerd-astro-cms/sekret/poczta
       content: "{{ {'adres': vault_cms_adres, 'haslo': vault_smtp_haslo_b64 | b64decode} | to_json }}"
       owner: "10001"
       group: root
       mode: "0400"
     when: vault_cms_adres is defined and vault_smtp_haslo_b64 is defined
     no_log: true
   ```

   Zadanie „Sprawdz, czy jest kod CMS” ma sprawdzać `przekaznik.py` zamiast `app.py`: bez tego pliku Docker utworzyłby w jego miejscu katalog.
3. `klucz-cms-adres.sh` do głównego katalogu. W `klucz-poczta.sh` zmień `wdroz apps,monitoring` na `wdroz apps,monitoring,cms`.
4. `vps-deploy`: po zmianie kodu restartuj też przekaźnik: `docker restart nerd-astro-cms nerd-astro-cms-poczta`. Dopiero gdy drugi kontener istnieje.
5. fail2ban: bez zmian. Adres drugiego kroku to `/sirilapp/nerd-astro-cms/kod/login`, więc liczy go reguła `web-login` (10 wysłanych formularzy w 10 minut = blokada na godzinę).

Kolejność:

1. Push tego repo. Nic się jeszcze nie zmienia dla właściciela, poza jednym wylogowaniem i informacją w CMS.
2. Zmiany w repo serwera i `./deploy.sh --tags cms,deploy`.
3. Właściciel: `./klucz-cms-adres.sh` i `./klucz-poczta.sh`, w dowolnej kolejności. Drugi krok włącza się po obu.
4. Od razu zalogować się i sprawdzić, czy kod przyszedł (także folder Spam).

**Wejście awaryjne**, gdy mail nie przychodzi. Hasło nadal jest potrzebne, a kod z tego polecenia działa raz, przez 10 minut:

```bash
sudo docker exec nerd-astro-cms python awaria.py
```

Wyłączenie drugiego kroku tylko świadomie, na serwerze: usunięcie `/opt/stacks/nerd-astro-cms/sekret/poczta`. Następne `./deploy.sh` włączy go znowu.

## Dokładne pozycje

Mapa zapisuje i pokazuje dokładny punkt (do 6 miejsc po przecinku). 14.12.2026 pozycje 5 pierwszych wpisów zaokrąglono do około 100 m, a kopia sprzed zmiany leży w `data/spots-przed-zaokragleniem-*.json`.

Przywrócenie, raz, po wdrożeniu tej wersji:

```bash
sudo docker exec nerd-astro-cms python migracja.py przywroc
```

Zmienia tylko pozycje, które nadal są równe zaokrąglonym, także we wpisach czekających, odrzuconych i w koszu. Pozycji poprawionych w CMS nie rusza, a drugie uruchomienie nic nie zmienia. Kopia zostaje. Gdy nie będzie już potrzebna: `migracja.py usun-kopie`.

## Gdy coś się zepsuje

- Powrót do starego `api.php`: mapa działa, czekające pozostają ukryte, ale **nowe wpisy znów są publikowane od razu**.
- „Nie da się odczytać pliku…”: CMS i formularz celowo niczego nie zapisują. Przywróć `spots.json` i `moderation.json` razem, z tej samej kopii.
