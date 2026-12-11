# Sürüm notları

Her sürümün GitHub sayfasındaki notlar buradan alınır: başlık `## <sürüm>` biçiminde olmalı.

## 3.91.3

- **Dock şimdilik kapalı:** Dock hazır olana kadar kullanıma kapatıldı; Windows görev çubuğu her zamanki gibi duruyor. Ayarlardaki dock seçenekleri de gizlendi.

## 3.91.2

- **Dock'ta Mağaza uygulamaları açılıyor:** Terminal, WhatsApp gibi Microsoft Store uygulamaları dock'tan (sabit, yeni pencere) artık açılıyor; önceden Windows "erişim engellendi" deyip sessizce açmıyordu.
- Dock'ta bir uygulamaya hızlı iki kez tıklayınca ikincisi boşa gitmiyor (küçült → geri getir).

## 3.91.1

- **Dock artık pencerelerin üstüne binmiyor:** Sabit dock'un yeri Windows'a ayrılmış alan olarak bildiriliyor; tam ekran (büyütülmüş) tarayıcı ve diğer pencereler dock'un üstünde bitiyor, alt kenardaki düğmeler yine tıklanıyor. Akıllı ya da göz atma modunda ve tam ekran oyun/videoda bu alan kalkar.

## 3.91.0

- **Dock'ta durum köşesi:** Görev çubuğu gizliyken Wi-Fi/Ethernet, ses ve (dizüstünde) pil artık dock'un sağ ucunda görünüyor; tıklayınca Windows'un hızlı ayarları açılıyor (Wi-Fi, ses, Bluetooth…). Yanında saat ve tarih; tıklayınca bildirimler ve takvim.
- **Tarihlere saat:** Tarih eklerken isteğe bağlı saat ya da saat aralığı (ör. 14:00–16:00) girebilirsin. Listede, masaüstü kartında ve çentik takviminde görünür; aynı gündeki tarihler saate göre sıralanır.

## 3.90.1

- **Dock hep görünür:** Dock artık varsayılan olarak "Sabit"; pencereler üstüne gelince kendi kendine gizlenip açılmıyor. İstersen Ayarlar → Genel → Çentik → "Dock davranışı".
- **Çentik şimdilik kapalı:** Üstteki çentik tarayıcının üstüne bindiği için varsayılan olarak kapatıldı. Açmak için Ayarlar → Genel → Çentik.

## 3.90.0

- **Çentikte "Şu an" sayfası:** Takvim Masa'da zaten olduğu için çentiğin takvim/zamanlayıcı sayfası yerine o an ne yaptığına göre değişen bir sayfa geldi:
  - Öndeki uygulama ve sekme adı (tarayıcıda açık sayfa), o uygulamada bugün ne kadar kaldığın, bugünkü toplam ekran süresi.
  - **İndirilenler:** Son indirdiğin dosyalar; tıkla aç, sürükleyip bir yere bırak (WhatsApp, Discord, klasör…), klasörde göster. Tarayıcıdayken en üstte.
  - **Son kopyalananlar:** Kopyaladığın son yazı ve linkler; tıklayınca yeniden kopyalanır, linki aç ya da Masa'nın Pano kartına iğnele. Yalnız bellekte durur, diske yazılmaz; parola yöneticisi öndeyken kaydedilmez.
  - Claude Code'un 5 saatlik limiti ve sıfırlanmaya kalan süre; tek tıkla odak turu başlat/duraklat.

## 3.89.1

- **Dock görev çubuğunun yerini alıyor:** Dock artık varsayılan olarak açık; Windows görev çubuğu gizlenir, Masa kapanınca geri gelir. Masa'nın yardımcısı yeniden başlasa ya da Explorer çökse de görev çubuğu yine gizlenir. İstemezsen Ayarlar → Genel → Çentik → "Görev çubuğu yerine dock".
- **Simge alanı:** Dock'taki ˄ düğmesi gizli görev çubuğunu bir an gösterip saatin yanındaki simgelere (Discord, Steam…) götürür; fareyi uzaklaştırınca yine gizlenir.

## 3.89.0

- **Dock:** İstersen Windows görev çubuğunun yerine ekranın altında yaylı bir dock. Açık uygulamalar, sabitlediklerin (ilk açılışta görev çubuğundakiler gelir), pencere önizlemesi, sağ tıkla kapat/sabitle; başlat düğmesinde Masa'nın logosu. Dock açıkken görev çubuğu gizlenir, kapatınca ya da Masa kapanınca geri gelir. Ayarlar → Genel → Çentik → "Görev çubuğu yerine dock" (varsayılan kapalı).
- **Çentikte bağlantılar:** Wi-Fi (ağ listesi, bağlan, parola), Bluetooth (aç/kapa, eşli cihazlar) ve ekran parlaklığı artık çalışıyor.
- **Çentikte takvim ve yapılacaklar:** Takvimde Masa'ya eklediğin tarihler ve dini günler görünür; yapılacaklar listesi Masa'nınkiyle aynı.
- **Raf:** Çentiğe dosya ya da yazı bırak; rafta durur, oradan başka bir yere sürükleyebilir ya da açabilirsin.
- **Masa'nın görünümü:** Çentik Masa'nın yazı tipini, temanın vurgu rengini ve Claude Code durumunda Masa'nın maskotunu kullanıyor; yazılarda "Nectar" yerine "Masa".
- **Ayarlar:** Çentik ve dock davranışı (Sabit / Akıllı / Göz atma) Ayarlar → Genel → Çentik'ten seçilebilir.

## 3.88.1

- **Çentik:** Açılışta o an çalışan Claude Code oturumu hemen görünür; şarkı kapağı çentik sonradan açılsa da gelir.

## 3.88.0

- **Çentik (Nectar):** Ekranın üstünde, ortada yaylı animasyonlu bir ada. Üst kenara gelince açılır: çalan şarkı (kapak, oynat/duraklat, ileri/geri), ses seviyesi, hava durumu, saat, takvim ve Claude Code'un o an ne yaptığı (onayını beklerken maskot ve turuncu nokta). Tam ekran oyun, video ve sunumda gizlenir, tıklamaları engellemez. Arayüz açık kaynak [Nectar](https://github.com/kua8/Nectar)'dan (kua8); müzik, ses ve Claude Code bilgisini Masa verir. Ayarlar → Genel → Çentik ile kapatılabilir.
- **Lisans GPL-3.0 oldu:** Nectar GPL-3.0 olduğu için Masa da bu sürümden itibaren GPL-3.0. Kod yine açık ve ücretsiz; önceki sürümler MIT olarak kalır.

## 3.87.1

- **Duvar kağıdı seçimi yine çalışıyor:** Kendi duvar kağıdını koyduğunda Masa arka planını kapatıyordu; sonra Görünüm'den bir Masa duvar kağıdı (ya da kendi fotoğrafından pixel duvar kağıdı) seçince hiçbir şey değişmiyordu. Artık seçtiğin anda Masa arka planı yeniden açılır ve duvar kağıdı uygulanır.

## 3.87.0

- **Rehber:** Masa'da nerede ne var, maskotla adım adım: masaüstündeki düğmeler, Masam bölümleri, Görünüm, Kartlar, kartların yerini değiştirme, ayarlarda arama. İlk açılışta bir kez gelir; Ayarlar → Genel → "Rehberi başlat" ile istediğin zaman yeniden.
- **Güncellemeler kendiliğinden kurulur:** Yeni sürüm inince bilgisayar 5 dakika boşta kalınca Masa kendini günceller ve birkaç saniyede yeniden açılır; kartların yerinde kalır. Ayarlar → Genel → "Güncellemeleri kendiliğinden kur" ile kapatılabilir.
- **Güncelleme hatırlatması:** Kurulmayı bekleyen sürüm varsa masaüstünün sağ altında "Güncelle" düğmesi çıkar ve 3 saatte bir hatırlatılır. Güncellemelere artık 2 saatte bir ve bilgisayar uykudan uyanınca bakılır.

## 3.86.1

- **Pixel takvimde yazılar okunaklı:** Ay adı, günler ve gün bilgisi artık kartların yazı tipiyle, net çiziliyor; zemin ve işaretler yine pixel.
- **Kandil orucu:** Regaib, Miraç, Berat ve Mevlid kandili günleri nafile oruç günü olarak işaretlenir (takvimde turkuaz rakam); önceki akşam hatırlatma gelir.

## 3.86.0

- **Dini günler kartı:** Bugünün hicri tarihi, bu gece kandil varsa "Bu gece Regaib Kandili", bugünün ve (öğleden sonra) yarının orucu, Ramazan'da iftar ve sahur saati, sıradaki kandil ve bayramlar kaç gün kaldığıyla. Tarihler Diyanet takviminden (2026–2029), internet gerekmez. Ayarlar → Kartlar → "Dini günler".
- **Pixel takvim:** Pixel karttaki takvim düğmesine, odadaki ya da sahnedeki takvim yaprağına tıklayınca sahne iri pikselli bir duvar takvimine döner: kandiller altın noktalı, bayramlar yeşil, Ramazan mor, sünnet oruç günleri (arefe, aşure, eyyam-ı biyz, Şevval) turkuaz. Bir güne tıkla, o günün hicri tarihi, kandili, orucu sağda yazar. Oklar, tekerlek ya da ←→ ay değiştirir; Esc ya da X kapatır.
- **Hatırlatmalar:** Kandil ve bayram günü bildirim; Ramazan'dan ve sünnet oruçlardan önceki akşam "sahura kalkmayı unutma". Maskot da söyler. Ayarlar → Kartlar → "Dini gün hatırlatmaları".
- **Kandil süsü:** Kandil günlerinde sahnenin üstünde fenerler ve hilal; dini günlerde takvim yaprağının başlığı altın.

## 3.85.2

- **Maskotun yeri yine sabit:** Sürükleyip taşıma kaldırıldı; maskot hep kartların altında, sağda durur. Taşınmış maskot da kendiliğinden yerine döner.

## 3.85.1

- **Maskotun soru kutusu kaldırıldı:** Tıklayınca yine o an işe yarar bir şey söyler, ama altında soru kutusu açılmaz. Açık balona tekrar tıklamak onu kapatır.

## 3.85.0

