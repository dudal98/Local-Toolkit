// Leitura do texto User-Agent: navegador, motor, sistema e tipo de aparelho.

export interface UserAgentInfo {
  browser: string;
  browserVersion: string;
  engine: string;
  os: string;
  osVersion: string;
  device: 'Computador' | 'Celular' | 'Tablet' | 'Robô';
}

const pick = (re: RegExp, ua: string) => re.exec(ua)?.[1] ?? '';

export function parseUserAgent(ua: string): UserAgentInfo {
  let browser = 'Desconhecido';
  let browserVersion = '';
  const bot = /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|curl\/|wget\//i.test(ua);
  const tests: Array<[string, RegExp]> = [
    ['Microsoft Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/],
    ['Opera', /(?:OPR|Opera)\/([\d.]+)/],
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
    ['Vivaldi', /Vivaldi\/([\d.]+)/],
    ['Yandex', /YaBrowser\/([\d.]+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
    ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
    ['Safari', /Version\/([\d.]+).*Safari\//],
    ['Internet Explorer', /(?:MSIE |rv:)([\d.]+)\) like Gecko|MSIE ([\d.]+)/],
    ['curl', /curl\/([\d.]+)/],
  ];
  for (const [name, re] of tests) {
    const m = re.exec(ua);
    if (m) {
      browser = name;
      browserVersion = m[1] ?? m[2] ?? '';
      break;
    }
  }
  if (browser === 'Internet Explorer' && !/Trident|MSIE/.test(ua)) browser = 'Desconhecido';

  let engine = 'Desconhecido';
  if (/Gecko\/\d/.test(ua) && /Firefox/.test(ua)) engine = 'Gecko';
  else if (/iPhone|iPad|iPod/.test(ua) || (browser === 'Safari' && !/Chrome/.test(ua))) engine = 'WebKit';
  else if (/Chrome|Chromium|Edg\//.test(ua)) engine = 'Blink';
  else if (/Trident/.test(ua)) engine = 'Trident';
  else if (/AppleWebKit/.test(ua)) engine = 'WebKit';

  let os = 'Desconhecido';
  let osVersion = '';
  if (/Windows NT/.test(ua)) {
    os = 'Windows';
    const nt = pick(/Windows NT ([\d.]+)/, ua);
    osVersion = { '10.0': '10 ou 11', '6.3': '8.1', '6.2': '8', '6.1': '7', '6.0': 'Vista', '5.1': 'XP' }[nt] ?? nt;
  } else if (/iPhone|iPad|iPod/.test(ua)) {
    os = /iPad/.test(ua) ? 'iPadOS' : 'iOS';
    osVersion = pick(/OS ([\d_]+)/, ua).replace(/_/g, '.');
  } else if (/Mac OS X/.test(ua)) {
    os = 'macOS';
    osVersion = pick(/Mac OS X ([\d_.]+)/, ua).replace(/_/g, '.');
  } else if (/Android/.test(ua)) {
    os = 'Android';
    osVersion = pick(/Android ([\d.]+)/, ua);
  } else if (/CrOS/.test(ua)) os = 'ChromeOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  let device: UserAgentInfo['device'] = 'Computador';
  if (bot) device = 'Robô';
  else if (/iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) device = 'Tablet';
  else if (/Mobi|iPhone|iPod/.test(ua)) device = 'Celular';

  return { browser, browserVersion, engine, os, osVersion, device };
}
