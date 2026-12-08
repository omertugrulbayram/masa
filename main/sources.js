// Masa'nın okuduğu açık (anahtarsız) servislerin adresleri. Electron gerektirmez: README görsel aracı
// (tools/shots/live.js) da aynı adresleri kullanır, böylece görseldeki veri uygulamanın çektiğinin aynısıdır.
const EPIC_URL = 'https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=tr&country=TR&allowCountries=TR';
const STEAM_URL = 'https://store.steampowered.com/api/featuredcategories?cc=tr&l=turkish';
const IMG_HOSTS = /^https:\/\/[a-z0-9.-]+\.(?:epicgames\.com|unrealengine\.com|steamstatic\.com|akamaihd\.net)\//i;
const STORE_URL = /^https:\/\/store\.(?:epicgames\.com|steampowered\.com)\//;
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const RATES_URL = 'https://finans.truncgil.com/v4/today.json';

// Epic kapakları büyük gelir: sunucuya küçültülmüş hâli istenir.
const coverUrl = (url) => (/epicgames\.com|unrealengine\.com/i.test(url) ? `${url}${url.includes('?') ? '&' : '?'}resize=1&w=320&h=180&quality=medium` : url);
const logoUrl = (id) => `https://a.espncdn.com/combiner/i?img=/i/teamlogos/soccer/500/${id}.png&h=96&w=96`;
const scheduleUrl = (teamId, fixture) => `${ESPN}/all/teams/${teamId}/schedule${fixture ? '?fixture=true' : ''}`;
const scoreboardUrl = (slug, day) => `${ESPN}/${slug}/scoreboard?dates=${day}`;
const weatherUrl = (lat, lon) => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&hourly=weather_code,precipitation_probability,precipitation&forecast_hours=36&timezone=auto&forecast_days=4`;

// Etkinlikler kartı: Ömer'in sitesi etkinliktürkiye.com'un Supabase tablosu. Anahtar sitenin sayfasında herkese açık
// duran "publishable" okuma anahtarıdır (sitenin kendisi de bununla okur); yalnız gereken sütunlar istenir.
const EVENTS_SITE = 'https://xn--etkinliktrkiye-osb.com/';
const EVENTS_URL = 'https://edchwehqfglclghoeghn.supabase.co/rest/v1/etkinlikler?select=id,title,start_date,end_date,city,cat,deadline,slug,ucret,katilim&order=start_date.asc';
const EVENTS_KEY = 'sb_publishable_LkFv8K3XeCK5M2JzYO_r-g_OQ7cDaJW';
const eventPage = (slug) => (slug ? `${EVENTS_SITE}etkinlik/${encodeURIComponent(slug)}` : EVENTS_SITE);

// Yemekhane kartı: kykyemek.com ana sayfası (şehir ve öğün çerezle seçilir, bkz. main/kyk.js).
const KYK_SITE = 'https://kykyemek.com/';

// Namaz vakitleri kartı: aladhan.com aylık takvim, Diyanet hesabı (method 13), anahtarsız (bkz. main/namaz.js).
const namazUrl = (year, month, lat, lon) => `https://api.aladhan.com/v1/calendar/${year}/${month}?latitude=${lat}&longitude=${lon}&method=13`;

// Tepsideki "Hata bildir": sorun formu sürüm ve Windows bilgisi dolu açılır (başka hiçbir şey eklenmez).
const REPO_URL = 'https://github.com/omertugrulbayram/masa';
const issueUrl = (version, windows) => `${REPO_URL}/issues/new?template=hata.yml&surum=${encodeURIComponent(version)}&windows=${encodeURIComponent(windows)}`;

module.exports = { namazUrl, KYK_SITE, EVENTS_SITE, EVENTS_URL, EVENTS_KEY, eventPage, EPIC_URL, STEAM_URL, IMG_HOSTS, STORE_URL, ESPN, RATES_URL, REPO_URL, coverUrl, logoUrl, scheduleUrl, scoreboardUrl, weatherUrl, issueUrl };