- **Cuma hatırlatması:** Cuma günü öğle vaktinden 45 dk önce "Hayırlı cumalar" bildirimi gelir (Namaz vakitleri kartı açıkken; Ayarlar → Kartlar'dan kapatılabilir).
- **Maskot kendiliğinden haber veriyor:** Cuma, namaz vakti yaklaşınca ve girince, 10 dk içinde ders, bir saat içinde yağmur, bugün/yarın sınav ve akşam bitmemiş işler için balonda söyler; sabah kısa bir özet verir. Her biri günde bir kez; odaktayken ve gece susar. Balondaki düğme ilgili sayfayı açar. Ayarlar → Kartlar → "Maskot kendiliğinden konuşsun" ile kapatılır.
- **Maskota soru sor:** Tıklayınca o an işe yarar bir şey söyler ve altında soru kutusu açılır: "hava nasıl", "akşam kaçta", "cuma", "sıradaki ders", "maç var mı", "sınavım ne zaman", "yapılacaklar", "saat kaç".
- **Maskotu taşı:** Sürükleyip istediğin yere koyabilirsin, orada kalır. Ayarlar → Kartlar → Maskotun yeri → "Yerine koy" ile kartların altına döner.
- **Daha canlı:** Pozlar arasında yumuşak geçiş; üstüne gelince el sallar ve imlece doğru eğilir, bir karta tıklayınca o yöne bakar.

## 3.84.0

- **Namaz vakitleri kartı:** Hava durumundaki şehre göre, Diyanet hesabıyla günün altı vakti (imsak, güneş, öğle, ikindi, akşam, yatsı). Üstte sıradaki vakit ve kalan süre, içinde bulunduğun vakit vurgulu; yatsıdan sonra yarının imsakı. İstersen vakit girince bildirim gelir. Vakitler saklandığı için internet yokken de çalışır. Ayarlar → Kartlar → Namaz vakitleri'nden açılır.

## 3.83.1

- **Masa açılınca duvar kağıdını değiştirmiyor:** Masa arka planı kapalıyken bile her açılışta Masa'nın eski resmi duvar kağıdı olarak geri geliyordu. Artık arka plan kapalıysa Masa duvar kağıdına dokunmuyor; Masa kapalıyken kendi duvar kağıdını değiştirdiysen de açılınca onu ezmiyor, kendi arka planını kapatıyor.

## 3.83.0

- **Yağmur uyarısı:** Hava kartında saatlik tahmine bakan yeni bir satır var: "Yağmur 16:00 · %80", yağıyorsa "Yağmur yağıyor · dinmesi 18:00", karda kar tanesiyle. Günün ilk açılışında bugün yağış varsa "Bugün yağmur var, şemsiyeni almayı unutma" bildirimi, yağış bir saat içinde başlayacaksa "Yağmur yaklaşıyor" bildirimi gelir.
- **Sıcaklık bazı bilgisayarlarda yanlış ya da boş çıkıyordu:** Ekran kartı sıcaklığı artık Görev Yöneticisi'nin kullandığı yoldan okunuyor; NVIDIA, AMD ve Intel'de çalışıyor, dizüstünde ekran kartını uyandırmıyor. Windows'un hiç değişmeyen sabit bir sayı verdiği bilgisayarlarda bu yanlış değer artık gösterilmiyor. LibreHardwareMonitor açıkken "sınıra uzaklık" ve ekran kartı değerlerinin işlemci sıcaklığı sanılması düzeldi. Sıcaklık satırının üstüne gelince değerin nereden okunduğu yazıyor.

## 3.82.0

- **Maç kartı uzamıyor:** Çok takım seçince maç kartı aşağı doğru uzayıp gidiyordu. Artık ilk 2 maç görünüyor, gerisi kartın içinde fare tekerleğiyle aşağı kaydırılıyor; altta bir sonraki maçın başı soluk görünür, sona gelince solma kalkar.

## 3.81.8

- **Kartlar internet gelmeden de dolu açılıyor:** Etkinlikler, oyun fırsatları, hava durumu ve döviz kartları son alınan veriyi saklıyor. Masa açılınca ya da kaynak site bir süre cevap vermeyince kart boş kalmıyor, eldeki veriyle duruyor; site gelince kendiliğinden yenileniyor. (Maçlar canlı skor olduğu için eski hâliyle gösterilmiyor.)

## 3.81.6

- **Yemekhane kartı kaybolmuyor:** kykyemek.com cevap vermeyince kart tamamen gizleniyordu. Artık son alınan liste saklanıyor; site cevap vermese de, Masa yeniden açılsa da kart eldeki listeyi gösteriyor ve altında "şu an alınamıyor" yazıyor. Hiç liste yoksa kart tek satırlık uyarıya iniyor, tıklayınca site açılıyor.

## 3.81.5

- **Antivirüs uyarısı giderildi:** Bazı antivirüsler (Avast "IDP.Generic") masa-yardimci.exe'yi engelliyordu. Masaüstü simgelerini kartların altından çekmek için Explorer'ın belleğine yazılıyordu; antivirüsler bunu tehlikeli sanıyordu. Simgeler artık Windows'un kendi masaüstü arayüzüyle taşınıyor, başka programın belleğine dokunulmuyor. Yardımcının dosya bilgisine (Özellikler → Ayrıntılar) ad ve sürüm eklendi.

## 3.81.2

- **Ses kartındaki aygıt listesi okunuyor:** Kulaklık/hoparlör seçme listesi açılınca beyaz zeminde beyaz yazı kalıyordu; artık koyu zeminde açık yazı, seçili aygıt vurgulu.

## 3.81.1

- **Pano kapatılabiliyor:** Ayarlar → Kartlar → Pano'yu kapatınca (ya da Düzen modunda kartı gizleyince) Ctrl+Alt+V de kapanır, başka uygulamalara kalır. Kartın üstündeki "Temizle" bütün kâğıtları tek tıkla kaldırır.

## 3.81.0

- **Pano kartı:** Bir link, yazı ya da resim (ekran görüntüsü de olur) kopyala, Ctrl+Alt+V'ye bas: masaüstüne kâğıt gibi iğnelenir. Linke tıklayınca tarayıcıda açılır, yazıya tıklayınca panoya geri kopyalanır, resme tıklayınca büyük açılır. En çok 8 kâğıt durur; her biri bir hafta içinde yavaşça solup kendiliğinden kalkar, × ile hemen kaldırabilirsin.
- **Maskot müziğe ve odağa hemen tepki veriyor:** Şarkı başlayınca, odak turu başlayınca ya da internet gidince pozunu beklemeden değiştiriyor.
- **Düzeltme:** Haftalık/aylık özeti panoya kopyalama düğmesi yeniden çalışıyor.

## 3.80.0

- **Maskot artık masaüstünde yaşıyor:** Kartların altında, sağda duruyor ve ne yaptığına göre değişiyor: müzik çalınca kulaklık takıp ritimle sallanıyor, odaktayken düşünüyor, sınava 3 gün kala kep takıp kitap okuyor, takımın maçı oynarken top tutuyor, gol olunca ve odak turu bitince sevinçten zıplıyor, internet gidince üzülüyor, gece uyuyor. Tıkla, o ana göre bir şey söylesin; çift tıkla, sevinsin. Ayarlar → Kartlar → Maskot'tan kapatabilirsin. (Eski pixel canavar kalktı.)

## 3.79.0

- **Kurulum masanı senin cevaplarına göre kuruyor:** Yeni "Masanda neler olsun?" adımında her kartın küçük bir örneği var (hava, tarihler, piyasa, yapılacaklar, şiir, abonelikler…). İstediklerine tıklarsın, masaüstüne yalnız onlar gelir; maskot üzerine geldiğin kartın ne işe yaradığını anlatır.
- **Şehir listeden seçiliyor:** 81 il yazdıkça süzülür: "sa" yazınca Sakarya, Samsun gelir; ok tuşları ve Enter ya da tıklamayla seçersin. Ayarlar'daki şehir kutusu da böyle. İller internetsiz bulunur, hava hemen gelir.

## 3.78.1

- **Tek tuşla tamamen kaldır:** Ayarlar → Genel → "Masa'yı tamamen kaldır". İki kez tıklayınca Masa kapanır, kaldırılır ve ayarların, notların, bütün verisi de silinir; masaüstü toplandıysa simgeler geri döner, duvar kağıdı ve kilit ekranı eski hâline gelir.

## 3.78.0

- **Masa'nın maskotu geldi:** Logodaki lila kart artık kolları, bacakları ve 14 pozu olan bir karakter. İlk açılışta seni karşılıyor, el sallıyor, göz kırpıyor; öğrenci, maç ve müzik seçeneklerinde kep takıyor, top tutuyor, kulaklık takıyor; görünüm adımında palet tutuyor, sonunda sevinçten zıplıyor.
- **Kurulum penceresinde de maskot:** Masa kurulurken maskot kart yığınını taşıyor, bitince seviniyor.

## 3.77.1

- **Düzeltme:** Kısayolları sürükleyerek sıraladığında, bıraktığın anda imleç kutucuğun biraz dışındaysa yeni sıra kaydedilmiyordu; Masa yeniden açılınca eski sıra geri geliyordu. Artık her bırakışta kaydediliyor.
- **Doğrudan indirme:** Sitedeki ve GitHub sayfasındaki "İndir" düğmeleri artık sürüm sayfasına değil, doğrudan en son kurulum dosyasına gidiyor; tıklayınca iniyor.

## 3.77.0

- **Yeni kurulum ekranı:** Kurulum dosyası artık düz Windows penceresi göstermiyor. Ekranın ortasında Masa'nın kendi cam kartı açılıyor: maskot kartları diziyor, ilerleme çubuğu doluyor, bitince "Masan hazır!" deyip Masa'yı kendisi açıyor.
- **Yeni ilk açılış:** Kurulum soruları baştan tasarlandı. Masa'nın maskotu konuşma balonuyla her adımda ne yapacağını anlatıyor, seçeneklerin üzerine gelince ne işe yaradığını söylüyor, seçim yapınca seviniyor. Adımlar arasında akıcı geçişler ve üstte ilerleme şeridi var; küçük ekranlarda da sığıyor.

## 3.76.2

- **Düzeltme:** Yağmur, kar ve sahnedeki diğer hareketler ara sıra (dakika başlarında, hava değişince, kartları gizleyip açınca) birkaç saniye aşırı hızlanıp normale dönüyordu. Artık sahne hep kendi hızında oynuyor.

## 3.76.1

- **Düzeltme:** Kartları gizleyip geri açınca pixel sahne iri bloklu, bulanık görünüyordu (gizleme animasyonu sırasında sahnenin boyu küçük ölçülüp öyle kalıyordu). Artık sahne her zaman kartın gerçek boyunda çiziliyor.

## 3.76.0

- **Kendi duvar kağıdın korunur:** Masa açıkken Windows'tan kendi duvar kağıdını koyarsan Masa artık onu kendi arka planıyla ezmiyor. Değişikliği fark edip Masa arka planını kapatıyor ve haber veriyor; kartlar yerinde kalıyor. Geri açmak için Ayarlar → Masaüstü arka planı.

## 3.75.0

- **Gizle düğmesi logoya kapanır:** Kartları gizleyince (çekmece, dither, kâğıt uçak, hepsinde) geriye artık küçük pixel işaret değil, sağ üst köşede seçtiğin Masa logosu kalır. Kartlar oraya kapanır, logoya basınca oradan geri açılır.

## 3.74.0

- **26 logo daha:** Ayarlar → Logo'ya ASCII ebru, Kapadokya, Tavus tüyü, Lale ebrusu, Tavla, Terminal hayaleti, Ebru, Gece ebrusu, Rün taşı, Büyü kitabı, Gelgit ebrusu, Tost, Göksel harita, İznik çinisi, Vampir, Akik taşı, Oyun kolu, Simya camı, Ejderha pulu, Mürekkep halkaları, Uykucu, Bal kovanı, Disko, Kuzey ışıkları, Kum saati, Sonbahar eklendi. Artık altı rengin yanında 52 özel tasarım var.

## 3.73.3

- **Düzeltme:** Görev çubuğunda Masa'nın yerine Electron'un atom simgesi görünebiliyordu. Geliştirme kopyası artık Windows'a ayrı bir uygulama olarak tanıtılıyor.

## 3.73.2

- 3.73.1 ile aynı: logo değişince görev çubuğundaki yanlış simge düzeltmesi (yayın hattındaki bir test sağlamlaştırıldı).

## 3.73.1

- **Düzeltme:** Logo değişince görev çubuğunda Masa'nın simgesi yanlış görünüyordu. Kısayol simgesinin küçük boyları artık Windows'un her yerde okuduğu biçimde yazılıyor.

## 3.73.0

- **Kısayol simgesi de değişir:** Ayarlar → Logo'da seçtiğin logo artık masaüstündeki, Başlat menüsündeki ve görev çubuğuna sabitlediğin Masa kısayoluna da işlenir. Asıl logoya dönünce kısayol da eski simgesine döner. Güncellemeden sonra Masa açılınca seçtiğin logo kısayola yeniden konur.
- **Düzeltme:** İngilizce kilit saatinde "gece berrak" ve "her yer bembeyaz" Türkçe kalıyordu.

## 3.72.0

- **10 logo daha:** Ayarlar → Logo'ya Buz, Korsan, Çay, Taraftar, Astronot, Kamp, Karakalem, Lav, Pamuk şeker ve Jöle eklendi. Artık altı rengin yanında 26 özel tasarım var.

## 3.71.2

- 3.71.0 ile aynı: 16 yeni logo (yayın hattındaki klasör bulucu testi sağlamlaştırıldı).

## 3.71.1

- 3.71.0 ile aynı: 16 yeni logo (yayın hattındaki açılış testi sağlamlaştırıldı).

## 3.71.0

- **16 yeni logo:** Ayarlar → Logo'da altı rengin yanında artık özel tasarımlar da var: Pixel, Kulaklıklı, Akvaryum, Samuray, Yarım iskelet, Hilal, Keçe, Tablo, Kedili, Yılbaşı, Galata, Kaset, Çimen blok, Yağmur, Fes ve Eski bilgisayar. Seçtiğin logo tepside, görev çubuğunda, bildirimlerde ve açılış animasyonunda görünür.

## 3.70.1

- 3.70.0 ile aynı: açılış animasyonu ve gizle düğmesinin yeni tarzları (yayın hattındaki test düzeltildi).

## 3.70.0

- **Açılış animasyonu:** Masa açılınca logo ekranın ortasında zıplayarak belirir, sonra küçülüp kartların tepesine uçar; kartlar oradan sırayla yerine gelir. İstemezsen Ayarlar → Kartlar → Açılış animasyonu'ndan kapat. Windows'ta animasyonlar kapalıysa oynamaz.
- **Gizle düğmesinin tarzları yenilendi:** artık üç tarz var: **Çekmece** (kartlar düğmeye kayıp çekilir, yaylanarak çıkar), **Dither** (kartlar damalı pixel desenle olduğu yerde erir) ve **Kâğıt uçak** (her kart katlanıp düğmeye süzülür). Eski tarzlardan birini seçtiysen Çekmece'ye geçer.

## 3.69.0

- **Gizle düğmesine 6 tarz:** kartların üstündeki gizle düğmesi artık yalnız kara delik değil. Ayarlar → Kartlar → Gizle düğmesi'nden seç: **Kara delik**, **Toz** (kartlar pixel toza dönüşüp rüzgârla dağılır), **İskambil** (desteye toplanır, ters dönerek dağıtılır), **Eski televizyon** (tüplü ekran gibi kapanır), **Köpük** (baloncuk olup süzülür, dönüşte patlar) ve **Domino** (sırayla devrilir, tek tek dikilir). Her tarzın düğme simgesi ve masaüstünde kalan pixel işareti kendine özel.
- **Düzeltme:** Özet sayfası erken açılınca Kaydet ve Kopyala hiçbir şey yapmıyordu.

## 3.68.0

- **Küçük ekranlar:** 1366×768 ya da 1024×720 gibi küçük ekranlarda ayar penceresi dar açılınca sol menü yalnız simgelere iner (üstüne gelince adı görünür), iki sütunlu bölümler alt alta dizilir; kapat düğmesi, ruh hâli düğmeleri, açıklamalar ve görünüm kodu kutusu artık taşmıyor.
- **Düzen modu:** bütün yan kartlar açıkken küçük ekranda Yemekhane kartı ekranın altına düşüyordu.
- **Görünüm bağlantısı:** Masa arka plandayken açılan bağlantının kodu bazen kutuya yazılmıyordu.
- **Güncellemeler GitHub'dan:** her sürüm GitHub'da yayınlanıyor (kurulum dosyası + güncelleme bilgisi); kurulu Masa'lar yeni sürümü buradan bulur, indirir ve bildirim gösterir.

## 3.67.0

- **Güncelleme bildirimi:** yeni sürüm çıkınca Masa arkada indirir ve "Masa güncellemesi hazır" bildirimi gösterir; bildirime tıklayınca hemen kurulur ve Masa yeniden açılır, tıklanmazsa Masa bir dahaki açılışta kendiliğinden kurar. Eski sürüm kurulumda yerinde kaldırılır (tek Masa kalır), indirilen eski kurulum dosyaları yeni sürüm açılınca silinir.
- **Güvenlik:** Masa'nın ana sürecine yalnız kendi sayfalarından gelen istekler ulaşır; hiçbir pencere yeni pencere açamaz, dış adrese gidemez; kamera, mikrofon, konum ve bildirim izni istekleri reddedilir; masa:// bağlantısındaki metin komut satırı bayrağı olarak okunamaz. Bunları her sürümde denetleyen bir güvenlik testi eklendi (406 bozuk ve kötü niyetli girdi, yabancı sayfadan istek, yol atlatma, satır içi betik).
- **Düzeltme:** Özet'te kart çizilmeden Kaydet ya da Kopyala'ya basınca hiçbir şey olmuyordu.

## 3.66.0

- **Klasör aç her şeyi bulur:** artık yalnız Masaüstü, Belgeler ve İndirilenler değil; kullanıcı klasörünün tamamı, bilgisayardaki diğer diskler, C:\ kökündeki klasörler ve Program Files'taki uygulama klasörleri aranır. Dosyaların her türü bulunur ("package json", "notlar md", "kurulum exe"). Liste klasör aç açılınca arkada kurulur (bu bilgisayarda ~1 sn), 20 dakika kullanılmazsa bellekten bırakılır; Windows ve sistem klasörlerine girilmez.
- **Masaüstünde kısayol:** kurulum masaüstüne yeni logolu Masa kısayolunu koyar; Başlat menüsü ve masaüstü simgesi kurulumdan hemen sonra yeni logoyu gösterir.
- **Ses kartı düzeldi:** müzik göstergesi açıkken Ses kartı ara ara boş kalıyordu (yardımcıda aynı Windows ses nesnesi iki adla tanımlıydı, ikinci kullanım hata veriyordu).
- **Kartlar taşmıyor:** şarkı sözü belirince ya da ses kartına uygulama eklenince kartlar ekranın altından taşabiliyordu; taşma görülünce kartlar hemen yeniden sığdırılıyor.
- **Sarkan saat:** açılırken bir an yanlış "25:00" görünüyordu.
- **Kilit ekranı resmi:** bilgisayar uykuya girerken yarıda kesilip hata yazıyordu; uykudayken denenmiyor, uyanınca yeniden deneniyor.
- **Daha az hata kaydı:** kart penceresi tutamacı dosyası o an kilitliyse kısa süre sonra yeniden yazılıyor.

## 3.65.0

- **Yeni logo:** Masa'nın yeni yüzü: üst üste iki cam kart ve gülümseyen bir yüz. Uygulama simgesi, kurulum dosyası ve Başlat menüsü bu logoyu kullanır.
- **Logo seçimi:** Ayarlar → Logo'da altı renkten birini seç: Masa, Turkuaz, Lavanta camı, Gün batımı, Mat adaçayı, Gece mavisi. Seçtiğin logo tepside, görev çubuğunda, Masa'nın pencerelerinde ve bildirimlerde hemen değişir; ayar penceresinin sol üstünde de görünür.
- **Düzeltme:** bütün kartlar açıkken kalın kenarlı Gölgeli blok tarzında Ses kartı küçük ekranlarda alttan taşıyordu.

## 3.64.0

- **Claude Code odada:** Claude Code çalışırken pixel odadaki masada küçük bir dizüstü belirir: ekranında kod akar, Claude sana soru sorunca ya da onay bekleyince turuncu "?" yanıp söner, iş bitince ekran yeşil yanar ve tik çıkar (3 dakika kalır).
- **Yenilikler:** Masa güncellenince ayar penceresi bir kez açılır ve yeni sürümde neler değiştiğini senin pixel sahnenle birlikte gösterir. "Harika" deyince bir daha çıkmaz.
- **Görünümünü paylaş:** Ayarlar → Görünüm → "Bağlantı" düğmesi paylaşma bağlantısını kopyalar. Arkadaşın tıklayınca Masa açılır, görünümü önizler; Uygula'ya basınca duvar kağıdın, sahnen, kart tarzın ve saatlerin onun masaüstüne geçer. Kod kutusuna bağlantı da yapıştırılabilir.
- **İkinci ekran:** iki ekranın varsa Ayarlar → Kartlar → Pixel oda → İkinci ekran: öbür ekranın sağ altına pixel sahnen ve büyük bir saat gelir (tarih, hava, sıradaki geri sayım). Uygulamaların arkasında kalır, tıklamayı engellemez.
- **English:** Ayarlar → Genel → Dil. Kartlar, ayarlar, ilk açılış, bildirimler ve tepsi menüsü İngilizce olur; Windows dili Türkçe değilse yeni kurulum kendiliğinden İngilizce başlar.
- **Güvenli açılış:** Masa açılırken üst üste iki kez kapanırsa bir sonraki açılışta kart yerleşimini ve görünümü varsayılana alır, bildirimle haber verir. Tarihlerin, işlerin, notların ve ekran süren kalır; eski ayarlar veri-guvenli.json'da saklanır.
- **Klavye ve ekran okuyucu:** ayarlarda Ctrl+1…9 menüdeki bölümlere geçer, Ctrl+F aramaya gider; masaüstü kartlarında odaktaki düğme belirgin halkayla görünür; adı olmayan düğme ve kutular ekran okuyucu için adlandırıldı.
- **Daha küçük kurulum dosyası:** yalnız Türkçe ve İngilizce dil dosyaları gelir, sıkıştırma en yüksek.
- **Düzeltmeler:** Düzen modunda köşedeki ⤢ × düğmeleri artık kart başlığındaki yazının (kısayol, işlemci %) üstüne binmiyor. Ses kartına çalan bir uygulama eklenince kartlar yeniden sığdırılıyor (Ses kartı ekranın altına taşıyordu).

## 3.63.0

- **Yeni ilk açılış:** karşılamada canlı pixel sahne, sonra yalnız üç kısa soru: şehrin; öğrenci misin, maç takip eder misin, müzik dinler misin (büyük seçim kartları); dört hazır görünümden biri (Şehir odası, Kamp gecesi, Akvaryum, Sade), tıklayınca masaüstüne hemen uygulanır. Sonunda "Masan hazır" ekranı ve üç kısayol. Sekiz onay kutulu adım kalktı: kilit saati, kilit ekranı resmi ve masaüstünü toplama sorulmadan açılmaz, Ayarlar'dan açılır.
- **Sade başlangıç:** yeni kullanıcının masaüstünde az kart var (pixel kart, müzik, tarihler, ekran süresi, hava, yapılacaklar, klasör aç; seçtiyse dersler ve maçlar). Diğerleri Düzen modundaki raftan ya da Ayarlar → Kartlar'dan tek tıkla eklenir. Var olan kurulumlar değişmez.
- **Ses kartı:** çalan her uygulamanın kendi ses kaydırıcısı (Spotify'ı kıs, Discord'u aç), simgesine tıklayınca susar; ana ses, ve birden çok çıkış varsa hoparlör / kulaklık seçimi. Ayarlar → Kartlar → Ses.
- **Abonelikler:** Masam → Abonelikler'den Spotify, Netflix, YouTube Premium, Claude, ChatGPT… (hazır seçimlerle tek tık) ya da istediğini ekle; kartta sıradaki ödemeler, 2 gün kala turuncu, başlıkta aylık toplam (dolar ve euro fiyatlar kurla TL'ye çevrilir). Yenilenmeden bir gün önce bildirim gelir.
- **Pencere yerleştirici:** Ctrl+Alt+Y (ya da tepsi menüsü) öndeki pencereyi yarıya, üçte bire, üçte ikiye, çeyreğe, tam ekrana ya da ortaya koyar (1–9 tuşlarıyla da); "Birlikte diz" öndeki 2–4 pencereyi yan yana, büyük + 2, üç sütun ya da dörtlü dizer. Pencereler arasında ince boşluk, görev çubuğu hariç alan.

## 3.62.0

- **Claude Code ne yapıyor:** Claude kartının üstünde küçük bir pixel robot Claude Code'un o an ne yaptığını gösterir: hangi projede çalıştığı, o anki iş (komutun kısa açıklaması, düzenlediği dosyanın adı, webde arama…), ne kadardır sürdüğü. Sana soru sorunca ya da planını onaylamanı bekleyince robotun anteni turuncu yanar, kartın kenarı nabız atar; iş bitince gülümser, ne kadar sürdüğünü ve kaç araç kullandığını yazar. Aynı anda birden çok oturum varsa altında tek satır olarak görünür. Kurulum gerekmez: Claude Code'un kendi oturum kayıtlarından okunur, mesaj metni gösterilmez, hiçbir yere gönderilmez.
- **Bildirim:** Claude sana soru sorunca ya da 1 dakikadan uzun süren bir iş bitince bildirim gelir; terminal ya da editör öndeyse gelmez (Ayarlar → Kartlar → Claude Code ne yapıyor).
- **Onay isteyince haber ver (isteğe bağlı):** açınca Claude Code'un ayarına küçük bir kanca eklenir; Claude bir komut için izin istediğinde kart "onayını bekliyor" der ve bildirim gelir. Kapatınca kanca silinir, diğer Claude Code ayarlarına dokunulmaz.

## 3.61.0

- **Masa arkada da çalışıyor:** kartlar başka pencerelerin altında kalınca ya da bilgisayar boştayken artık hiçbir şey durmuyor; sahne, müzik göstergesi ve sözler hep akıyor. Yalnız ekran kilitliyken ve uykudayken durur, açınca kaldığı yerden sürer.
- **Oyunlar ve tıklamalar geri geldi:** pixel sahne dokunmadığın sürece GIF gibi döngüde (az işlemci), fareyle üstüne geldiğin an canlanır: kedi, gezgin ve oyunlar eskisi gibi tıklanır ve klavyeyle oynanır. Bıraktıktan 20 saniye sonra döngüye döner; kalite ve efektler aynı. Ayarlar → Kartlar → Pixel oda → Hareket: "Hep canlı" seçilirse hiç döngüye girmez.

## 3.60.0

- **Pixel sahne GIF gibi döner:** sahne artık her kare yeniden hesaplanmıyor; birkaç saniyelik bir kayıt alınıp döngüde oynatılıyor (sonu başına yumuşakça bağlanır, dikiş görünmez). Saat, hava, odak, müzik, özel gün süsü ya da ayar değişince (en sık dakikada bir) arka planda yeniden kaydedilir, bu sırada eski döngü oynamaya devam eder. Sahne bu modda tıklanmaz, oyunlar fare ve tuşla oynanmaz. Ölçüm (aynı bilgisayar, masaüstü görünürken): tek çekirdeğin %10,9'u → %5–7. Eskisi gibi canlı ve tıklanabilir sahne için Ayarlar → Kartlar → Pixel oda → Hareket: Canlı.

## 3.59.0

- **Bilgisayarı neredeyse hiç yormuyor:** kartlar görünmüyorsa (tam ekran oyun, büyütülmüş bir pencere kartları örtüyor, ekran kilitli, uyku, 10 dakikadır kimse bilgisayarın başında değil) pixel sahne, ses göstergesi, şarkı sözü, şiir rulosu ve fare takibi tamamen durur; masaüstüne dönünce hemen kaldığı yerden sürer. Yalnız başka uygulamaya geçmek kartları durdurmaz: yan yana kullanırken görünen kartlar çalışır. Ölçüm (aynı bilgisayar, kartlar örtülü): işlemci kullanımı tek çekirdeğin %34'ünden %0,4'üne indi.
- **Masaüstü görünürken de hafif:** bir ölçüm ya da müzik bilgisi değişince yalnız o kart yenilenir, bütün kartlar baştan yerleştirilmez; saat dakika başında, odak sayacı yalnız tur sürerken, şarkı sözleri bir sonraki satırın zamanında güncellenir. Pixel sahne her karede ekranı ölçmez. Aynı ölçüm masaüstü görünürken: %34 → %10.
- **Hafif mod pildeyken kendiliğinden açılır;** açıkken pixel sahne durgun kalır (saniyede bir kare), üstüne gelince ya da tıklayınca birkaç saniye tam hızda canlanır (%5).
- **Arka plan işleri seyreldi:** internet denetimi artık her 10 saniyede ping.exe açmıyor (yardımcının içinden tek ICMP); ekran kartı sıcaklığı (nvidia-smi) yalnız sistem kartı görünürken ya da bilgisayar yükteyken 30 saniyede bir, pilde hiç sorulmuyor (uyuyan harici ekran kartı uyanmasın). Süreç listesi yalnız sistem kartı görünürken taranıyor; müzik yardımcısı müzik çalmıyorken saniyede 20 yerine 4 kez uyanıyor; masaüstü simgeleri 2 yerine 10 saniyede bir denetleniyor. Veri dosyası yalnız değişince yazılıyor, klasör listesi arkada 10 dakikada bir değil, arama yapınca tazeleniyor.

## 3.58.0

- **Yemekhane (KYK):** yurtta kalanlar için kykyemek.com'dan bugünün ve yarının kahvaltısı ve akşam yemeği, kalorisiyle; sol sütunda. Ayarlar → Kartlar → Yemekhane (KYK)'dan yurdunun şehrini seç (Kapalı = kart yok). Sıradaki öğün vurgulu, sabah 11'den sonra kahvaltı soluklaşır, saat 22'den sonra kart yarını gösterir; Bugün/Yarın düğmesiyle değişir. Liste 3 saatte bir ve gün değişince yenilenir.

## 3.57.1

- **Canavar şimdilik kaldırıldı:** kartların altındaki pixel arkadaş artık görünmüyor, Ayarlar → Kartlar'daki seçimi de gizlendi. Kartlar yine eski boyutlarında, canavara yer ayrılmıyor.

## 3.57.0

- **Canavar:** kartların altında küçük bir pixel arkadaş yaşıyor: bebek ejderha ya da fener hayaleti (Ayarlar → Kartlar → Canavar, istersen "Yok"). Nefes alıp göz kırpar, açılışta ve tıklayınca el sallar (el sallarken yine tıklarsan sevinir), bir odak turu bitince zıplar, gece yarısından sabah 7'ye kadar uyur. Kareler kare kare çizilmiş animasyonlar. Ona yer açılsın diye kartlar gerekirse biraz küçülür; kartlar çekilince o da çekilir.

## 3.56.0

- **Daha az bellek:** arka plandaki PowerShell yardımcısı (~100 MB) yerine küçük bir yardımcı (masa-yardimci.exe, ~20 MB); müzik, ekran süresi, sıcaklık ve duvar kağıdı aynen çalışır. Exe açılamazsa (antivirüs vb.) Masa eski PowerShell yardımcısına kendiliğinden geçer. Duvar kağıdını çizen gizli pencere artık yalnız çizerken açık (çeyrek saatte bir en çok), aradaki zamanda bellek boşalır. Gizli ayar penceresi 5 yerine 2 dakikada kapanır.
- **Hafif mod:** Ayarlar → Genel → Hafif mod (Otomatik / Açık / Kapalı). Açıkken pixel sahne, şarkı sözü ve şiir rulosu yarı hızda çizilir, fare takibi ve müzik seviyesi seyrekleşir, gizli pencereler 20 saniyede kapanır. Otomatikte 4 GB ve altı bellekli ya da 2 çekirdekli bilgisayarda kendiliğinden açılır.
- **Özel gün süsleri:** yılbaşında renkli ampuller, Ramazan'da fenerler ve hilal, bayramlarda ve milli bayramlarda bayrak şeridi, doğum gününde konfeti, 14 Şubat'ta kalpler; pixel kartın göğünden sarkar, saat ve oyun skorları örtülmez. Ayarlar → Kartlar'dan kapatılır.
- **Seri ve odak ödülleri:** Ayarlar → Odak'ta son 14 günün pixel zinciri ve seri sayısı (bugün tur yoksa zincir gün bitene kadar kopmaz). Bitirilen turlar sahnelerde birikir: her 5 turda akvaryuma balık ve teraryuma bitki, her 10 turda koi havuzuna koi.
- **Yılın pikselleri:** Ayarlar → Özet'te yılın her günü bir kare; "Bugün nasıldı?" diye beş ruh hâlinden birini seçersin, seçilmeyen günler odak ve ekran süresine göre boyanır. Bu yılın özet kartında da var.
- **Etkinliğe yıldız:** etkinlik satırının sağındaki yıldızla işaretlediğin etkinlik kartta hep başta durur.
- **Hata kaydı:** pixel sahnede bir karede hata olursa günlüğe artık sahnenin adı ve hatanın asıl yeri yazılır.

## 3.55.3

- **Etkinlikler ve ders programı da açılıp kapanıyor:** oyun fırsatları gibi başlığa tıklayınca liste kapanır, yalnız başlık ve özet ("bu hafta 3", "40 dk kaldı") kalır; yine tıklayınca açılır. İki kart açık başlar; üç kartın son durumu da hatırlanır.

## 3.55.2

- **Açılışta internet yoksa kartlar boş kalmıyor:** oyun fırsatları, etkinlikler ve hava durumu alınamayınca 30 saniyeden başlayıp en çok 15 dakikaya kadar artan aralıklarla yeniden deneniyor (eskiden fırsatlar 3 saat, etkinlikler ve hava yarım saat bekliyordu). İnternet geri gelince ve uykudan dönünce bunlar da hemen yenileniyor.

## 3.55.1

- **Etkinlik takvimi okunur oldu:** 14 gün tek satırda dar sütunda birbirine giriyordu; artık iki haftalık 7 sütunlu takvim, son başvuru günleri kırmızı.

## 3.55.0

- **Etkinlikler kartı:** etkinliktürkiye.com'dan etkinlikler (yarım saatte bir yenilenir). Üstte iki haftalık takvim: etkinlik başlayan günlerde kategori renginde nokta, son başvuru günleri kırmızı; bir güne tıklayınca liste o güne süzülür. Altta yaklaşanlar: tarih, şehir ya da online, kategori, ücretli mi, son başvuruya 7 günden az kaldıysa uyarı. Satıra tıklayınca etkinliğin sitedeki sayfası açılır. Yan sütunda, oyun fırsatlarının altında; Ayarlar → Kartlar'dan kapatılır, Düzen modunda taşınır.

## 3.54.3

- **İkinci seferde yıldız çıkmıyordu, düzeldi:** kara delik ikinci kez kullanılınca kartlar içeri giriyor ama yıldız görünmüyordu (önceki çıkışta küçülüp sıfır boyutta kalıyordu). Artık her seferinde yıldız çıkar.

## 3.54.2

- **Kara delik görünmüyordu, düzeldi:** masaüstündeki pencerede kara delik hiç çizilmiyor, kartlar boşluğa dönerek gidiyordu. Artık kartlar görünen kara deliğe girer, yerinde yıldız kalır.
- **Güvenlik ağı:** kartlar kara delikteyken ayarlar açılırsa (tepsi simgesi ya da Ctrl+Alt+M) kartlar kendiliğinden geri gelir.

## 3.54.1

- **Kara delik pixel oldu:** kara delik pixel tuvalde çizilir (siyah çekirdek, foton halkası, üstüne bükülen ışık, dönen sıcak disk, içine düşen kıvılcımlar); yıldız 11×11 pixel sprite, kare kare parıldar; geri çıkarken saçılan bloklar keskin pixel kareler. Pikseller ekran ölçeğinde tam piksele oturur.

## 3.54.0

- **Kara delik:** pixel kartta ayar düğmesinin yanında yeni düğme. Basınca kartlar sarmal çizerek dönen bir kara deliğe çekilir, masaüstünde küçük, parıldayan bir yıldız kalır (masaüstünün geri kalanı tıklanabilir). Yıldıza basınca içinden saçılan bloklar kartların yerine uçar, kartlar sırayla geri kurulur.

## 3.53.0

- **Kediler azaldı:** kedi yalnız oda, tren ve kütüphanede. Diğer sahnelerde yerine sahneye uygun bir şey var: kampta gitar ve kupa, koi bahçesinde taş fener, uzayda bakım robotu, iskelede balıkçı, bahçede horoz, panoramada babada martı, kervanda küpler, denizaltıda kupa. Gezgin kedi de yalnız tren ve kütüphanede yürür.
- **Tıklamalar sahneye özel:** kalp yalnız kediye tıklayınca çıkar. Trende pencereye tıkla: karşıdan tren geçer; koide karaya tıkla: rüzgâr eser; uzayda robot takla atar; kampta ateş kıvılcım ve duman çıkarır; panoramada martı havalanır; odada pikaba tıkla: nota.

## 3.52.0

- **Kamp ateşi daha detaylı:** piksel boyu aynı; dal katlı ve gölgeli çamlar, iki sıra orman, dağlarda ışık ve gölge, çimen tutamları, patika, yan yüzü görünen çadır, iri taşlı ateş halkası, odun yığını, baltalı kütük, sırt çantası, gece yanan fener.

## 3.51.3

- **Üç haneli gün sayısı:** tarih halkasında 100 ve üstü sayılar halkaya sığacak kadar küçülür; pixel odadaki takvim 99'da takılmaz, 999'a kadar yazar.

## 3.51.2

- **Maçların günü yazıyor:** maç kartında her maçın saatinin altında günü var (Bugün, Yarın, gün adı ya da 21 Kasım).

## 3.51.1

- **Düşen yapraklar kaldırıldı:** sonbaharda bütün pixel sahnelere yağan yapraklar ve koi bahçesinin yaz/sonbahar yaprakları artık yok.

## 3.51.0

- **Pixel kartı kendine göre ayarla** (Ayarlar → Kartlar → Pixel oda):
  - **Genişlik:** Kart sütunu, Yan sütun kadar (önceki geniş kart), Ekranın yarısı ya da Tam genişlik. Klasör aç, maçlar ve yan sütunun diğer kartları pixel kartın altına iner. Oda geniş kartta panoramik pencereyle açılır.
  - **Yükseklik:** Küçük/Orta/Büyük yerine kaydırıcı. Pikseller aynı irilikte kalır, sahne yukarı doğru büyür; sürüklerken kart masaüstünde canlı uzar.
  - **Çerçeve:** Cam kart, Çerçevesiz, ya da sahnenin çevresine çizilen pixel çerçeve: Ahşap (köşelerde pirinç çivi), Taş, Altın (köşelerde yakut).
  - **Gezgin:** ara sıra kartın bir ucundan öbürüne bir kedi ya da deveyle yolcu yürür, yolda durup oturabilir; tıklayınca durur, kalp çıkarır. Zemini kartın dibinde olan sahnelerde çıkar; kapatılabilir.
- **İki panorama sahnesi** (geniş kart için tasarlandı, Görünüm → Pixel sahne):
  - **İstanbul panoraması:** cami, Galata, Yeni Cami, Beyazıt kulesi ve köprü kart genişledikçe siluete katılır; Boğaz'da vapurlar, martılar, Kız Kulesi, rıhtımda balıkçılar ve kedi. Gece camiler ve Galata ışıklanır, köprünün ışıkları renk değiştirir, Beyazıt kulesinin tepesi havaya göre yanar. Tıklayınca vapur düdük çalar.
  - **Kervan yolu:** kum tepeleri, Selçuklu kervansarayı, hurmalı vaha. Gündüz develerin kervanı geçer; gece kervansarayın önünde develer çöker, ateş ve meşaleler yanar, gök yıldızla dolar. Tıklayınca deve çanı çalar.

## 3.50.0

- **Geniş pixel kart:** pixel kart sola, yan sütunun (klasör aç, maçlar, oyun fırsatları, dersler) üstüne uzanır; yan sütun kartın altından başlar. Piksel boyu aynı kalır, sahneler yana doğru genişler. Ayarlar → Kartlar → Pixel oda → Geniş pixel kart (varsayılan açık). Pixel kart ana sütunun en üstünde tam boy değilse ya da Düzen modundayken eski yerleşim kullanılır.

## 3.49.0

- **Yeni sahneler iri pikselde:** 10 yeni sahne de oda ve eski sahneler gibi iri, belirgin piksellerle çiziliyor.
- **Daha özenli çizimler:** Dağ tırmanışında sırtı, ışık ve gölge yanı, tırtıklı kar başlığı olan yeni dağ ve karlı doruklu arka sıradağlar; Gece balkonunda ampullü saçak, ince ferforje korkuluk, iri sardunyalar ve ayın denizdeki yansıması; Gece pazarında daha geniş evler, sığan tabelalar ve çatıların üstünde görünen cami; Şehir inşasında gece pencereleri; Kütüphanede sade kitap sırtları ve daha güçlü mum ışığı.

## 3.48.1

- **Keskin kenarlar kaldırıldı:** oda ve eski pixel sahneler yine eskisi gibi, saf pixel görünümde.

## 3.48.0

- **10 yeni pixel sahne, yüksek çözünürlükte.** Görünüm → Pixel sahne. Bu sahneler kartı iki kat sık pixel ızgarasıyla çizer, ayrıntılar daha net:
  - **Gece pazarı:** cumbalı evler, uzakta cami, Arnavut kaldırımı; dükkânlar gerçek saatte açılıp kepenk indirir, sabah simitçi, akşam kestaneci; fenerler ve ampul zinciri, yağmurda ıslak taşlarda yansımalar, şemsiyeli insanlar; maç günü takım renklerinde bayraklar.
  - **Şehir inşası:** her odak turu şehre bir bina ekler; sıradaki bina vinçli şantiyede, tur sürerken yükselir, bitince havai fişek.
  - **Bahçe:** ahır, korkuluk ve kargalar; domates, mısır, ayçiçeği ve kabak odak turlarınla büyür, mevsimle değişir. Tıklayınca sularsın.
  - **Dağ tırmanışı:** dağcı Claude limitinin yüzdesiyle (bağlı değilse ekran sürenle) tırmanır, zirvede bayrak diker.
  - **Zindan keşfi:** kâşif yaratıklarla dövüşür, sandık açar, tuzaktan atlar; bugün her odak turu bir kat aşağı.
  - **Kale savunması:** okçular ve top dalga dalga gelen yaratıkları durdurur; okçu sayısı odağınla artar, tıklayınca yıldırım.
  - **Ejderha yuvası:** altın yığınında uyuyan ejderha, sinsi hırsızlar ve ateş püskürtme; yığın odağınla büyür.
  - **Kütüphane:** mum, kendiliğinden dönen sayfalar, pencerede gerçek hava; ders saatinde açık kitapta dersin adı.
  - **Gece balkonu:** karşı yakanın ışıkları, köprü, vapur, uçaklar, çamaşırlar ve ince belli çay.
  - **Denizaltı:** balık sürüleri, denizanası, fener balığı, batık gemi, ara sıra balina; sonar ve derinlik göstergesi.
- **Keskin kenarlar:** eski sahnelerde ve odada çapraz kenarlar Scale2x/Scale3x ile yumuşar (bulanıklaşmaz). Ayarlar → Kartlar → Pixel oda, varsayılan açık.

## 3.47.0

- **Yeni pixel sahne: Boss savaşı.** Görünüm → Pixel sahne → Boss savaşı. Zindanda, meşaleler ve sancaklar arasında senin dövüşçün haftanın bossuyla dövüşür: alevler içinde süzülen Ateş Kafatası ya da dev bakan göz Gözcü (haftadan haftaya değişir). Boss'un can çubuğu son 7 günün odak turlarınla erir; 10 tura ulaşınca sıradaki darbende boss patlar, "BOSS YENILDI!". Boss da büyüleriyle (ateş topu, meteor, yıldırım, buz mızrağı) sana saldırır; dövüşçün yere düşmez.
- **Kılıç kılıca:** arenada iki silahlı dövüşçü bazen aynı anda saldırır; kılıçlar çarpışır, kıvılcım saçılır, ikisi de geri savrulur.
- **Akvaryum:** hava taşından ışık huzmeli, parlak kabarcık sütunu. **Teraryum:** gece pirinç şamdanda gerçek bir mum alevi.

## 3.46.0

- **İki yeni arena:** Kapadokya (peri bacaları, tüf yayla, gökte süzülen balonlar) ve Galata (gece Boğaz: karşı kıyının ışıkları ve sudaki yansımaları, kule, kubbe ve minareler, karşıdan karşıya geçen vapur, gündüz martılar, tahta iskele). Arena her eşleşmede sırayla değişir; Ayarlar → Kartlar → Pixel oda → Arena'dan birini sabitleyebilirsin.
- **İki yeni dövüşçü:** Boz (kurt postlu, pençeli; pençe, yer sarsıntısı, yıldırım) ve Seher (beyaz-turkuaz cüppeli, tırpanlı; tırpan, buz mızrağı, nur). Seçilebilir dövüşçü sayısı 6.
- **Bütün pixel sahnelere pixelfx hava katmanı:** gerçek havaya göre yağmur, kar, açık gecede kayan yıldız, bahar ve yaz gecesi ateş böcekleri, sonbaharda düşen yapraklar, baharda sakura yaprakları. Açık sahnelerde (kamp, koi, iskele, arena) her yerde; tren ve uzay istasyonunda gökte kayan yıldız; karınca yuvasında gökte yağış; odada pencerenin içinde.
- **Oyunlarda ve sahnelerde pixelfx efektleri:** tuğla ve göktaşı kırılınca kıvılcım, balık/altın toplayınca ışıltı, balık tutunca su sıçraması; koi göletine tıklayınca halka, iskelede olta çekilince su sıçraması.

## 3.45.0

- **Dövüş arenası senin gününe bağlandı.**
  - **Senin dövüşçün** hep solda: Ayarlar → Kartlar → Pixel oda → "Dövüş arenasında senin dövüşçün" (Alp, Kuzgun, Kor, Ayaz).
  - **Seviye:** bütün odak turların dövüşçüne seviye kazandırır (SV1–SV9, adının yanında). Her seviye bir hamle açar ve vuruşu biraz güçlendirir; 4. seviyeden sonra ara sıra kendiliğinden süper hamle yapar, 6. seviyede altın kuşak takar. Seviye atlayınca "SEVIYE 3!" yazısıyla sevinir.
  - **Odak turu bitince** sıradaki hamle "ODAK TAMAM!" diye gelir ve rakibini tek darbede yere serer.
  - **Claude limiti dolunca** (5 saatlik kullanım %90'ı geçince) sıradaki turda boss gelir: KOTA, büyük kılıçlı, daha dayanıklı. Limit yenilenince gider.
  - **Maç günü** dövüşçün takımının renklerini giyer, kemerlerdeki seyirciler takım bayrağı sallar.
- **Kamp ateşi yenilendi:** ısı ızgarası yerine dilli alev, kopan alevcikler, uçuşan közler, yere ve çevreye vuran ışık.

## 3.44.0

- **Yeni pixel sahne: Dövüş arenası.** Görünüm → Pixel sahne → Dövüş arenası. Kervansaray avlusunda, kilimin üstünde iki pixel dövüşçü kendi kendine dövüşür: Alp (yumruk), Kuzgun (kılıç), Kor (çekiç, ateş) ve Ayaz (mızrak, buz). Her hamlede hazırlanma, vuruş anında donma ve sarsıntı, kıvılcım, toz ve büyü efektleri; geri savrulma, blok, nakavt ve zafer pozu. Üstte can çubukları ve ortada gerçek saat; gök saate ve havaya göre değişir, kemerlerde fenerler yanar, seyirciler vuruşta zıplar. Karta tıklarsan sıradaki hamle süper hamle olur (meteor, yıldırım, nur). Dövüşçüler Masa'ya özgüdür. Karakter iskeleti ve efektler pixelfx (MIT) ile.
- **Ambiyans kartı ve müzik görselleştiricisi kaldırıldı.** Kayıtlı ayarları da silinir; müzik kartı eski hâline döner.

## 3.43.0

- **Masa özeti:** yeni **Özet** bölümü haftanı, ayını ya da yılını tek bir kartta gösterir: ekran süresi ve günlük ortalaman, odak turların ve en uzun serin, en çok kullandığın 5 uygulama, en çok dinlediğin 5 şarkı ve sanatçın, en yoğun günün, bir de dönemin unvanı ("Odak ustası", "Müzik kurdu"…). Arka planı seçtiğin duvar kağıdı. **Kopyala** ile WhatsApp'a ya da hikâyene yapıştır, **Kaydet** ile PNG olarak sakla. Yeni hafta ve yeni ay başlayınca bildirim gelir, tıklayınca o özet açılır. Şarkı geçmişi bu sürümle tutulmaya başlar; ekran süresi ve odak artık 90 gün yerine 400 gün saklanır.
- **Kendi fotoğrafından pixel duvar kağıdı:** Görünüm → Kendi fotoğrafın → Fotoğraf seç. Fotoğraf bloklara bölünüp pixel resme çevrilir: pixel boyu (ince / orta / iri), renkler (fotoğrafın renkleri, seçili renk teması, pastel, Game Boy, sepya, gece), renk sayısı, desenli geçiş, saate göre ışık (akşam ılık, gece karanlık). Yağmur, kar ve yıldızlar fotoğrafın üstüne de düşer. İstersen fotoğrafın pixel odanın duvarında **poster** olarak asılır.
- **Müzik görselleştirici:** müzik kartının altında bilgisayardan çıkan sesin gerçek frekansları: Çubuklar, Ayna, Dalga ya da Pixel (Görünüm → Müzik görselleştirici; kapatılabilir). Yalnız müzik çalarken açık.
- **Ambiyans mikseri:** yeni kart. Yağmur, gök gürültüsü, şömine, rüzgâr, dalgalar, kuşlar, dere, kahverengi gürültü; istediğini karıştır. Kartta tıkla aç/kapa, tekerlekle sesini ayarla; Ayarlar → Kartlar'da her ses için kaydırıcı, genel ses, **müzik çalarken kıs**, **odak turunda kendiliğinden çal**. Sesler kodla üretilir: dosya indirmez, internet gerekmez.
- **Hata raporu:** Ayarlar → Genel → "Bir sorun mu var?": ne olduğunu yaz, **Raporu hazırla**. Sürüm, Windows, ekranlar, ayarlar, Masa'nın durumu ve günlüğün son satırları (istersen kartların ekran görüntüsüyle) İndirilenler'de tek bir .zip olur; dosyayı sen gönderirsin. Yollardaki kullanıcı adı silinir, hiçbir şey kendiliğinden gönderilmez.

## 3.42.0

Kullanıcı geri bildirimleriyle gelen düzeltmeler.

- **Kısayollar gerçek simgeleriyle:** Fortnite gibi Epic/Steam oyunları (`.url`) artık tarayıcı simgesiyle değil oyunun kendi simgesiyle, başlatıcı ve uygulama kısayolları "exe" simgesiyle değil kendi logolarıyla görünür. Simgeler Gezgin'in gösterdiğiyle aynı ve daha keskin.
- **Chrome'dan oluşturulan site kısayolu** artık yalnız tarayıcıyı değil o siteyi açar: dosya seçme penceresi kısayolu hedef exe'ye çevirmiyor, kısayolun kendisi saklanıyor. (Eskiden eklediğin site kısayolunu bir kez kaldırıp yeniden ekle.)
- **Kısayolları sürükleyerek sırala:** iPhone ana ekranı gibi; tutup sürükle, diğerleri yumuşakça kayar. **Masaüstünden karta sürükle bırak** ile de eklenir. Sınır **8'den 24'e** çıktı.
- **Klasör aç** artık Başlat menüsündeki uygulama ve oyunları da bulur ("valorant" yaz, oyun açılır).
- **Masa hep en altta:** karta tıklayınca Masa öne çıkıp diğer pencerelerin üstünde kalabiliyordu; artık hemen masaüstüne geri iner. Ayar penceresi de "her zaman üstte" değil, başka uygulamaya geçince arkada kalır ve görev çubuğunda görünür.
- **Ayarlar penceresi taşınabilir:** üst şeridinden tutup sürükle.
- **Ayarlarda arama:** sağ üstteki kutu (Ctrl+F); Türkçe harfsiz de bulur ("sicaklik"). Sonuca tıklayınca o bölüm açılır, ayar vurgulanır.
- **Kartlardaki ipuçları tıklanabilir:** "İlk işini eklemek için tıkla", "İlk tarihini eklemek için tıkla", Claude kartı: tıklayınca ayarlar doğrudan ilgili yerde, yazı kutusu hazır açılır.
- **Masaüstü simgeleri Masa'nın altında kalmaz:** kartların altına düşen simge (ör. Geri Dönüşüm Kutusu) en yakın boş yere kayar. Ayarlar → Genel → Masaüstü'nden kapatılabilir. Windows'ta "Simgeleri otomatik düzenle" açıksa dokunulmaz.
- **Masaüstü klasör simgesi değişiyor:** çöp kutusu değişip klasör değişmiyordu; artık Windows'un klasör ayarıyla uygulanıyor ve Gezgin hemen yeniliyor. Ayarlardaki klasör adı kutusuna kendi klasörünün adını yazarsan simge ona uygulanır.
- **Claude limiti:** alınamazsa sebebi kartta ve ayarlarda yazıyor (giriş yok, oturum süresi dolmuş, abonelik girişi yok, izin yok, çok sık soruldu, internet yok…) ve ne yapacağını söylüyor; "Şimdi dene" düğmesi. Claude Code'da özel bir durum çubuğun varsa artık hata vermiyor, limit yine de 5 dakikada bir soruluyor. Claude Code oturumu yenileyince beklemeden yeniden sorulur; geçici hatalarda bekleme artarak uzar. `CLAUDE_CONFIG_DIR` desteklenir.
- **Oyun fırsatları kaybolmuyor:** büyük yazı tipi ya da kart tarzı seçilince sol sütun ekrana sığmayıp en alttaki oyun fırsatları ekranın dışına taşıyordu; sütun artık sığacak kadar küçülür.

## 3.41.0

- **Masaüstünü tek klasöre topla.** Ayarlar → Genel → Masaüstü → **Topla** (ya da ilk kurulumun son adımında "Masaüstümü tek klasöre topla"): masaüstündeki her şey seçtiğin adla tek bir klasöre taşınır (varsayılan `masaüstü`). Neyin nereye gittiği kaydedilir; **Geri al** her şeyi eski yerine koyar, boşalan klasörü kaldırır. Açık (kilitli) dosyalar atlanır, adı çakışan dosya `ad (2)` olur. İki tıkla çalışır (ilki "Emin misin?" sorar).
- **Klasör ve Geri Dönüşüm Kutusu simgeleri:** Buzlu cam, Pixel, Retro, Kâğıt, Gece, Renkli ya da Windows'un kendi. Kutu boşken ve doluyken ayrı simge. Tıklayınca hemen uygulanır.
- Geliştirme kopyası ve testler gerçek masaüstüne dokunmaz.

## 3.40.0

- **Oyunlar klavyeyle de oynanıyor:** ok tuşları ya da WASD yön, Boşluk / Enter eylem. Kedi koşusu ve Uçan kedi ↑ / Boşluk, Tuğla kırma ve Göktaşı ← →, Yılan ve 2048 oklar, Balık avı Boşluk (bas: oltaya tak, basılı tut: bölgeyi yükselt). Oyun bitince Boşluk yeniden başlatır. Bir tuşa basmak da kontrolü sana verir. Klasör aç ya da not kutusuna yazarken tuşlar oyuna gitmez.
- Kartın üzerine gelince her oyunun ipucu tuşları da söylüyor.
- README: 13 kart tarzının, oyunların ve yeni sahnelerin görselleri, oyun kontrolleri tablosu.

## 3.39.0

- **4 yeni oyun** (Pixel sahne): **Uçan kedi** (tıkla, kanat çırp, sütunların arasından geç), **Balık avı** (şamandıra batınca tıkla, sonra fareyi basılı tutarak yeşil bölgeyi balıkta tut; hamsiden yayına altı tür), **Göktaşı** (gemi fareyi izler ve ateş eder, taşlar bölünür, yıldız üçlü atış verir), **2048** (ızgaranın tıkladığın yanına kaydırır). Hepsi kendi kendine oynar, tıklayınca kontrol sende.
- **Rekor tablosu:** Ayarlar → Görünüm → Pixel sahne'nin altında her oyunun rekoru ve bu haftanın en iyisi.
- **3 yeni sahne:** **Uzay istasyonu** (lombozdan halkalı gezegen, mavi gezegen, uydu, kuyruklu yıldız; kasklı kedin süzülür, gece kırmızı gece ışığı), **Karınca yuvası** (toprak kesitinde tüneller, kraliçe, yumurtalar; karıncalar kırıntı taşır, tıklayınca kırıntı atarsın, yuva odak turlarınla genişler), **Göl iskelesi** (kedin olta tutar, şamandıra batınca çeker, bugün tuttukları kovada sayılır; kayık, ördekler, ateş böcekleri).
- **8 yeni kart tarzı:** Renk geçişi, Retro pencere, Gölgeli blok, Çift çizgi, Kesik çizgi, Terminal, Yumuşak, Renkli şerit.
- **8 yeni yazı tipi** (Windows'un kendi yazıları, indirme yok): Teknik, Gazete, Defter, Kalem, Yumuşak, Sade, Çizgi roman, Kitap.
- **Yeni ayar: Yazı efekti** — Sade, Gölgeli, Konturlu, Kalın, Geniş aralık, Renkli rakamlar (saat, kalan gün ve sıcaklık renk geçişli).
- Pixel sahne listesinde önce sahneler, sonra oyunlar.

## 3.38.0

- **Sahnelerde saat ve takvim.** Odadaki LED saat artık her sahnede: akvaryumun camında, trende kompartıman duvarında, kampta radyonun ekranında, teraryumda duvarda; koi bahçesinde duvarda yuvarlak saat. Saate tıklayınca tarih görünür. Koi bahçesi ve teraryumda sıradaki tarihe kalan günü gösteren takvim yaprağı, teraryumda çalan şarkının kapağı poster olarak.
- **Sahnelere yeni canlılar:** akvaryumda yengeç ve kabarcık çıkaran dalgıç; koi bahçesinde dolup devrilen bambu (shishi-odoshi) ve nilüferden nilüfere zıplayan kurbağa; kampta baykuş, kayan yıldız ve müzik çalarken nota çıkaran radyo; trende karşıdan hızla geçen tren.
- **3 küçük oyun (Ayarlar → Görünüm → Pixel sahne):** Kedi koşusu, Tuğla kırma, Yılan. Kartta durmadan oynuyorlar: kimse dokunmazken kendi kendilerine (OTO), karta tıklayınca kontrol sende (SEN), oyun bitince yine kendilerine dönüyorlar. Senin rekorun saklanır; otomatik oyun rekor kırmaz. Oyunlar saniyede 30 kare.
  - Kedi koşusu: seçtiğin kedi gece/gündüz şehir çatılarında koşar, bacalardan ve antenlerden atlar, balık toplar. Tıkla: zıpla, havadayken bir kez daha.
  - Tuğla kırma: raket fareyi izler, tıkla: topu at. Beş desen, üçüncü seviyeden sonra iki vuruşluk metal tuğlalar, üç can.
  - Yılan: tıkladığın yöne döner, beşinci elma altın (3 puan).
- Kart üzerine gelince her sahnenin ne yaptığını söyleyen ipucu.

## 3.37.0

- **Pixel kart için 5 yeni sahne.** Ayarlar → Görünüm → **Pixel sahne**: Oda (eskisi), **Akvaryum**, **Tren penceresi**, **Kamp ateşi**, **Koi bahçesi**, **Teraryum**. Hepsi odadaki gibi kodla piksel piksel çiziliyor ve yaşıyor: gerçek saat ve gün doğumu/batımı, hava (yağmur, kar, sis, fırtına), gerçek ay evresi, müzikte ritim, bu haftaki odak turlarıyla büyüyen bitkiler, tıklayınca tepki.
  - Akvaryum: yedi tür balık ve neon tetra sürüsü, koridoraslar, salyangoz, hazine sandığı, kabarcık taşı, ışık huzmeleri. Lamba 08–22 arası açık. Tıklayınca yem; aç kalınca balıklar yüzeyde dolaşır.
  - Tren penceresi: kayan katmanlı manzara, köyler ve minareler, direkler, nehir köprüsü, tünel; titreyen çay bardağı, simit, koltukta kedin.
  - Kamp ateşi: alev simülasyonu, kıvılcım, duman, demlik, çadırda fener, ateş böcekleri; ateşin ışığı kediye vurur.
  - Koi bahçesi: beş koi, taş fener, nilüfer, mevsime göre değişen ağaç; halkalar ve suya düşen yapraklar.
  - Teraryum: katmanlı toprak, eğrelti, mantarlar, çiçek, kelebek, uğur böceği; gece mum.
- Seçtiğin kedi tren, kamp ve koi sahnelerinde de seninle. Manzara ve oda rengi seçenekleri yalnız Oda seçiliyken görünür.
- Görünüm kodu sahneyi de taşır; önceki sürümlerin kodları hâlâ geçerli.

## 3.36.0

- **Yeni duvar kağıdı: Boğaz.** İstanbul silueti: solda tarihî yarımadanın iki büyük camisi (kubbeler, minareler), uzakta asma köprü ve Çamlıca kulesiyle Anadolu yakası, suyun ortasında Kız Kulesi, sağda Galata Kulesi ve tepedeki evler. Gündüz martılar uçar, güneş ya da ay suya vurur. Akşam pencereler, köprünün ışıkları, minare şerefeleri ve Kız Kulesi yanar, kubbeler alttan aydınlanır, bütün ışıklar suda titrer. Bir vapur saate göre soldan sağa Boğaz'ı geçer (yaklaşık 45 dakikada bir), arkasında köpük izi; gece yarısından sabah 06:30'a kadar sefer yok. Seçtiğin 12 rengin hepsiyle çalışır. Ayarlar → Görünüm → Arka plan tarzı → **Boğaz**.

## 3.35.0

- **Ayarlar ekranın sol yarısında**: pencere artık ekranın ortasında bitiyor; kart sütununun solundaki yan sütun (Klasör aç, şiir, maçlar, oyun fırsatları, dersler) dahil hiçbir kartın üstüne binmiyor. Kartları Düzen modunda daha sola taşıdıysan pencere onların da solunda kalıyor.
- **Menü yenilendi**: zemini seçtiğin duvar kağıdının bulanık hâli (görünümü değiştirince menü de renk değiştiriyor); her bölümün kendi renkli ikon kutusu; seçili bölüme kayan bir cam gösterge; üstte büyük canlı saat; rozetler: en yakın tarih ("3 gün", 7 günden azsa vurgulu), şu an ders varsa "şimdi", açık iş sayısı, süren odak turunun kalan süresi. Pencere açılınca menü öğeleri sırayla süzülüyor, bölüm değişince içerik yumuşakça geliyor; üzerine gelince ikon hafifçe dönüyor. Windows'ta animasyonlar kapalıysa hareket yok.
- Dar pencerede Görünüm önizlemesi seçeneklerin üstünde yapışık ve küçük duruyor, seçenekler kayarken görünür kalıyor.

## 3.34.0

- **Ayarlar artık büyük bir ekran**: ayar penceresi masaüstündeki kartların solunda, ekranın büyük kısmını kaplayan tek bir ekran olarak açılıyor. **Kartlar artık kenara çekilmiyor**, yerinde kalıyor; değiştirdiğin her şey hemen yanda görünüyor.
- **Soldaki menüyle bölümler**: Masam (Tarihler, Ders, İşler, Odak, Not, Ekran süresi) ve Ayarlar (Görünüm, Kartlar, Kilit ekranı, Genel). Son açtığın bölüm hatırlanıyor; menüde ↑/↓ ile gezilebiliyor.
- **İç içe ekran yok**: eskiden Ayarlar → Görünüm → Bitti, Ayarlar → Takımlar → Seç gibi katman katman açılıyordu. Şimdi her ayar kendi bölümünde tek seviyede: Görünüm seçenekleri yanında canlı önizlemeyle, maç takımları maç kartının hemen altında açık, hava kartının şehri, sistem kartının sıcaklık sınırı, şiir teması, klasör arama yerleri hep o kartın yanında (Kartlar bölümü). Odak süreleri ve odak görünümü Odak bölümünde sayaçla birlikte.
- **Ekran süresi** bölümü geri geldi: bugün / bu hafta uygulama listesi ve "şu an en çok güç yiyen", sıcaklık.
- **Genel** bölümü: bildirimler, Windows ile başlama, kartpostal, sürüm, indirilen güncellemeyi **Şimdi güncelle**, Hata bildir, günlük dosyası, çıkış (eskiden yalnız tepside olanlar da burada).
- **Tepsi menüsü sadeleşti**: Arka plan / Renk / Manzara / Kedi alt menüleri kaldırıldı (hepsi Görünüm'de). Tepside Ayarlar, Görünüm (doğrudan o bölümü açar), Klasör aç, Masaüstünü şimdi güncelle, Çıkış kaldı.
- İlk kurulum sihirbazı da büyük ekranda ortada bir kutu olarak açılıyor; görünüm adımında önizleme seçeneklerin yanında.

## 3.33.0

- **Görünüm seçerken canlı önizleme**: Ayarlar → Görünüm (ve kurulumdaki görünüm adımı) açılınca pencere sola doğru genişliyor; solda duvar kağıdı, pixel oda, müzik kartı, bilgi kartları ve kilit saatiyle büyük bir önizleme var. Bir seçeneğin üzerine gelince önizlemede deneniyor, tıklayınca masaüstüne uygulanıyor. Saydamlık kaydırıcısı da önizlemeyi anında değiştiriyor. (Ayar penceresi açıkken masaüstü kartları kenara çekildiği için seçimin sonucu önceden görünmüyordu.)
- Kart tarzı kutucuklarındaki küçük örnekler düzeldi.

## 3.32.0

- **Kart tarzı**: Buzlu cam (eskisi), Düz koyu, Renkli cam, Çerçeve, Pixel çerçeve. Köşeler (Keskin / Az / Orta / Yuvarlak) ve kart saydamlığı (%20–100) ayrıca ayarlanıyor; saydamlık düşünce yazılar gölgeyle okunur kalıyor.
- **Yazı tipi**: Modern (eskisi), Klasik, El yazısı, Pixel, Sistem, Daktilo. Masaüstü kartlarının hepsine uygulanıyor, boyları eşitleniyor.
- **Kilit saati ve tam ekran odak sayacı için saat yüzü**: İnce (eskisi), Kalın, Klasik, Flip (rakam değişince kart döner), Analog (saatte akrep, yelkovan, saniye; sayaçta kalan süre halkası), Pixel LED.
- **Müzik kartı görünümü**: Plak (eskisi), Kapak, Kaset (çalarken makaralar döner), Sade.
- **Görünüm kodu**: bütün görünüm seçimlerin `MASA-1A3F-…` gibi kısa bir kod olur. Ayarlar → Görünüm'de kopyala, arkadaşın yapıştırıp **Uygula**'ya basınca aynı masaüstü onda da kurulur. Kod kişisel bilgi taşımaz.
- Kurulumdaki görünüm adımına kart tarzı ve yazı tipi eklendi.

## 3.31.0

- **Görünümü sen seç**: Ayarlar → Görünüm'de her seçenek kendi canlı önizlemesiyle bir kutucuk; seçtiğin anda masaüstüne uygulanır. İlk kurulumda da yeni bir adım olarak soruluyor, tepsi menüsünden de değişiyor (Arka plan, Renk, Pencereden manzara, Kedi).
- **15 duvar kağıdı tarzı**: İpek (eskisi), Dalgalar, Kâğıt tepeler, Kum tepeleri, Topografik, Halkalar, Çokgen, Işık lekeleri, Yıldızlı gök, Pixel manzara, Pixel şehir, Yarım ton, Yumuşak geçiş, Retro yaylar, Ebru. Hepsi seçtiğin renkle, saate ve havaya göre çiziliyor.
- **4 yeni renk**: Gün batımı, Lavanta, Kum, Nane (toplam 12).
- **Pixel oda**: pencereden 7 manzara (şehir çatıları, deniz feneri, karlı dağlar, çam ormanı, İstanbul, kır, çöl), 8 oda rengi (duvar, perde, ahşap), 7 kedi (kara, sarman, tekir, duman, beyaz, siyam, alaca). Gece İstanbul'da minarelerde kandiller, denizde fener yanıyor; karda dağlar, ağaçlar ve tepeler beyazlıyor.

## 3.30.0

- **Daha az bellek**: müzik yardımcısı artık ayrı bir PowerShell süreci değil, ölçüm yardımcısının içinde çalışıyor. Arka planda iki yerine tek PowerShell (ölçümde PowerShell tarafı 139 → 109 MB, ~30 MB daha az).
- **Ekran değişikliklerine dayanıklı**: görev çubuğu, çözünürlük, ölçek ya da ekran tak/çıkar olayları art arda gelince Masa kendini bir kez yeniden kuruyor (eskiden her olayda). Yalnız görev çubuğu değiştiyse duvar kağıdı yeniden çizilmiyor, yalnız kartlar yerleşiyor; başka bir ekrandaki değişiklik hiçbir şeyi yeniden kurmuyor. Kart penceresi yeniden kurulunca arka plan yardımcısı yeniden başlatılmıyor, yeni pencereyi kendisi masaüstüne bağlıyor.
- Yeni sağlamlık testleri: ekran değişiklikleri, Explorer'ın kart penceresini kapatması, yardımcının ölmesi, uyku/kilit, müziği aç/kapa, bozuk veri dosyası, Masa çökünce arkada PowerShell kalmaması. Çökme toparlanması testi, kart süreci kapatılamayan makinelerde (GitHub) artık atlanmıyor, çökme olayıyla yine sınanıyor.

## 3.29.1

- Düzen modunda geçişler yumuşadı: kartların sürekli titremesi kalktı; sürüklerken yer tutucu artık ileri geri sekmiyor (kararlar kartların gerçek yerinden, kısa bekleme ile). Süren kayma yenisi başlayınca kaldığı yerden sürüyor. Sürüklenen kart imleci yaylı bir gecikmeyle izliyor, hızına göre hafifçe yatıyor, bırakınca yerine süzülüyor. Bütün hareketler iOS eğrisiyle; araç çubuğu süzülerek giriyor, sönerek çıkıyor.
- Sürüklenen kart araç çubuğunun altında kalıyordu, düzeldi.

## 3.29.0

- **Düzen modu**: kartları masaüstünde sürükleyip bırakarak kendi düzenini kur. Öbür kartlar yumuşakça kayıp yer açar; her kart yarım ya da tam genişlik (⤢), sol dar sütuna da taşınabilir. × ya da rafa sürükleyerek gizle, raftan geri sürükle. Boş kartların yeri yer tutucuyla görünür. Hazır düzenler: Varsayılan, Sade, Öğrenci, Müzik. Sığmayan sütun için uyarı. Ayarlar → Düzeni değiştir; kurulumun sonunda da önerilir.

## 3.28.0

- Odak başlarken **"Nasıl odaklanalım?"** sorusu: sarkan saat ya da **tam ekran**. Tam ekranda ekran dümdüz siyah, ortada yalnız geri sayan süre ve ince bir çizgi; fare oynayınca Duraklat / Bitir / Sarkan saate geç, Esc sarkan saate geçirir, süre dolunca bitir / devam / mola sorulur. "Hep bunu kullan" ile soru atlanır; Ayarlar → Odak görünümü (Her seferinde sor / Sarkan saat / Tam ekran).

## 3.27.1

- **Masa artık masaüstünün bir parçası**: kart penceresi masaüstüne bağlanıyor (sahibi masaüstü). Hep masaüstünde görünüyor, uygulamaların arkasında kalıyor; masaüstüne tıklamadan da görünüyor. Odak durdurulunca kartların gelmemesi (masaüstüne tıklayınca gelmesi) düzeldi.
- Eski 250 ms'de bir pencere sırası düzeltme döngüsü kalktı (daha az iş).
- Explorer yeniden başlarsa kart penceresi kendiliğinden yeniden kuruluyor.

## 3.27.0

- Odak sürerken **Masa masaüstünden çekiliyor**: kartlar sağa kayıp gidiyor, ekranda yalnız sarkan saat kalıyor. Duraklatınca, molada ya da tur bitince geri geliyor.
- Odak arkadaşı (ejderhalı çocuk) kaldırıldı.

## 3.26.9

- Odak kedisinin yerine **odak arkadaşı**: kucağında küçük yeşil bir ejderha tutan renkli bir çocuk. Ejderha onu taşıyarak ekranın üst kenarına indirir; çocuk sekme satırının üstünde bir uçtan öbürüne dolaşır, imlecine döner. Ejderha kanat çırpar, ateş puflar, imleç yaklaşınca kalp çıkarır. Duraklatınca uyur, molada ejderha etrafında uçar, süre dolunca "!" der, tur bitince ejderha onu uçurup götürür.
- **Odak kilidi**: tur sürerken Masa'nın ayar ekranı açılmıyor (panel düğmesi, tepsi, Ctrl+Alt+M). Denersen sarkan saat sallanıp "önce duraklat" diyor; odak başlayınca açık ayar ekranı kapanıyor.

## 3.26.8

- **Odak kedisi**: odak turu başlayınca odadaki kara kedi ekranın sağ üst köşesine gelir ve hangi uygulamadaysan seni izler. Gözleriyle imleci takip eder, göz kırpar, dolaşır, gerinir; imleç yaklaşınca kalp çıkarır. Duraklatınca uyur, molada zıplar, süre dolunca "!" der, tur bitince yürüyüp gider. Tıklamaları engellemez, tam ekranda gizlenir. Ayarlar → Odak kedisi.

## 3.26.7

- **Günün şiiri** için 14 rulo teması: Parşömen, Gece mavisi, Yıldızlı gece, Ebru, Ferman, Papirüs, Washi, Defter, Hazine haritası, Ayaz, Sakura, Orman, Kadife ve Kara tahta. Her birinin kendi kâğıdı, rulosu, kurdelesi ve mührü (yuvarlak, yıldız ya da kare hanko), deseni ve mürekkebi var. Hepsi kapalı rulo olarak durur, tıklayınca açılır. Karttaki ◐ ya da Ayarlar → Şiir teması ile seçilir.
- Sarkan saat ilk açılışta arkasında gri bir kare bırakıyordu (başka pencereye geçince düzeliyordu); artık saydam açılıyor.

## 3.26.6

- **Sarkan saat** yenilendi: yuvarlak saat yerine üst kenardan iki ince iple sarkan modern, koyu bir kapsül. Solda ilerleme halkası ve oynat/duraklat simgesi, ortada ince büyük rakamlar, altta renkli ilerleme çizgisi (odakta lavanta, molada nane). Süre dolunca kapsül aşağı doğru büyüyüp soruyu ve düğmeleri içine alıyor.
- Ayarlar'a **Bildirimler** anahtarı eklendi: kapatınca Masa hiçbir Windows bildirimi göstermiyor.
- Geliştirme ve test kopyası artık bildirim göstermiyor (her denemede aynı "Epic'te bedava oyun" bildirimleri tekrar tekrar geliyordu); gösterilmeyen bildirim günlüğe yazılıyor.

## 3.26.5

- **Günün şiiri** kapalı bir parşömen rulosu olarak duruyor: kurdele ve mum mührüyle, solda "Günün şiiri", sağda şair. Tıklayınca rulo aşağı doğru açılıyor (alttaki rulo inip inceliyor), dizeler açılırken harf harf yazılıyor; yine tıklayınca sarılıp kapanıyor. Uzun dizelerin devamı içeriden başlıyor.
- **Sarkan saat**: odak turu başlayınca ekranın üst ortasından ipe asılı, yuvarlak cam bir saat iner. Süre dolunca öne çıkıp "Bitirmek mi istiyorsun, devam mı edeceksin?" diye soruyor (Bitir / Devam et / mola). Eski odak sahnesi (kartların çekilip büyük sayacın kalması) kalktı.
- Odak sayacında saniyeler artık atlamıyor: sayaç saniye sınırlarına hizalı güncelleniyor.

## 3.26.4

- Günün şiirine **Masa** teması eklendi ve varsayılan oldu: kart diğer kartlarla aynı cam, kenar ve köşede. Dizeler beyaz serif yazıyla, solda ince bir çizgiyle duruyor; şair adı alttaki ayırıcının altında. Parşömen, ebru, defter ve gece temaları ◐ ile ya da Ayarlar'dan hâlâ seçilebiliyor.

## 3.26.3

- **Oyun fırsatları** kartı artık kapalı duruyor: başlıkta yalnız özet ("2 bedava · 3 indirim") görünüyor. Başlığa tıklayınca liste aşağı doğru yumuşakça açılıyor, yine tıklayınca kapanıyor. Böylece günün şiiri açıkken ders programı görev çubuğunun altında kalmıyor.

## 3.24.0

- Tepsi menüsüne **Yardım** eklendi: "Hata bildir" sorun formunu açar, "Günlük dosyasını göster" günlüğü bulur.
- İlk açılışta Win+L ekranının değişip değişmeyeceği soruluyor. Sorulmadan kilit ekranına ve Spotlight'a dokunulmuyor.
- İkinci bir Masa açılınca başlangıç kaydını değiştirmeden kapanıyor.
- Masa artık MIT lisanslı.

## 3.23.0 — 9 Kasım 2026

- Türkiye Milli Takımı'nın maçları maç kartında ve kilit saatinde.
- Bugün maç yoksa kartta **sıradaki maç** görünüyor.
- **Gol anı:** kart "GOL" der, takımın attıysa kedi konfetiyle sevinir.
- **Maç günü odası:** takım renginde flama, milli maçta pervazda bayrak.
- Bellek kullanımı yaklaşık 100 MB azaldı: ayar ve klasör pencereleri yalnızca gerektiğinde kurulur.

## 3.22.0 — 7 Kasım 2026

- **Klasör aç:** masaüstü kartı ve Ctrl+Alt+Boşluk ile yazarak klasör açma. Türkçe harfleri, ekleri ve küçük yazım hatalarını tanır.

## 3.21.0 — 7 Kasım 2026

- Altı yeni duvar kağıdı teması (toplam 8) ve tepsi menüsünde tema seçimi.
- Claude limiti kartı, kart bağlıysa 5 dakikada bir kendiliğinden yenilenir.

## 3.20.1 — 6 Kasım 2026

- Döviz servisinin yanıtsız kaldığı anlar atlatılıyor; son geçerli değer korunuyor.

## 3.20.0 — 6 Kasım 2026

- İlk açılış sihirbazı: şehir, okul takvimi, takımlar, kartlar.
- Ders programı düzenleyici, kendi akademik takvimini kurma, takım seçimi.

## 3.19.0 — 6 Kasım 2026

- Kurulum dosyası ve otomatik güncelleme.
- Kaldırınca eski duvar kağıdı ve kilit ekranı geri geliyor.
- Electron 44.
